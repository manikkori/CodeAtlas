import { computeAstComplexity } from './complexity.js';
import {
  extractLiteralString,
  getLoc,
  makeEdge,
  makeNode,
  makeNodeId,
  traverse,
  unwrapExpression,
} from './nodeHelpers.js';

const RESOLVE_EXTENSIONS = ['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.json'];

/**
 * Normalizes and resolves a relative import/require specifier against project file paths.
 */
export function resolveModulePath(fromFile, specifier, fileSet) {
  if (!specifier || (!specifier.startsWith('./') && !specifier.startsWith('../'))) {
    return null;
  }

  const fromParts = fromFile.split('/');
  fromParts.pop(); // remove filename

  const specClean = specifier.split('?')[0].split('#')[0];
  for (const seg of specClean.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (fromParts.length > 0) {
        fromParts.pop();
      }
    } else {
      fromParts.push(seg);
    }
  }

  const candidateBase = fromParts.join('/');
  if (!candidateBase) return null;

  if (fileSet.has(candidateBase)) {
    return candidateBase;
  }

  // Handle TS ESM imports like "./foo.js" pointing to "./foo.ts" / "./foo.tsx"
  const withoutJsExt = candidateBase.replace(/\.(mjs|cjs|jsx?)$/i, '');
  for (const ext of RESOLVE_EXTENSIONS) {
    if (fileSet.has(`${candidateBase}${ext}`)) {
      return `${candidateBase}${ext}`;
    }
    if (withoutJsExt !== candidateBase && fileSet.has(`${withoutJsExt}${ext}`)) {
      return `${withoutJsExt}${ext}`;
    }
  }

  for (const ext of RESOLVE_EXTENSIONS) {
    if (fileSet.has(`${candidateBase}/index${ext}`)) {
      return `${candidateBase}/index${ext}`;
    }
  }

  return null;
}

function getBaseName(filePath) {
  const idx = filePath.lastIndexOf('/');
  return idx === -1 ? filePath : filePath.slice(idx + 1);
}

function collectPatternNames(pattern, out = []) {
  if (!pattern) return out;
  if (pattern.type === 'Identifier') {
    out.push(pattern.name);
  } else if (pattern.type === 'ObjectPattern') {
    for (const prop of pattern.properties || []) {
      if (prop.type === 'RestElement') {
        collectPatternNames(prop.argument, out);
      } else if (prop.type === 'ObjectProperty') {
        collectPatternNames(prop.value, out);
      }
    }
  } else if (pattern.type === 'ArrayPattern') {
    for (const el of pattern.elements || []) {
      collectPatternNames(el, out);
    }
  } else if (pattern.type === 'AssignmentPattern') {
    collectPatternNames(pattern.left, out);
  }
  return out;
}

function recordDeclarationBindings(declaration, fileInfo) {
  if (!declaration) return;

  if (
    (declaration.type === 'FunctionDeclaration' ||
      declaration.type === 'ClassDeclaration') &&
    declaration.id?.name
  ) {
    const loc = getLoc(declaration);
    fileInfo.declarations.set(declaration.id.name, {
      name: declaration.id.name,
      file: fileInfo.path,
      startLine: loc.startLine,
      endLine: loc.endLine,
      astNode: declaration,
      kind: declaration.type === 'ClassDeclaration' ? 'class' : 'function',
    });
    return;
  }

  if (declaration.type === 'VariableDeclaration') {
    for (const declarator of declaration.declarations || []) {
      const init = unwrapExpression(declarator.init);
      if (declarator.id?.type === 'Identifier') {
        const name = declarator.id.name;
        const loc = getLoc(declarator);
        fileInfo.declarations.set(name, {
          name,
          file: fileInfo.path,
          startLine: loc.startLine,
          endLine: loc.endLine,
          astNode: init || declarator,
          declaratorNode: declarator,
          kind:
            init &&
            (init.type === 'ArrowFunctionExpression' ||
              init.type === 'FunctionExpression')
              ? 'function'
              : 'variable',
        });
      }
    }
  }
}

/**
 * Pure Extractor 1: extracts file nodes, ESM/CJS imports edges, and cross-file symbol tables.
 */
