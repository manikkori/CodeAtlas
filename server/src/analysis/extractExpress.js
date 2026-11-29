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

const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'all']);
const IGNORED_APP_MIDDLEWARES = new Set([
  'json',
  'urlencoded',
  'static',
  'text',
  'raw',
  'cors',
  'helmet',
  'morgan',
  'cookieParser',
  'compression',
  'rateLimit',
]);

function getCalleeName(node) {
  const unwrapped = unwrapExpression(node);
  if (!unwrapped) return null;
  if (unwrapped.type === 'Identifier') return unwrapped.name;
  if (
    unwrapped.type === 'MemberExpression' &&
    !unwrapped.computed &&
    unwrapped.object?.type === 'Identifier' &&
    unwrapped.property?.type === 'Identifier'
  ) {
    return `${unwrapped.object.name}.${unwrapped.property.name}`;
  }
  return null;
}

function flattenHandlerArgs(args) {
  const flat = [];
  for (const rawArg of args || []) {
    const arg = unwrapExpression(rawArg);
    if (!arg) continue;
    if (arg.type === 'ArrayExpression') {
      flat.push(...flattenHandlerArgs(arg.elements));
    } else {
      flat.push(arg);
    }
  }
  return flat;
}

function isBuiltinExpressHelper(argNode) {
  if (argNode?.type !== 'CallExpression') return false;
  const calleeName = getCalleeName(argNode.callee);
  if (!calleeName) return false;
  const shortName = calleeName.includes('.')
    ? calleeName.split('.').pop()
    : calleeName;
  return IGNORED_APP_MIDDLEWARES.has(shortName);
}

/**
 * Pure Extractor 2: extracts Express routes, middleware, controllers, and mount chains.
 */
