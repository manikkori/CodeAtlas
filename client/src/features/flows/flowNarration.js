function formatLineRef(node) {
  if (!node?.file) return 'unknown location';
  if (node.endLine && node.endLine !== node.startLine) {
    return `${node.file}:${node.startLine}-${node.endLine}`;
  }
  return `${node.file}:${node.startLine || 1}`;
}

function buildStepTitle(node, direction) {
  const label = node?.label || node?.id || 'Unknown step';
  switch (node?.type) {
    case 'page':
      return direction === 'response'
        ? `Page ${label} updates`
        : `Page ${label}`;
    case 'component':
      return direction === 'response'
        ? `Component ${label} receives response`
        : `Component ${label}`;
    case 'api_call':
      return direction === 'response'
        ? `Response from ${label}`
        : `Call ${label}`;
    case 'route':
      return direction === 'response'
        ? `Route ${label} sends response`
        : `Express route ${label}`;
    case 'middleware':
      return `Middleware ${label}`;
    case 'controller':
      return direction === 'response'
        ? `Controller ${label} responds`
        : `Controller ${label}`;
    case 'model':
      return direction === 'response'
        ? `Model ${label} returns data`
        : `Mongoose model ${label}`;
    case 'collection':
      return `Collection ${label}`;
    default:
      return label;
  }
}

function buildStepNarration(node, direction, { prevNode, nextNode, edge }) {
  const label = node?.label || 'unknown';
  const loc = formatLineRef(node);

  if (direction === 'request') {
    switch (node?.type) {
      case 'page': {
        const routeHint = node.meta?.routePath
          ? ` (route ${node.meta.routePath})`
          : '';
        if (nextNode?.type === 'component') {
          return `React page ${label}${routeHint} renders ${nextNode.label} at ${loc}.`;
        }
        if (nextNode?.type === 'api_call') {
          return `React page ${label}${routeHint} sends ${nextNode.label}.`;
        }
        return `User interacts with React page ${label}${routeHint} at ${loc}.`;
      }
      case 'component': {
        if (nextNode?.type === 'api_call') {
          return `The React component ${label} sends ${nextNode.label}.`;
        }
        return `React component ${label} triggers the request from ${loc}.`;
      }
      case 'api_call': {
        return `The frontend sends ${label} from ${loc} to the Express backend.`;
      }
      case 'route': {
        if (nextNode?.type === 'middleware') {
          return `Express matches ${label} and routes it through middleware ${nextNode.label}.`;
        }
        if (nextNode?.type === 'controller') {
          return `Express matches ${label} and dispatches to controller ${nextNode.label}.`;
        }
        return `Express matches incoming request on route ${label} (${loc}).`;
      }
      case 'middleware': {
        return `Middleware ${label} inspects and guards the request at ${loc} before continuing.`;
      }
      case 'controller': {
        if (nextNode?.type === 'model') {
          return `Controller ${label} runs request logic and queries Mongoose model ${nextNode.label}.`;
        }
        return `Controller ${label} handles the request at ${loc}.`;
      }
      case 'model': {
        const op = edge?.meta?.operation || 'query';
        const collectionLabel =
          nextNode?.type === 'collection' ? nextNode.label : 'MongoDB';
        return `Mongoose model ${label} executes ${op} against collection ${collectionLabel}.`;
      }
      case 'collection': {
        return `MongoDB collection ${label} processes the database operation for ${prevNode?.label || 'the model'}.`;
      }
      default:
        return `Execution reaches ${label} at ${loc}.`;
    }
  }

  // Response phase
  switch (node?.type) {
    case 'collection':
      return `MongoDB collection ${label} returns query results.`;
    case 'model':
      return `Mongoose model ${label} hydrates documents and returns control to ${nextNode?.label || 'the controller'}.`;
    case 'controller':
      return `Controller ${label} prepares the JSON response payload at ${loc}.`;
    case 'route':
      return `Express route ${label} transmits the HTTP response back to the client.`;
    case 'api_call':
      return `The frontend ${label} call resolves with the server response at ${loc}.`;
    case 'component':
      return `The React component ${label} receives the response and updates UI state.`;
    case 'page':
      return `React page ${label} reflects the final response for the user.`;
    default:
      return `Response returns through ${label} at ${loc}.`;
  }
}

/**
 * Converts a deterministic Flow or AI Storyboard into playable FlowPlayer steps.
 */
export function buildPlayableFlow(flowOrStoryboard, graph) {
  if (!flowOrStoryboard || !graph) return null;

  const nodeMap = new Map((graph.nodes || []).map((n) => [n.id, n]));
  const edgeMap = new Map((graph.edges || []).map((e) => [e.id, e]));
  const rawSteps = flowOrStoryboard.steps || [];

  const findConnectingEdgeId = (fromId, toId) => {
    if (!fromId || !toId) return null;
    const candidates = (graph.edges || []).filter(
      (e) =>
        (e.from === fromId && e.to === toId) ||
        (e.from === toId && e.to === fromId)
    );
    if (candidates.length === 0) return null;
    const preferred = candidates.find((e) => e.type !== 'imports');
    return (preferred || candidates[0]).id;
  };

  const steps = rawSteps.map((step, index) => {
    const node = nodeMap.get(step.nodeId) || null;
    const prevNode =
      index > 0 ? nodeMap.get(rawSteps[index - 1]?.nodeId) || null : null;
    const nextNode =
      index < rawSteps.length - 1
        ? nodeMap.get(rawSteps[index + 1]?.nodeId) || null
        : null;
    const resolvedEdgeId =
      step.edgeId ||
      (index > 0
        ? findConnectingEdgeId(rawSteps[index - 1]?.nodeId, step.nodeId)
        : null);
    const edge = resolvedEdgeId ? edgeMap.get(resolvedEdgeId) || null : null;
    const direction = step.direction === 'response' ? 'response' : 'request';

    return {
      index,
      nodeId: step.nodeId,
      direction,
      edgeId: resolvedEdgeId,
      nodeType: node?.type || 'file',
      label: node?.label || step.title || step.nodeId,
      title: step.title || buildStepTitle(node, direction),
      narration:
        step.narration ||
        buildStepNarration(node, direction, { prevNode, nextNode, edge }),
      file: step.file || node?.file || '',
      startLine: Number(step.startLine || node?.startLine) || 1,
      endLine:
        Number(step.endLine || node?.endLine || step.startLine || node?.startLine) ||
        1,
    };
  });

  return {
    id: flowOrStoryboard.id || flowOrStoryboard.title,
    title: flowOrStoryboard.title || 'Untitled Flow',
    summary: flowOrStoryboard.summary || '',
    source: flowOrStoryboard.source || 'deterministic',
    entryNodeId: flowOrStoryboard.entryNodeId || steps[0]?.nodeId || '',
    steps,
  };
}
