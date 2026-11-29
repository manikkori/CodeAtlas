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

const AXIOS_METHODS = new Set([
  'get',
  'post',
  'put',
  'patch',
  'delete',
  'head',
  'options',
]);

function extractBasePathSuffix(rawBase) {
  if (!rawBase) return '';
  const cleaned = String(rawBase)
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/\$\{[^}]+\}/g, '')
    .trim();
  if (!cleaned || cleaned === '/') return '';
  return cleaned.startsWith('/') ? cleaned.replace(/\/+$/, '') : `/${cleaned}`;
}

function expressionToUrlString(astNode) {
  const node = unwrapExpression(astNode);
  if (!node) return null;

  if (node.type === 'StringLiteral') {
    return node.value;
  }

  if (node.type === 'TemplateLiteral') {
    let out = '';
    for (let i = 0; i < node.quasis.length; i += 1) {
      out += node.quasis[i].value.cooked ?? node.quasis[i].value.raw ?? '';
      if (i < node.expressions.length) {
        const expr = node.expressions[i];
        // Leading env/base URL expression -> strip rather than turn into :param
        if (i === 0 && out === '' && isBaseOrEnvExpression(expr)) {
          continue;
        }
        out += ':param';
      }
    }
    return out;
  }

  if (node.type === 'BinaryExpression' && node.operator === '+') {
    const leftStr = isBaseOrEnvExpression(node.left)
      ? ''
      : expressionToUrlString(node.left);
    const rightStr = expressionToUrlString(node.right);
    if (leftStr === null && rightStr === null) return null;
    return `${leftStr ?? ''}${rightStr ?? ':param'}`;
  }

  if (node.type === 'Identifier') {
    return null;
  }

  return null;
}

function isBaseOrEnvExpression(astNode) {
  const node = unwrapExpression(astNode);
  if (!node) return false;
  if (node.type === 'MemberExpression') {
    // import.meta.env.X or process.env.X
    let cur = node;
    while (cur?.type === 'MemberExpression') {
      if (cur.property?.name === 'env') return true;
      cur = cur.object;
    }
  }
  if (node.type === 'Identifier') {
    return /base|api_?url|origin|host/i.test(node.name);
  }
  return false;
}

/**
 * Normalizes a raw API URL string (stripping origin/env prefixes, query strings, and normalizing slashes).
 */
export function normalizeApiUrl(rawUrl, basePrefix = '') {
  if (!rawUrl) return null;
  let cleaned = String(rawUrl)
    .trim()
    .replace(/^https?:\/\/[^/]+/i, '')
    .split('?')[0]
    .split('#')[0];

  if (!cleaned) {
    cleaned = '/';
  }
  if (!cleaned.startsWith('/')) {
    cleaned = `/${cleaned}`;
  }
  cleaned = cleaned.replace(/\/+/g, '/');
  if (cleaned.length > 1) {
    cleaned = cleaned.replace(/\/+$/, '');
  }

  if (basePrefix && !cleaned.startsWith(`${basePrefix}/`) && cleaned !== basePrefix) {
    cleaned = joinRoutePaths(basePrefix, cleaned);
  }

  return cleaned;
}

function readObjectMethodAndUrl(objExpr) {
  const obj = unwrapExpression(objExpr);
  if (!obj || obj.type !== 'ObjectExpression') return {};
  let method = null;
  let url = null;

  for (const prop of obj.properties || []) {
    if (prop.type !== 'ObjectProperty' || prop.key?.type !== 'Identifier') {
      continue;
    }
    if (prop.key.name === 'method') {
      const m = extractLiteralString(prop.value);
      if (m) method = m.toUpperCase();
    } else if (prop.key.name === 'url') {
      url = expressionToUrlString(prop.value);
    }
  }
  return { method, url };
}

function splitSegments(pathname) {
  return String(pathname || '')
    .split('/')
    .filter(Boolean);
}

/**
 * Param-aware URL matching between a frontend API call and a backend Express route.
 */
export function isRoutePathMatch(callPath, routePath) {
  const callSegs = splitSegments(callPath);
  const routeSegs = splitSegments(routePath);

  if (callSegs.length !== routeSegs.length) {
    return false;
  }

  for (let i = 0; i < callSegs.length; i += 1) {
    const c = callSegs[i];
    const r = routeSegs[i];
    if (c === r) continue;
    if (c.startsWith(':') || r.startsWith(':')) continue;
    return false;
  }

  return true;
}

/**
 * Pure Extractor 5: extracts frontend API calls and links them to backend Express route nodes.
 */
