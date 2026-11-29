const AUTH_MIDDLEWARE_RE =
  /auth|protect|verify|requireauth|isauthenticated|jwt|token|guard|session/i;

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function isAuthLikeMiddleware(name) {
  return AUTH_MIDDLEWARE_RE.test(String(name || ''));
}

/**
 * Summarizes backend routes, middleware chains, auth protection, and frontend callers.
 */
export function buildApiEndpointsSummary(graph) {
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const outgoingByNode = new Map();
  const incomingByNode = new Map();
  for (const edge of edges) {
    if (!outgoingByNode.has(edge.from)) outgoingByNode.set(edge.from, []);
    outgoingByNode.get(edge.from).push(edge);
    if (!incomingByNode.has(edge.to)) incomingByNode.set(edge.to, []);
    incomingByNode.get(edge.to).push(edge);
  }

  const routeNodes = nodes.filter((n) => n.type === 'route');
  const endpoints = [];
  const relevantNodeIds = new Set();
  const relevantEdgeIds = new Set();

  for (const route of routeNodes) {
    const method = String(route.meta?.method || 'GET').toUpperCase();
    const fullPath = route.meta?.path || route.label || '/';

    const mwEdges = (outgoingByNode.get(route.id) || [])
      .filter((e) => e.type === 'applies_middleware')
      .sort((a, b) => (a.meta?.order ?? 0) - (b.meta?.order ?? 0));

    const middlewares = mwEdges
      .map((e) => {
        const mwNode = nodeMap.get(e.to);
        if (mwNode) {
          relevantNodeIds.add(mwNode.id);
          relevantEdgeIds.add(e.id);
        }
        return mwNode;
      })
      .filter(Boolean);

    const isProtected = middlewares.some((mw) => isAuthLikeMiddleware(mw.label));
    const isUnprotectedMutation =
      MUTATION_METHODS.has(method) && !isProtected;

    const ctrlEdge = (outgoingByNode.get(route.id) || []).find(
      (e) => e.type === 'handled_by'
    );
    const controller = ctrlEdge ? nodeMap.get(ctrlEdge.to) || null : null;
    if (controller && ctrlEdge) {
      relevantNodeIds.add(controller.id);
      relevantEdgeIds.add(ctrlEdge.id);
    }

    const apiCallEdges = (incomingByNode.get(route.id) || []).filter(
      (e) => e.type === 'calls_api'
    );
    const callersMap = new Map();

    for (const apiEdge of apiCallEdges) {
      const apiNode = nodeMap.get(apiEdge.from);
      if (!apiNode) continue;
      relevantNodeIds.add(apiNode.id);
      relevantEdgeIds.add(apiEdge.id);

      const triggerEdges = (incomingByNode.get(apiNode.id) || []).filter(
        (e) => e.type === 'calls_api'
      );
      for (const trig of triggerEdges) {
        const caller = nodeMap.get(trig.from);
        if (!caller) continue;
        relevantNodeIds.add(caller.id);
        relevantEdgeIds.add(trig.id);
        if (!callersMap.has(caller.id)) {
          callersMap.set(caller.id, caller);
        }
      }
    }

    relevantNodeIds.add(route.id);

    endpoints.push({
      id: route.id,
      method,
      path: fullPath,
      file: route.file,
      startLine: route.startLine,
      middlewares,
      isProtected,
      isUnprotectedMutation,
      controller,
      callers: Array.from(callersMap.values()),
    });
  }

  endpoints.sort(
    (a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method)
  );

  return {
    endpoints,
    subgraphNodes: nodes.filter((n) => relevantNodeIds.has(n.id)),
    subgraphEdges: edges.filter((e) => relevantEdgeIds.has(e.id)),
  };
}
