import {
  extractLiteralString,
  getLoc,
  joinRoutePaths,
  makeEdge,
  makeNode,
  makeNodeId,
  traverse,
  unwrapExpression,
} from './nodeHelpers.js';

function isCapitalized(name) {
  return typeof name === 'string' && /^[A-Z][A-Za-z0-9_$]*$/.test(name);
}

function subtreeHasJsx(astNode) {
  let found = false;
  const seen = new Set();

  function visit(node) {
    if (found || !node || typeof node !== 'object') return;
    if (seen.has(node)) return;
    seen.add(node);

    if (node.type === 'JSXElement' || node.type === 'JSXFragment') {
      found = true;
      return;
    }

    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'comments') {
        continue;
      }
      const val = node[key];
      if (Array.isArray(val)) {
        for (const item of val) visit(item);
      } else if (val && typeof val === 'object' && val.type) {
        visit(val);
      }
    }
  }

  visit(astNode);
  return found;
}

function unwrapReactFunction(node) {
  let current = unwrapExpression(node);
  if (
    current?.type === 'CallExpression' &&
    current.arguments?.length > 0 &&
    (current.callee?.name === 'memo' ||
      current.callee?.name === 'forwardRef' ||
      (current.callee?.type === 'MemberExpression' &&
        (current.callee.property?.name === 'memo' ||
          current.callee.property?.name === 'forwardRef')))
  ) {
    current = unwrapExpression(current.arguments[0]);
  }
  return current;
}

function getJsxTagName(openingElement) {
  const nameNode = openingElement?.name;
  if (!nameNode) return null;
  if (nameNode.type === 'JSXIdentifier') return nameNode.name;
  if (
    nameNode.type === 'JSXMemberExpression' &&
    nameNode.object?.type === 'JSXIdentifier' &&
    nameNode.property?.type === 'JSXIdentifier'
  ) {
    return `${nameNode.object.name}.${nameNode.property.name}`;
  }
  return null;
}

function extractRouteTargetComponentName(exprNode) {
  const node = unwrapExpression(exprNode);
  if (!node) return null;
  if (node.type === 'Identifier' && isCapitalized(node.name)) {
    return node.name;
  }
  if (node.type === 'JSXElement') {
    const tag = getJsxTagName(node.openingElement);
    if (tag && isCapitalized(tag.split('.').pop())) {
      return tag;
    }
    // Check wrapper JSX like <ProtectedRoute><AppPage /></ProtectedRoute>
    for (const child of node.children || []) {
      if (child.type === 'JSXElement') {
        const inner = extractRouteTargetComponentName(child);
        if (inner) return inner;
      }
    }
  }
  return null;
}

/**
 * Pure Extractor 4: extracts React components, React Router pages, and JSX renders edges.
 */