export function extractImports(parsedFiles, allFilePaths) {
  const fileSet = new Set(allFilePaths || parsedFiles.map((f) => f.path));
  const nodes = [];
  const edges = [];
  const edgeIds = new Set();
  const fileIndex = new Map();

  function addImportEdge(fromFile, targetFile, specifier, line) {
    if (!targetFile || fromFile === targetFile) return;
    const fromId = makeNodeId('file', fromFile, 1);
    const toId = makeNodeId('file', targetFile, 1);
    const edge = makeEdge({
      from: fromId,
      to: toId,
      type: 'imports',
      meta: { specifier, line },
    });
    if (!edgeIds.has(edge.id)) {
      edgeIds.add(edge.id);
      edges.push(edge);
    }
  }

  for (const pf of parsedFiles) {
    const complexity = computeAstComplexity(pf.ast);
    const fileNode = makeNode({
      id: makeNodeId('file', pf.path, 1),
      type: 'file',
      label: getBaseName(pf.path),
      file: pf.path,
      startLine: 1,
      endLine: pf.lineCount || 1,
      meta: {
        language: pf.language,
        lineCount: pf.lineCount,
        size: pf.size,
        complexity,
      },
    });
    nodes.push(fileNode);

    const fileInfo = {
      path: pf.path,
      imports: new Map(), // localName -> { targetFile, importedName }
      namespaceImports: new Map(), // localName -> targetFile
      declarations: new Map(), // name -> declaration info
      namedExports: new Map(), // exportedName -> { localName, reexportFrom?, importedName? }
      defaultExport: null, // { localName?, inlineNode?, startLine, endLine }
      cjsExports: new Map(), // propName -> { localName?, inlineNode? }
      cjsDefaultExport: null, // { localName?, inlineNode? }
      reexportAll: [],
    };
    fileIndex.set(pf.path, fileInfo);

    // Collect top-level declarations first
    for (const stmt of pf.ast.program.body || []) {
      recordDeclarationBindings(stmt, fileInfo);
      if (stmt.type === 'ExportNamedDeclaration' && stmt.declaration) {
        recordDeclarationBindings(stmt.declaration, fileInfo);
      } else if (
        stmt.type === 'ExportDefaultDeclaration' &&
        (stmt.declaration?.type === 'FunctionDeclaration' ||
          stmt.declaration?.type === 'ClassDeclaration') &&
        stmt.declaration.id?.name
      ) {
        recordDeclarationBindings(stmt.declaration, fileInfo);
      }
    }

    traverse(pf.ast, {
      ImportDeclaration(path) {
        const specifier = path.node.source?.value;
        const targetFile = resolveModulePath(pf.path, specifier, fileSet);
        const line = getLoc(path.node).startLine;

        if (targetFile) {
          addImportEdge(pf.path, targetFile, specifier, line);
          for (const spec of path.node.specifiers || []) {
            if (spec.type === 'ImportDefaultSpecifier') {
              fileInfo.imports.set(spec.local.name, {
                targetFile,
                importedName: 'default',
              });
            } else if (spec.type === 'ImportSpecifier') {
              const importedName =
                spec.imported.type === 'Identifier'
                  ? spec.imported.name
                  : spec.imported.value;
              fileInfo.imports.set(spec.local.name, {
                targetFile,
                importedName,
              });
            } else if (spec.type === 'ImportNamespaceSpecifier') {
              fileInfo.namespaceImports.set(spec.local.name, targetFile);
            }
          }
        }
      },

      ExportNamedDeclaration(path) {
        const node = path.node;
        const sourceSpec = node.source?.value;
        const targetFile = sourceSpec
          ? resolveModulePath(pf.path, sourceSpec, fileSet)
          : null;
        if (targetFile) {
          addImportEdge(pf.path, targetFile, sourceSpec, getLoc(node).startLine);
        }

        if (node.declaration) {
          if (node.declaration.id?.name) {
            fileInfo.namedExports.set(node.declaration.id.name, {
              localName: node.declaration.id.name,
            });
          } else if (node.declaration.type === 'VariableDeclaration') {
            for (const decl of node.declaration.declarations || []) {
              for (const name of collectPatternNames(decl.id)) {
                fileInfo.namedExports.set(name, { localName: name });
              }
            }
          }
        }

        for (const spec of node.specifiers || []) {
          if (spec.type === 'ExportSpecifier') {
            const exportedName =
              spec.exported.type === 'Identifier'
                ? spec.exported.name
                : spec.exported.value;
            const localName =
              spec.local.type === 'Identifier' ? spec.local.name : spec.local.value;
            fileInfo.namedExports.set(exportedName, {
              localName,
              reexportFrom: targetFile,
              importedName: localName,
            });
          }
        }
      },

      ExportAllDeclaration(path) {
        const specifier = path.node.source?.value;
        const targetFile = resolveModulePath(pf.path, specifier, fileSet);
        if (targetFile) {
          addImportEdge(
            pf.path,
            targetFile,
            specifier,
            getLoc(path.node).startLine
          );
          fileInfo.reexportAll.push(targetFile);
        }
      },

      ExportDefaultDeclaration(path) {
        const decl = unwrapExpression(path.node.declaration);
        const loc = getLoc(path.node);
        if (decl?.type === 'Identifier') {
          fileInfo.defaultExport = { localName: decl.name, ...loc };
        } else if (decl?.id?.name) {
          fileInfo.defaultExport = {
            localName: decl.id.name,
            inlineNode: decl,
            ...loc,
          };
        } else if (decl) {
          fileInfo.defaultExport = { inlineNode: decl, ...loc };
        }
      },

      CallExpression(path) {
        const callee = path.node.callee;
        // Dynamic import('./x')
        if (callee?.type === 'Import' && path.node.arguments.length >= 1) {
          const spec = extractLiteralString(path.node.arguments[0]);
          const targetFile = resolveModulePath(pf.path, spec, fileSet);
          if (targetFile) {
            addImportEdge(pf.path, targetFile, spec, getLoc(path.node).startLine);
          }
          return;
        }

        // CommonJS require('./x')
        if (
          callee?.type === 'Identifier' &&
          callee.name === 'require' &&
          path.node.arguments.length >= 1
        ) {
          const spec = extractLiteralString(path.node.arguments[0]);
          const targetFile = resolveModulePath(pf.path, spec, fileSet);
          if (!targetFile) return;

          addImportEdge(pf.path, targetFile, spec, getLoc(path.node).startLine);

          const parent = path.parent;
          if (parent?.type === 'VariableDeclarator') {
            if (parent.id?.type === 'Identifier') {
              fileInfo.imports.set(parent.id.name, {
                targetFile,
                importedName: 'default',
              });
              fileInfo.namespaceImports.set(parent.id.name, targetFile);
            } else if (parent.id?.type === 'ObjectPattern') {
              for (const prop of parent.id.properties || []) {
                if (
                  prop.type === 'ObjectProperty' &&
                  prop.key?.type === 'Identifier' &&
                  prop.value?.type === 'Identifier'
                ) {
                  fileInfo.imports.set(prop.value.name, {
                    targetFile,
                    importedName: prop.key.name,
                  });
                }
              }
            }
          }
        }
      },

      AssignmentExpression(path) {
        const { left, right } = path.node;
        if (left?.type !== 'MemberExpression') return;

        const obj = left.object;
        const propName =
          left.property?.type === 'Identifier'
            ? left.property.name
            : extractLiteralString(left.property);
        const rhs = unwrapExpression(right);
        const loc = getLoc(path.node);

        // module.exports = ...
        if (
          obj?.type === 'Identifier' &&
          obj.name === 'module' &&
          propName === 'exports'
        ) {
          if (rhs?.type === 'Identifier') {
            fileInfo.cjsDefaultExport = { localName: rhs.name, ...loc };
          } else if (rhs?.type === 'ObjectExpression') {
            for (const prop of rhs.properties || []) {
              if (prop.type === 'ObjectProperty' && prop.key?.type === 'Identifier') {
                const val = unwrapExpression(prop.value);
                if (val?.type === 'Identifier') {
                  fileInfo.cjsExports.set(prop.key.name, {
                    localName: val.name,
                    ...getLoc(prop),
                  });
                } else if (val) {
                  fileInfo.cjsExports.set(prop.key.name, {
                    inlineNode: val,
                    ...getLoc(prop),
                  });
                }
              }
            }
          } else if (rhs) {
            fileInfo.cjsDefaultExport = { inlineNode: rhs, ...loc };
          }
          return;
        }

        // exports.foo = ...
        if (obj?.type === 'Identifier' && obj.name === 'exports' && propName) {
          if (rhs?.type === 'Identifier') {
            fileInfo.cjsExports.set(propName, { localName: rhs.name, ...loc });
          } else if (rhs) {
            fileInfo.cjsExports.set(propName, { inlineNode: rhs, ...loc });
          }
        }
      },
    });
  }

  /**
   * Resolves an exported symbol from a target file across ESM and CommonJS exports.
   */
  function resolveExport(filePath, exportName, visited = new Set()) {
    const key = `${filePath}::${exportName}`;
    if (visited.has(key)) return null;
    visited.add(key);

    const info = fileIndex.get(filePath);
    if (!info) return null;

    if (exportName === 'default') {
      if (info.defaultExport) {
        if (info.defaultExport.localName) {
          const decl = info.declarations.get(info.defaultExport.localName);
          if (decl) return decl;
          const imp = info.imports.get(info.defaultExport.localName);
          if (imp) {
            return resolveExport(imp.targetFile, imp.importedName, visited);
          }
        }
        if (info.defaultExport.inlineNode) {
          return {
            name: 'default',
            file: filePath,
            startLine: info.defaultExport.startLine,
            endLine: info.defaultExport.endLine,
            astNode: info.defaultExport.inlineNode,
            kind: 'default',
          };
        }
      }
      if (info.cjsDefaultExport) {
        if (info.cjsDefaultExport.localName) {
          const decl = info.declarations.get(info.cjsDefaultExport.localName);
          if (decl) return decl;
          const imp = info.imports.get(info.cjsDefaultExport.localName);
          if (imp) {
            return resolveExport(imp.targetFile, imp.importedName, visited);
          }
        }
        if (info.cjsDefaultExport.inlineNode) {
          return {
            name: 'default',
            file: filePath,
            startLine: info.cjsDefaultExport.startLine,
            endLine: info.cjsDefaultExport.endLine,
            astNode: info.cjsDefaultExport.inlineNode,
            kind: 'default',
          };
        }
      }
      return null;
    }

    const named = info.namedExports.get(exportName);
    if (named) {
      if (named.reexportFrom) {
        return resolveExport(
          named.reexportFrom,
          named.importedName || exportName,
          visited
        );
      }
      const decl = info.declarations.get(named.localName);
      if (decl) return decl;
      const imp = info.imports.get(named.localName);
      if (imp) {
        return resolveExport(imp.targetFile, imp.importedName, visited);
      }
    }

    const cjsNamed = info.cjsExports.get(exportName);
    if (cjsNamed) {
      if (cjsNamed.localName) {
        const decl = info.declarations.get(cjsNamed.localName);
        if (decl) return decl;
      }
      if (cjsNamed.inlineNode) {
        return {
          name: exportName,
          file: filePath,
          startLine: cjsNamed.startLine,
          endLine: cjsNamed.endLine,
          astNode: cjsNamed.inlineNode,
          kind: 'function',
        };
      }
    }

    for (const reFile of info.reexportAll) {
      const found = resolveExport(reFile, exportName, visited);
      if (found) return found;
    }

    return null;
  }

  /**
   * Resolves a local identifier or namespace.member expression in a file.
   */
  function resolveSymbol(filePath, identifierOrMember) {
    const info = fileIndex.get(filePath);
    if (!info || !identifierOrMember) return null;

    if (identifierOrMember.includes('.')) {
      const [objName, propName] = identifierOrMember.split('.');
      const nsFile = info.namespaceImports.get(objName);
      if (nsFile) {
        return resolveExport(nsFile, propName);
      }
      const imp = info.imports.get(objName);
      if (imp && imp.importedName === 'default') {
        const fromCjs = resolveExport(imp.targetFile, propName);
        if (fromCjs) return fromCjs;
      }
      return null;
    }

    const imp = info.imports.get(identifierOrMember);
    if (imp) {
      return resolveExport(imp.targetFile, imp.importedName);
    }

    const localDecl = info.declarations.get(identifierOrMember);
    if (localDecl) {
      return localDecl;
    }

    return null;
  }

  return {
    nodes,
    edges,
    symbolTable: {
      fileSet,
      fileIndex,
      resolveExport,
      resolveSymbol,
    },
  };
}
