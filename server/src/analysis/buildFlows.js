/**
 * Builds deterministic request + mirrored response flows for every matched api_call -> route chain.
 */
export function buildFlows({ nodes = [], edges = [] }) {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const outgoingByNode = new Map();
  const incomingByNode = new Map();

  for (const edge of edges) {
    if (!outgoingByNode.has(edge.from)) outgoingByNode.set(edge.from, []);
    outgoingByNode.get(edge.from).push(edge);

    if (!incomingByNode.has(edge.to)) incomingByNode.set(edge.to, []);
    incomingByNode.get(edge.to).push(edge);
  }

  const flows = [];
  const usedIds = new Map();

  const apiCallNodes = nodes.filter((n) => n.type === 'api_call');

  for (const apiNode of apiCallNodes) {
    // Outgoing calls_api edge from api_call -> route
    const routeEdges = (outgoingByNode.get(apiNode.id) || []).filter((e) => {
      if (e.type !== 'calls_api') return false;
      const target = nodeMap.get(e.to);
      return target?.type === 'route';
    });

    for (const apiToRouteEdge of routeEdges) {
      const routeNode = nodeMap.get(apiToRouteEdge.to);
      if (!routeNode) continue;

      // Upstream UI caller chain: optional page -> component -> api_call
      const requestSteps = [];
      const triggerEdge = (incomingByNode.get(apiNode.id) || []).find(
        (e) => e.type === 'calls_api'
      );

      const callerNode = triggerEdge ? nodeMap.get(triggerEdge.from) : null;
      let parentPageEdge = null;
      let parentPageNode = null;

      if (callerNode && callerNode.type === 'component') {
        parentPageEdge = (incomingByNode.get(callerNode.id) || []).find((e) => {
          if (e.type !== 'renders') return false;
          return nodeMap.get(e.from)?.type === 'page';
        });
        if (parentPageEdge) {
          parentPageNode = nodeMap.get(parentPageEdge.from);
        }
      }

      if (parentPageNode && parentPageEdge) {
        requestSteps.push({
          nodeId: parentPageNode.id,
          direction: 'request',
          edgeId: null,
        });
        requestSteps.push({
          nodeId: callerNode.id,
          direction: 'request',
          edgeId: parentPageEdge.id,
        });
        requestSteps.push({
          nodeId: apiNode.id,
          direction: 'request',
          edgeId: triggerEdge.id,
        });
      } else if (callerNode && triggerEdge) {
        requestSteps.push({
          nodeId: callerNode.id,
          direction: 'request',
          edgeId: null,
        });
        requestSteps.push({
          nodeId: apiNode.id,
          direction: 'request',
          edgeId: triggerEdge.id,
        });
      } else {
        requestSteps.push({
          nodeId: apiNode.id,
          direction: 'request',
          edgeId: null,
        });
      }

      // api_call -> route
      requestSteps.push({
        nodeId: routeNode.id,
        direction: 'request',
        edgeId: apiToRouteEdge.id,
      });

      // route -> middleware(s)
      const mwEdges = (outgoingByNode.get(routeNode.id) || [])
        .filter((e) => e.type === 'applies_middleware')
        .sort((a, b) => (a.meta?.order ?? 0) - (b.meta?.order ?? 0));

      for (const mwEdge of mwEdges) {
        if (nodeMap.has(mwEdge.to)) {
          requestSteps.push({
            nodeId: mwEdge.to,
            direction: 'request',
            edgeId: mwEdge.id,
          });
        }
      }

      // route -> controller
      const ctrlEdge = (outgoingByNode.get(routeNode.id) || []).find(
        (e) => e.type === 'handled_by'
      );
      const ctrlNode = ctrlEdge ? nodeMap.get(ctrlEdge.to) : null;

      if (ctrlNode && ctrlEdge) {
        requestSteps.push({
          nodeId: ctrlNode.id,
          direction: 'request',
          edgeId: ctrlEdge.id,
        });

        // controller -> model(s) -> collection(s)
        const modelEdges = (outgoingByNode.get(ctrlNode.id) || []).filter(
          (e) => e.type === 'uses_model'
        );

        const seenModels = new Set();
        for (const modelEdge of modelEdges) {
          if (seenModels.has(modelEdge.to)) continue;
          seenModels.add(modelEdge.to);

          const modelNode = nodeMap.get(modelEdge.to);
          if (!modelNode) continue;

          requestSteps.push({
            nodeId: modelNode.id,
            direction: 'request',
            edgeId: modelEdge.id,
          });

          const queryEdge = (outgoingByNode.get(modelNode.id) || []).find(
            (e) => e.type === 'queries'
          );
          if (queryEdge && nodeMap.has(queryEdge.to)) {
            requestSteps.push({
              nodeId: queryEdge.to,
              direction: 'request',
              edgeId: queryEdge.id,
            });
          }
        }
      }

      // Build mirrored response steps back up to entryNodeId
      const responseSteps = [];
      for (let i = requestSteps.length - 2; i >= 0; i -= 1) {
        const currentStep = requestSteps[i];
        const previousForwardStep = requestSteps[i + 1];
        // Skip middleware nodes on the response return leg
        const currentNode = nodeMap.get(currentStep.nodeId);
        if (currentNode?.type === 'middleware') {
          continue;
        }
        responseSteps.push({
          nodeId: currentStep.nodeId,
          direction: 'response',
          edgeId: previousForwardStep.edgeId,
        });
      }

      const method = routeNode.meta?.method || apiNode.meta?.method || 'GET';
      const routePath =
        routeNode.meta?.path || apiNode.meta?.normalizedPath || '/';
      const baseId = `flow:${method}_${routePath}`;
      const seenCount = (usedIds.get(baseId) || 0) + 1;
      usedIds.set(baseId, seenCount);

      flows.push({
        id: seenCount === 1 ? baseId : `${baseId}#${seenCount}`,
        title: `${method} ${routePath}`,
        entryNodeId: requestSteps[0].nodeId,
        steps: [...requestSteps, ...responseSteps],
      });
    }
  }

  return flows;
}
