function clampLineRange(node, fileMap) {
  const fileDoc = fileMap.get(node.file);
  const maxLine = Math.max(1, Number(fileDoc?.lineCount) || 1);
  const startLine = Math.max(1, Math.min(Number(node.startLine) || 1, maxLine));
  const endLine = Math.max(
    startLine,
    Math.min(Number(node.endLine) || startLine, maxLine)
  );
  return { startLine, endLine };
}

function formatFallbackStepNarration(node, direction, nextNode) {
  const label = node?.label || 'step';
  const loc = `${node?.file || ''}:${node?.startLine || 1}`;
  if (direction === 'response') {
    return `${node?.type || 'Component'} ${label} returns response data (${loc}).`;
  }
  switch (node?.type) {
    case 'page':
      return `React page ${label} initiates the flow at ${loc}.`;
    case 'component':
      return nextNode?.type === 'api_call'
        ? `The React component ${label} sends ${nextNode.label}.`
        : `React component ${label} triggers the action at ${loc}.`;
    case 'api_call':
      return `Frontend call ${label} dispatches the request from ${loc}.`;
    case 'route':
      return `Express route ${label} matches the endpoint at ${loc}.`;
    case 'middleware':
      return `Middleware ${label} validates the request at ${loc}.`;
    case 'controller':
      return `Controller ${label} runs handler logic at ${loc}.`;
    case 'model':
      return `Mongoose model ${label} executes database query logic at ${loc}.`;
    case 'collection':
      return `MongoDB collection ${label} handles persistence at ${loc}.`;
    default:
      return `Execution passes through ${label} at ${loc}.`;
  }
}

/**
 * Builds a verified deterministic fallback Storyboard matching the Phase 5 contract.
 */
export function buildFallbackStoryboard({
  question,
  graph,
  fileMap,
  retrieval,
}) {
  const nodeMap = new Map((graph?.nodes || []).map((n) => [n.id, n]));
  const bestFlow =
    retrieval?.candidateFlows?.[0] || (graph?.flows || [])[0] || null;

  if (bestFlow && Array.isArray(bestFlow.steps) && bestFlow.steps.length > 0) {
    const validSteps = [];
    for (let i = 0; i < bestFlow.steps.length; i += 1) {
      const rawStep = bestFlow.steps[i];
      const node = nodeMap.get(rawStep.nodeId);
      if (!node || !fileMap.has(node.file)) continue;

      const nextNode =
        i < bestFlow.steps.length - 1
          ? nodeMap.get(bestFlow.steps[i + 1]?.nodeId)
          : null;
      const { startLine, endLine } = clampLineRange(node, fileMap);

      validSteps.push({
        nodeId: node.id,
        direction: rawStep.direction === 'response' ? 'response' : 'request',
        title:
          rawStep.direction === 'response'
            ? `${node.label} responds`
            : `${node.type}: ${node.label}`,
        narration: formatFallbackStepNarration(
          node,
          rawStep.direction === 'response' ? 'response' : 'request',
          nextNode
        ),
        file: node.file,
        startLine,
        endLine,
      });
    }

    if (validSteps.length > 0) {
      return {
        title: bestFlow.title,
        summary: `Deterministic trace for "${question}" matched to ${bestFlow.title}.`,
        source: 'fallback',
        steps: validSteps,
      };
    }
  }

  // Fallback when no matched flows exist in graph: ground in top valid graph nodes
  const fallbackNodes = (retrieval?.candidateNodes || graph?.nodes || [])
    .map((c) => nodeMap.get(c.id) || c)
    .filter((n) => n && fileMap.has(n.file))
    .slice(0, 4);

  const steps = fallbackNodes.map((node) => {
    const { startLine, endLine } = clampLineRange(node, fileMap);
    return {
      nodeId: node.id,
      direction: 'request',
      title: `${node.type}: ${node.label}`,
      narration: formatFallbackStepNarration(node, 'request', null),
      file: node.file,
      startLine,
      endLine,
    };
  });

  return {
    title: 'Project Code Walkthrough',
    summary: `Deterministic fallback trace for "${question}".`,
    source: 'fallback',
    steps,
  };
}