export function extractExpress(parsedFiles, symbolTable) {
  const nodesMap = new Map();
  const edgesMap = new Map();
  const fileAnalysis = new Map();

  function addNode(node) {
    if (!nodesMap.has(node.id)) {
      nodesMap.set(node.id, node);
    }
    return nodesMap.get(node.id);
  }

  function addEdge(edge) {
    if (!edgesMap.has(edge.id)) {
      edgesMap.set(edge.id, edge);
    }
  }

  // Pass 1: per-file detection of Express apps/routers, mounts, router-level middlewares, and raw routes
  for (const pf of parsedFiles) {
    const info = {
      path: pf.path,
      isExpressFile: false,
      routerVars: new Set(),
      mounts: [], // { prefix, targetFile, targetVar, middlewares, line }
      routerMiddlewares: [], // { targetVar, node }
      rawRoutes: [], // { method, routePath, routerVar, handlers, startLine, endLine }
    };

    const fileInfo = symbolTable.fileIndex.get(pf.path);
    if (fileInfo) {
      for (const [, imp] of fileInfo.imports) {
        if (imp?.targetFile === null) {
          // relative imports tracked separately
        }
      }
    }

    traverse(pf.ast, {
      ImportDeclaration(path) {
        if (path.node.source?.value === 'express') {
          info.isExpressFile = true;
        }
      },
      CallExpression(path) {
        const callee = path.node.callee;
        if (callee?.type === 'Identifier' && callee.name === 'require') {
          const mod = extractLiteralString(path.node.arguments[0]);
          if (mod === 'express') {
            info.isExpressFile = true;
          }
        }
      },
      VariableDeclarator(path) {
        const init = unwrapExpression(path.node.init);
        if (path.node.id?.type !== 'Identifier' || init?.type !== 'CallExpression') {
          return;
        }
        const name = getCalleeName(init.callee);
        if (name === 'express' || name === 'express.Router' || name === 'Router') {
          info.isExpressFile = true;
          info.routerVars.add(path.node.id.name);
        }
      },
    });

    traverse(pf.ast, {
      CallExpression(path) {
        const node = path.node;
        const callee = unwrapExpression(node.callee);
        if (callee?.type !== 'MemberExpression' || callee.computed) return;
        const propName =
          callee.property?.type === 'Identifier' ? callee.property.name : null;
        if (!propName) return;

        // Pattern A: router.route('/path').get(h1).post(h2)
        if (
          HTTP_METHODS.has(propName.toLowerCase()) &&
          callee.object?.type === 'CallExpression'
        ) {
          let baseCall = callee.object;
          // Walk chained .get().post() back to .route(path)
          while (
            baseCall?.type === 'CallExpression' &&
            baseCall.callee?.type === 'MemberExpression' &&
            baseCall.callee.property?.type === 'Identifier' &&
            HTTP_METHODS.has(baseCall.callee.property.name.toLowerCase()) &&
            baseCall.callee.object?.type === 'CallExpression'
          ) {
            baseCall = baseCall.callee.object;
          }

          if (
            baseCall?.type === 'CallExpression' &&
            baseCall.callee?.type === 'MemberExpression' &&
            baseCall.callee.property?.name === 'route' &&
            baseCall.callee.object?.type === 'Identifier'
          ) {
            const routePath = extractLiteralString(baseCall.arguments[0]);
            if (routePath !== null) {
              const loc = getLoc(node);
              info.rawRoutes.push({
                method: propName.toUpperCase(),
                routePath,
                routerVar: baseCall.callee.object.name,
                handlers: flattenHandlerArgs(node.arguments),
                startLine: loc.startLine,
                endLine: loc.endLine,
              });
              info.isExpressFile = true;
              info.routerVars.add(baseCall.callee.object.name);
            }
          }
          return;
        }

        // Pattern B: app.use(...) / router.use(...)
        if (propName === 'use' && callee.object?.type === 'Identifier') {
          const routerVar = callee.object.name;
          if (!info.isExpressFile && !info.routerVars.has(routerVar)) return;

          const args = node.arguments || [];
          if (args.length === 0) return;

          const firstLit = extractLiteralString(args[0]);
          const prefix = firstLit !== null ? firstLit : '';
          const handlerArgs = flattenHandlerArgs(
            firstLit !== null ? args.slice(1) : args
          );

          const loc = getLoc(node);
          info.mounts.push({
            routerVar,
            prefix,
            hasExplicitPrefix: firstLit !== null,
            handlerArgs,
            line: loc.startLine,
          });
          return;
        }

        // Pattern C: app|router.METHOD(path, ...handlers)
        if (
          HTTP_METHODS.has(propName.toLowerCase()) &&
          callee.object?.type === 'Identifier'
        ) {
          const routerVar = callee.object.name;
          if (!info.isExpressFile && !info.routerVars.has(routerVar)) return;

          const routePath = extractLiteralString(node.arguments[0]);
          if (routePath === null) return;

          const loc = getLoc(node);
          info.rawRoutes.push({
            method: propName.toUpperCase(),
            routePath,
            routerVar,
            handlers: flattenHandlerArgs(node.arguments.slice(1)),
            startLine: loc.startLine,
            endLine: loc.endLine,
          });
        }
      },
    });

    fileAnalysis.set(pf.path, info);
  }

  // Pass 2: finalize mounts vs router-level middlewares once all files' routes/routerVars are known
  for (const info of fileAnalysis.values()) {
    const resolvedMounts = [];
    for (const mount of info.mounts) {
      const middlewares = [];
      let mountedRouter = null;

      for (const arg of mount.handlerArgs) {
        if (isBuiltinExpressHelper(arg)) {
          continue;
        }
        const refName = getCalleeName(arg);
        if (refName) {
          const resolved = symbolTable.resolveSymbol(info.path, refName);
          const targetAnalysis = resolved ? fileAnalysis.get(resolved.file) : null;
          if (
            resolved &&
            targetAnalysis &&
            (targetAnalysis.rawRoutes.length > 0 ||
              targetAnalysis.mounts.length > 0 ||
              targetAnalysis.routerVars.size > 0) &&
            (resolved.file !== info.path || targetAnalysis.routerVars.has(refName))
          ) {
            mountedRouter = {
              targetFile: resolved.file,
              targetVar: resolved.name,
            };
            continue;
          }
        }
        middlewares.push(arg);
      }

      if (mountedRouter) {
        resolvedMounts.push({
          prefix: mount.prefix,
          targetFile: mountedRouter.targetFile,
          targetVar: mountedRouter.targetVar,
          middlewares,
          line: mount.line,
        });
      } else {
        for (const mw of middlewares) {
          info.routerMiddlewares.push({
            targetVar: mount.routerVar,
            astNode: mw,
          });
        }
      }
    }
    info.mounts = resolvedMounts;
  }

  // Pass 3: propagate mount prefixes and mount middlewares across files via BFS
  const mountContextsByFile = new Map(); // targetFile -> [{ prefix, mountFile, mountLine, middlewares }]
  const queue = [];

  for (const info of fileAnalysis.values()) {
    for (const mount of info.mounts) {
      const ctx = {
        targetFile: mount.targetFile,
        prefix: mount.prefix || '',
        mountFile: info.path,
        mountLine: mount.line,
        middlewares: [...(mount.middlewares || [])],
      };
      queue.push({ ctx, visited: new Set([`${info.path}->${mount.targetFile}`]) });
    }
  }

  while (queue.length > 0) {
    const { ctx, visited } = queue.shift();
    if (!mountContextsByFile.has(ctx.targetFile)) {
      mountContextsByFile.set(ctx.targetFile, []);
    }
    mountContextsByFile.get(ctx.targetFile).push(ctx);

    const targetInfo = fileAnalysis.get(ctx.targetFile);
    if (!targetInfo) continue;

    for (const subMount of targetInfo.mounts) {
      const visitKey = `${ctx.targetFile}->${subMount.targetFile}`;
      if (visited.has(visitKey)) continue;
      const nextVisited = new Set(visited);
      nextVisited.add(visitKey);

      queue.push({
        ctx: {
          targetFile: subMount.targetFile,
          prefix: joinRoutePaths(ctx.prefix, subMount.prefix),
          mountFile: ctx.mountFile,
          mountLine: ctx.mountLine,
          middlewares: [...ctx.middlewares, ...(subMount.middlewares || [])],
        },
        visited: nextVisited,
      });
    }
  }

  function resolveHandlerToNode(sourceFile, astNode, kind, fallbackLabel, order = 0) {
    const loc = getLoc(astNode);

    // Handle factory call middleware like requireRole('admin')
    let targetNode = astNode;
    if (astNode?.type === 'CallExpression') {
      targetNode = unwrapExpression(astNode.callee);
    }

    const refName = getCalleeName(targetNode);
    if (refName) {
      const resolved = symbolTable.resolveSymbol(sourceFile, refName);
      if (resolved) {
        const displayName =
          resolved.name && resolved.name !== 'default'
            ? resolved.name
            : refName.split('.').pop();
        return addNode(
          makeNode({
            id: makeNodeId(kind, resolved.file, displayName),
            type: kind,
            label: displayName,
            file: resolved.file,
            startLine: resolved.startLine,
            endLine: resolved.endLine,
            meta: { name: displayName, order },
          })
        );
      }
      return addNode(
        makeNode({
          id: makeNodeId(kind, sourceFile, `${refName}_${loc.startLine}`),
          type: kind,
          label: refName,
          file: sourceFile,
          startLine: loc.startLine,
          endLine: loc.endLine,
          meta: { name: refName, unresolved: true, order },
        })
      );
    }

    // Inline arrow or function expression
    return addNode(
      makeNode({
        id: makeNodeId(kind, sourceFile, `${kind}_${loc.startLine}`),
        type: kind,
        label: fallbackLabel,
        file: sourceFile,
        startLine: loc.startLine,
        endLine: loc.endLine,
        meta: { inline: true, order },
      })
    );
  }

  // Pass 4: materialize route, middleware, and controller nodes + edges
  for (const info of fileAnalysis.values()) {
    if (info.rawRoutes.length === 0) continue;

    const mountContexts = mountContextsByFile.get(info.path) || [
      {
        targetFile: info.path,
        prefix: '',
        mountFile: info.path,
        mountLine: 1,
        middlewares: [],
      },
    ];

    for (const ctx of mountContexts) {
      for (const route of info.rawRoutes) {
        const fullPath = joinRoutePaths(ctx.prefix, route.routePath);
        const routeNode = addNode(
          makeNode({
            id: makeNodeId(
              'route',
              info.path,
              `${route.method}_${fullPath}_${route.startLine}`
            ),
            type: 'route',
            label: `${route.method} ${fullPath}`,
            file: info.path,
            startLine: route.startLine,
            endLine: route.endLine,
            meta: {
              method: route.method,
              path: fullPath,
              routePath: route.routePath,
              mountPrefix: ctx.prefix,
            },
          })
        );

        const mountFileId = makeNodeId('file', ctx.mountFile || info.path, 1);
        addEdge(
          makeEdge({
            from: routeNode.id,
            to: mountFileId,
            type: 'mounted_at',
            meta: {
              prefix: ctx.prefix || '/',
              mountLine: ctx.mountLine || route.startLine,
            },
          })
        );

        const routeHandlers = route.handlers || [];
        const controllerArg =
          routeHandlers.length > 0 ? routeHandlers[routeHandlers.length - 1] : null;
        const routeLevelMiddlewares =
          routeHandlers.length > 1 ? routeHandlers.slice(0, -1) : [];

        const scopedRouterMiddlewares = info.routerMiddlewares
          .filter((rm) => !rm.targetVar || rm.targetVar === route.routerVar)
          .map((rm) => ({ sourceFile: info.path, astNode: rm.astNode }));

        const allMiddlewares = [
          ...ctx.middlewares.map((astNode) => ({
            sourceFile: ctx.mountFile || info.path,
            astNode,
          })),
          ...scopedRouterMiddlewares,
          ...routeLevelMiddlewares.map((astNode) => ({
            sourceFile: info.path,
            astNode,
          })),
        ];

        allMiddlewares.forEach((mw, index) => {
          const mwNode = resolveHandlerToNode(
            mw.sourceFile,
            mw.astNode,
            'middleware',
            `middleware_${index + 1}`,
            index
          );
          addEdge(
            makeEdge({
              from: routeNode.id,
              to: mwNode.id,
              type: 'applies_middleware',
              meta: { order: index },
            })
          );
        });

        if (controllerArg) {
          const ctrlNode = resolveHandlerToNode(
            info.path,
            controllerArg,
            'controller',
            `${route.method} ${fullPath} handler`
          );
          addEdge(
            makeEdge({
              from: routeNode.id,
              to: ctrlNode.id,
              type: 'handled_by',
              meta: { method: route.method, path: fullPath },
            })
          );
        }
      }
    }
  }

  return {
    nodes: Array.from(nodesMap.values()),
    edges: Array.from(edgesMap.values()),
  };
}