export function extractApiCalls(
  parsedFiles,
  symbolTable,
  reactNodes = [],
  routeNodes = []
) {
  const axiosImportNames = new Map(); // file -> Set(localNames bound to axios)
  const customClients = new Map(); // `${file}::${localOrDefault}` -> { basePrefix }

  // Pass 1: discover axios imports and axios.create({ baseURL }) instances
  for (const pf of parsedFiles) {
    const fileInfo = symbolTable.fileIndex.get(pf.path);
    const localAxios = new Set();

    traverse(pf.ast, {
      ImportDeclaration(path) {
        if (path.node.source?.value === 'axios') {
          for (const spec of path.node.specifiers || []) {
            if (spec.type === 'ImportDefaultSpecifier') {
              localAxios.add(spec.local.name);
            }
          }
        }
      },
      VariableDeclarator(path) {
        const init = unwrapExpression(path.node.init);
        if (path.node.id?.type !== 'Identifier' || init?.type !== 'CallExpression') {
          return;
        }
        const callee = unwrapExpression(init.callee);
        const isAxiosCreate =
          callee?.type === 'MemberExpression' &&
          callee.object?.type === 'Identifier' &&
          localAxios.has(callee.object.name) &&
          callee.property?.name === 'create';

        if (!isAxiosCreate) return;

        let basePrefix = '';
        const cfg = unwrapExpression(init.arguments?.[0]);
        if (cfg?.type === 'ObjectExpression') {
          for (const prop of cfg.properties || []) {
            if (
              prop.type === 'ObjectProperty' &&
              prop.key?.type === 'Identifier' &&
              prop.key.name === 'baseURL'
            ) {
              const rawBase = expressionToUrlString(prop.value);
              basePrefix = extractBasePathSuffix(rawBase);
            }
          }
        }

        const clientMeta = { basePrefix };
        customClients.set(`${pf.path}::${path.node.id.name}`, clientMeta);
        if (
          fileInfo?.defaultExport?.localName === path.node.id.name ||
          fileInfo?.cjsDefaultExport?.localName === path.node.id.name
        ) {
          customClients.set(`${pf.path}::default`, clientMeta);
        }
      },
    });

    axiosImportNames.set(pf.path, localAxios);
  }

  function resolveClientInfo(filePath, identifierName) {
    const localAxios = axiosImportNames.get(filePath);
    if (localAxios?.has(identifierName)) {
      return { basePrefix: '' };
    }
    if (customClients.has(`${filePath}::${identifierName}`)) {
      return customClients.get(`${filePath}::${identifierName}`);
    }
    const resolved = symbolTable.resolveSymbol(filePath, identifierName);
    if (resolved) {
      return (
        customClients.get(`${resolved.file}::${resolved.name}`) ||
        customClients.get(`${resolved.file}::default`) ||
        null
      );
    }
    return null;
  }

  // Pass 2: collect API calls across parsed files
  const nodesMap = new Map();
  const edgesMap = new Map();
  const helperCalls = []; // { file, functionName, apiCallNode }

  const reactNodesByFile = new Map();
  for (const rn of reactNodes) {
    if (!reactNodesByFile.has(rn.file)) reactNodesByFile.set(rn.file, []);
    reactNodesByFile.get(rn.file).push(rn);
  }

  for (const pf of parsedFiles) {
    const fileInfo = symbolTable.fileIndex.get(pf.path);
    const localDecls = fileInfo ? Array.from(fileInfo.declarations.values()) : [];
    const fileReactNodes = reactNodesByFile.get(pf.path) || [];

    traverse(pf.ast, {
      CallExpression(path) {
        const node = path.node;
        const callee = unwrapExpression(node.callee);
        let method = null;
        let rawUrl = null;
        let basePrefix = '';

        // Form 1: fetch(url, { method })
        if (callee?.type === 'Identifier' && callee.name === 'fetch') {
          rawUrl = expressionToUrlString(node.arguments?.[0]);
          const opts = readObjectMethodAndUrl(node.arguments?.[1]);
          method = opts.method || 'GET';
        }
        // Form 2: axios({ method, url }) or client({ method, url })
        else if (callee?.type === 'Identifier') {
          const client = resolveClientInfo(pf.path, callee.name);
          if (!client) return;
          basePrefix = client.basePrefix || '';

          const firstArg = unwrapExpression(node.arguments?.[0]);
          if (firstArg?.type === 'ObjectExpression') {
            const cfg = readObjectMethodAndUrl(firstArg);
            method = cfg.method || 'GET';
            rawUrl = cfg.url;
          } else {
            rawUrl = expressionToUrlString(firstArg);
            const opts = readObjectMethodAndUrl(node.arguments?.[1]);
            method = opts.method || 'GET';
          }
        }
        // Form 3: axios.METHOD(url) or client.METHOD(url) or client.request({...})
        else if (
          callee?.type === 'MemberExpression' &&
          !callee.computed &&
          callee.object?.type === 'Identifier' &&
          callee.property?.type === 'Identifier'
        ) {
          const client = resolveClientInfo(pf.path, callee.object.name);
          if (!client) return;
          basePrefix = client.basePrefix || '';
          const prop = callee.property.name.toLowerCase();

          if (AXIOS_METHODS.has(prop)) {
            method = prop.toUpperCase();
            rawUrl = expressionToUrlString(node.arguments?.[0]);
          } else if (prop === 'request') {
            const cfg = readObjectMethodAndUrl(node.arguments?.[0]);
            method = cfg.method || 'GET';
            rawUrl = cfg.url;
          }
        }

        if (!method || !rawUrl) return;

        const normalizedPath = normalizeApiUrl(rawUrl, basePrefix);
        if (!normalizedPath) return;

        const loc = getLoc(node);
        const apiCallNode = makeNode({
          id: makeNodeId('api_call', pf.path, `${method}_${loc.startLine}`),
          type: 'api_call',
          label: `${method} ${normalizedPath}`,
          file: pf.path,
          startLine: loc.startLine,
          endLine: loc.endLine,
          meta: {
            method,
            url: rawUrl,
            normalizedPath,
            unmatched: false,
          },
        });

        // Match against backend routes
        let matchedRoute = routeNodes.find(
          (r) =>
            (r.meta?.method === method || r.meta?.method === 'ALL') &&
            isRoutePathMatch(normalizedPath, r.meta?.path)
        );

        if (!matchedRoute && !normalizedPath.startsWith('/api/')) {
          const withApiPrefix = joinRoutePaths('/api', normalizedPath);
          const prefixMatches = routeNodes.filter(
            (r) =>
              (r.meta?.method === method || r.meta?.method === 'ALL') &&
              isRoutePathMatch(withApiPrefix, r.meta?.path)
          );
          if (prefixMatches.length === 1) {
            matchedRoute = prefixMatches[0];
          }
        }

        if (matchedRoute) {
          const edge = makeEdge({
            from: apiCallNode.id,
            to: matchedRoute.id,
            type: 'calls_api',
            meta: {
              method,
              path: normalizedPath,
              routePath: matchedRoute.meta?.path,
            },
          });
          edgesMap.set(edge.id, edge);
        } else {
          apiCallNode.meta.unmatched = true;
        }

        nodesMap.set(apiCallNode.id, apiCallNode);

        // Attach to enclosing React component/page or helper function
        const enclosingReact = fileReactNodes.find(
          (rn) => loc.startLine >= rn.startLine && loc.startLine <= rn.endLine
        );
        if (enclosingReact) {
          apiCallNode.meta.enclosingNodeId = enclosingReact.id;
          const triggerEdge = makeEdge({
            from: enclosingReact.id,
            to: apiCallNode.id,
            type: 'calls_api',
            meta: { role: 'trigger', line: loc.startLine },
          });
          edgesMap.set(triggerEdge.id, triggerEdge);
        } else {
          const enclosingDecl = localDecls.find(
            (d) => loc.startLine >= d.startLine && loc.startLine <= d.endLine
          );
          if (enclosingDecl) {
            helperCalls.push({
              file: pf.path,
              functionName: enclosingDecl.name,
              apiCallNode,
            });
          } else {
            const fileNodeId = makeNodeId('file', pf.path, 1);
            apiCallNode.meta.enclosingNodeId = fileNodeId;
            const triggerEdge = makeEdge({
              from: fileNodeId,
              to: apiCallNode.id,
              type: 'calls_api',
              meta: { role: 'trigger', line: loc.startLine },
            });
            edgesMap.set(triggerEdge.id, triggerEdge);
          }
        }
      },
    });
  }

  // Pass 3: connect React components calling API helper functions (e.g., loginUser())
  if (helperCalls.length > 0) {
    const helperLookup = new Map();
    for (const h of helperCalls) {
      const key = `${h.file}::${h.functionName}`;
      if (!helperLookup.has(key)) helperLookup.set(key, []);
      helperLookup.get(key).push(h.apiCallNode);
    }

    for (const pf of parsedFiles) {
      const fileReactNodes = reactNodesByFile.get(pf.path) || [];
      if (fileReactNodes.length === 0) continue;

      traverse(pf.ast, {
        CallExpression(path) {
          const callee = unwrapExpression(path.node.callee);
          const refName =
            callee?.type === 'Identifier'
              ? callee.name
              : callee?.type === 'MemberExpression' &&
                  callee.object?.type === 'Identifier' &&
                  callee.property?.type === 'Identifier'
                ? `${callee.object.name}.${callee.property.name}`
                : null;
          if (!refName) return;

          const resolved = symbolTable.resolveSymbol(pf.path, refName);
          if (!resolved) return;

          const matchedApis = helperLookup.get(`${resolved.file}::${resolved.name}`);
          if (!matchedApis) return;

          const line = getLoc(path.node).startLine;
          const enclosingReact = fileReactNodes.find(
            (rn) => line >= rn.startLine && line <= rn.endLine
          );
          if (!enclosingReact) return;

          for (const apiNode of matchedApis) {
            apiNode.meta.enclosingNodeId = enclosingReact.id;
            const edge = makeEdge({
              from: enclosingReact.id,
              to: apiNode.id,
              type: 'calls_api',
              meta: { role: 'trigger', viaHelper: resolved.name, line },
            });
            edgesMap.set(edge.id, edge);
          }
        },
      });
    }
  }

  return {
    nodes: Array.from(nodesMap.values()),
    edges: Array.from(edgesMap.values()),
  };
}