export function extractReact(parsedFiles, symbolTable) {
  const nodesMap = new Map();
  const componentByFileAndName = new Map(); // `${file}::${name}` -> node
  const routeBindings = []; // { sourceFile, targetRef, routePath, line }

  function addComponentNode(file, name, startLine, endLine) {
    const id = makeNodeId('component', file, name);
    if (!nodesMap.has(id)) {
      const node = makeNode({
        id,
        type: 'component',
        label: name,
        file,
        startLine,
        endLine,
        meta: { componentName: name },
      });
      nodesMap.set(id, node);
      componentByFileAndName.set(`${file}::${name}`, node);
    }
    return nodesMap.get(id);
  }

  // Pass 1: discover React components (functions/arrow functions returning JSX)
  for (const pf of parsedFiles) {
    const fileInfo = symbolTable.fileIndex.get(pf.path);
    if (fileInfo) {
      for (const [, decl] of fileInfo.declarations) {
        if (!isCapitalized(decl.name)) continue;
        const fnNode = unwrapReactFunction(decl.astNode);
        if (
          fnNode &&
          (fnNode.type === 'FunctionDeclaration' ||
            fnNode.type === 'FunctionExpression' ||
            fnNode.type === 'ArrowFunctionExpression') &&
          subtreeHasJsx(fnNode.body)
        ) {
          addComponentNode(pf.path, decl.name, decl.startLine, decl.endLine);
        }
      }
    }

    // Also catch anonymous default export: export default function () { return <div />; }
    if (
      fileInfo?.defaultExport?.inlineNode &&
      !fileInfo.defaultExport.localName &&
      subtreeHasJsx(fileInfo.defaultExport.inlineNode)
    ) {
      const base = pf.path.split('/').pop().replace(/\.[^.]+$/, '');
      if (isCapitalized(base)) {
        addComponentNode(
          pf.path,
          base,
          fileInfo.defaultExport.startLine,
          fileInfo.defaultExport.endLine
        );
      }
    }
  }

  // Pass 2: detect React Router <Route ...> and createBrowserRouter([...])
  for (const pf of parsedFiles) {
    function inspectJsxRoute(jsxEl, parentPath = '') {
      const tagName = getJsxTagName(jsxEl.openingElement);
      let nextParentPath = parentPath;

      if (tagName === 'Route' || tagName === 'ReactRouter.Route') {
        let routePath = null;
        let isIndex = false;
        let elementExpr = null;
        let componentExpr = null;

        for (const attr of jsxEl.openingElement.attributes || []) {
          if (attr.type !== 'JSXAttribute' || attr.name?.type !== 'JSXIdentifier') {
            continue;
          }
          const attrName = attr.name.name;
          if (attrName === 'index') {
            isIndex = true;
          } else if (attrName === 'path') {
            if (attr.value?.type === 'StringLiteral') {
              routePath = attr.value.value;
            } else if (attr.value?.type === 'JSXExpressionContainer') {
              routePath = extractLiteralString(attr.value.expression);
            }
          } else if (
            attrName === 'element' &&
            attr.value?.type === 'JSXExpressionContainer'
          ) {
            elementExpr = attr.value.expression;
          } else if (
            attrName === 'Component' &&
            attr.value?.type === 'JSXExpressionContainer'
          ) {
            componentExpr = attr.value.expression;
          }
        }

        const fullRoutePath = isIndex
          ? parentPath || '/'
          : routePath !== null
            ? routePath.startsWith('/')
              ? routePath
              : joinRoutePaths(parentPath, routePath)
            : parentPath;

        nextParentPath = fullRoutePath;

        const targetRef =
          extractRouteTargetComponentName(elementExpr) ||
          extractRouteTargetComponentName(componentExpr);

        if (targetRef && (routePath !== null || isIndex)) {
          routeBindings.push({
            sourceFile: pf.path,
            targetRef,
            routePath: fullRoutePath || '/',
            line: getLoc(jsxEl).startLine,
          });
        }
      }

      for (const child of jsxEl.children || []) {
        if (child.type === 'JSXElement') {
          inspectJsxRoute(child, nextParentPath);
        }
      }
    }

    function inspectRouterObjectArray(arrayExpr, parentPath = '') {
      const arr = unwrapExpression(arrayExpr);
      if (!arr || arr.type !== 'ArrayExpression') return;

      for (const item of arr.elements || []) {
        const obj = unwrapExpression(item);
        if (!obj || obj.type !== 'ObjectExpression') continue;

        let routePath = null;
        let isIndex = false;
        let elementExpr = null;
        let componentExpr = null;
        let childrenExpr = null;

        for (const prop of obj.properties || []) {
          if (prop.type !== 'ObjectProperty' || prop.key?.type !== 'Identifier') {
            continue;
          }
          const key = prop.key.name;
          if (key === 'path') routePath = extractLiteralString(prop.value);
          else if (key === 'index' && prop.value?.type === 'BooleanLiteral') {
            isIndex = prop.value.value;
          } else if (key === 'element') elementExpr = prop.value;
          else if (key === 'Component') componentExpr = prop.value;
          else if (key === 'children') childrenExpr = prop.value;
        }

        const fullRoutePath = isIndex
          ? parentPath || '/'
          : routePath !== null
            ? routePath.startsWith('/')
              ? routePath
              : joinRoutePaths(parentPath, routePath)
            : parentPath;

        const targetRef =
          extractRouteTargetComponentName(elementExpr) ||
          extractRouteTargetComponentName(componentExpr);

        if (targetRef && (routePath !== null || isIndex)) {
          routeBindings.push({
            sourceFile: pf.path,
            targetRef,
            routePath: fullRoutePath || '/',
            line: getLoc(obj).startLine,
          });
        }

        if (childrenExpr) {
          inspectRouterObjectArray(childrenExpr, fullRoutePath);
        }
      }
    }

    traverse(pf.ast, {
      JSXElement(path) {
        const tag = getJsxTagName(path.node.openingElement);
        if (
          (tag === 'Route' || tag === 'ReactRouter.Route') &&
          path.parent?.type !== 'JSXElement'
        ) {
          inspectJsxRoute(path.node, '');
        } else if (tag === 'Routes') {
          inspectJsxRoute(path.node, '');
        }
      },
      CallExpression(path) {
        const calleeName =
          path.node.callee?.type === 'Identifier' ? path.node.callee.name : null;
        if (calleeName === 'createBrowserRouter' && path.node.arguments?.[0]) {
          inspectRouterObjectArray(path.node.arguments[0], '');
        }
      },
    });
  }

  // Pass 3: promote routed components into `page` nodes (preserving remap table)
  const componentIdRemap = new Map();
  for (const binding of routeBindings) {
    const resolved = symbolTable.resolveSymbol(binding.sourceFile, binding.targetRef);
    const targetFile = resolved?.file || binding.sourceFile;
    const targetName =
      resolved?.name && resolved.name !== 'default'
        ? resolved.name
        : binding.targetRef.split('.').pop();

    const oldCompKey = `${targetFile}::${targetName}`;
    const existingComp = componentByFileAndName.get(oldCompKey);
    const oldId = existingComp?.id || makeNodeId('component', targetFile, targetName);
    const pageId = makeNodeId('page', targetFile, targetName);

    const pageNode = makeNode({
      id: pageId,
      type: 'page',
      label: targetName,
      file: targetFile,
      startLine: existingComp?.startLine || resolved?.startLine || binding.line,
      endLine: existingComp?.endLine || resolved?.endLine || binding.line,
      meta: {
        componentName: targetName,
        routePath: binding.routePath,
      },
    });

    if (existingComp) {
      nodesMap.delete(existingComp.id);
    }
    nodesMap.set(pageId, pageNode);
    componentByFileAndName.set(oldCompKey, pageNode);
    componentIdRemap.set(oldId, pageId);
  }

  // Pass 4: extract JSX renders edges between components/pages
  const edgesMap = new Map();
  for (const pf of parsedFiles) {
    const nodesInFile = Array.from(nodesMap.values()).filter(
      (n) => n.file === pf.path
    );
    if (nodesInFile.length === 0) continue;

    traverse(pf.ast, {
      JSXOpeningElement(path) {
        const tag = getJsxTagName(path.node);
        if (!tag) return;
        const shortTag = tag.split('.').pop();
        if (!isCapitalized(shortTag)) return;

        const line = getLoc(path.node).startLine;
        const enclosing = nodesInFile.find(
          (n) => line >= n.startLine && line <= n.endLine
        );
        if (!enclosing) return;

        const resolved = symbolTable.resolveSymbol(pf.path, tag);
        if (!resolved) return;

        const targetName =
          resolved.name && resolved.name !== 'default' ? resolved.name : shortTag;
        const targetNode = componentByFileAndName.get(
          `${resolved.file}::${targetName}`
        );
        if (!targetNode || targetNode.id === enclosing.id) return;

        const edge = makeEdge({
          from: enclosing.id,
          to: targetNode.id,
          type: 'renders',
          meta: { line },
        });
        if (!edgesMap.has(edge.id)) {
          edgesMap.set(edge.id, edge);
        }
      },
    });
  }

  return {
    nodes: Array.from(nodesMap.values()),
    edges: Array.from(edgesMap.values()),
    componentIdRemap,
  };
}
