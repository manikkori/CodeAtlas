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

function pushTourStep(steps, seenIds, node, fileMap, actLabel, titlePrefix, customNarration) {
  if (!node || seenIds.has(node.id) || !fileMap.has(node.file)) return false;
  seenIds.add(node.id);
  const { startLine, endLine } = clampLineRange(node, fileMap);
  const loc = `${node.file}:${startLine}`;
  steps.push({
    nodeId: node.id,
    direction: node.type === 'collection' || node.type === 'model' ? 'response' : 'request',
    title: `${titlePrefix}: ${node.label}`,
    narration: customNarration || `[${actLabel}] ${formatFallbackStepNarration(node, 'request', null)} (${loc})`,
    file: node.file,
    startLine,
    endLine,
  });
  return true;
}

/**
 * Builds a deterministic 6-8 step Guided Tour ("project trailer") covering overview -> auth -> feature -> data model.
 */
export function buildFallbackTourStoryboard({
  projectName = 'Project',
  graph,
  fileMap,
}) {
  const nodes = graph?.nodes || [];
  const flows = graph?.flows || [];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const validNodes = nodes.filter((n) => n && fileMap.has(n.file));

  const steps = [];
  const seenIds = new Set();

  // Act 1: Overview / Entry (root component/page or server entry file)
  const overviewNode =
    validNodes.find((n) => n.type === 'component' && /^(App|Main|Root)$/i.test(n.label)) ||
    validNodes.find((n) => n.type === 'page') ||
    validNodes.find((n) => n.type === 'file' && /(server|app|index|main)\.(js|jsx|ts|tsx)$/i.test(n.file)) ||
    validNodes[0];

  pushTourStep(
    steps,
    seenIds,
    overviewNode,
    fileMap,
    'Overview',
    'Overview',
    `Welcome to ${projectName}. Exploration begins at ${overviewNode?.label || 'entry'} (${overviewNode?.file || ''}:${overviewNode?.startLine || 1}).`
  );

  // Act 2: Auth / Security
  const authFlow = flows.find((f) => /auth|login|register|signup/i.test(f.title));
  if (authFlow) {
    const authNodes = (authFlow.steps || [])
      .filter((s) => s.direction === 'request')
      .map((s) => nodeMap.get(s.nodeId))
      .filter((n) => n && fileMap.has(n.file));
    const authRoute = authNodes.find((n) => n.type === 'route');
    const authHandler = authNodes.find((n) => n.type === 'controller' || n.type === 'middleware');
    pushTourStep(steps, seenIds, authRoute, fileMap, 'Auth', 'Auth Route');
    pushTourStep(steps, seenIds, authHandler, fileMap, 'Auth', 'Auth Handler');
  } else {
    const authMw = validNodes.find(
      (n) => n.type === 'middleware' && /auth|protect|verify|session|jwt/i.test(n.label)
    );
    const authRoute = validNodes.find(
      (n) => n.type === 'route' && /auth|login|register/i.test(n.label)
    );
    pushTourStep(steps, seenIds, authRoute, fileMap, 'Auth', 'Auth Route');
    pushTourStep(steps, seenIds, authMw, fileMap, 'Auth', 'Auth Guard');
  }

  // Also highlight auth middleware if distinct from auth route handler
  const guardMw = validNodes.find(
    (n) =>
      n.type === 'middleware' &&
      !seenIds.has(n.id) &&
      /auth|protect|verify|requireauth/i.test(n.label)
  );
  pushTourStep(steps, seenIds, guardMw, fileMap, 'Security', 'Auth Middleware');

  // Act 3: Main Feature Flow (prefer non-auth CRUD flow)
  const featureFlow =
    flows.find((f) => !/auth|login|register|signup/i.test(f.title)) || flows[0];
  if (featureFlow) {
    const featNodes = (featureFlow.steps || [])
      .filter((s) => s.direction === 'request')
      .map((s) => nodeMap.get(s.nodeId))
      .filter((n) => n && fileMap.has(n.file));
    const featUi = featNodes.find((n) => n.type === 'page' || n.type === 'component');
    const featRoute = featNodes.find((n) => n.type === 'route');
    const featController = featNodes.find((n) => n.type === 'controller');
    pushTourStep(steps, seenIds, featUi, fileMap, 'Main Feature', 'Feature UI');
    pushTourStep(steps, seenIds, featRoute, fileMap, 'Main Feature', 'Feature API');
    pushTourStep(steps, seenIds, featController, fileMap, 'Main Feature', 'Feature Controller');
  }

  // Act 4: Data Model & Collection
  const modelNodes = validNodes.filter((n) => n.type === 'model');
  for (const m of modelNodes.slice(0, 2)) {
    if (steps.length >= 8) break;
    pushTourStep(
      steps,
      seenIds,
      m,
      fileMap,
      'Data Model',
      'Schema Model',
      `Data Model: Mongoose schema ${m.label} (${(m.meta?.fields || []).length} fields) defined at ${m.file}:${m.startLine}.`
    );
  }
  const collNode = validNodes.find((n) => n.type === 'collection' && !seenIds.has(n.id));
  if (steps.length < 8) {
    pushTourStep(steps, seenIds, collNode, fileMap, 'Persistence', 'Collection');
  }

  // Fill up to 6-8 steps if still under 6 using remaining semantic nodes
  const preferredOrder = ['page', 'component', 'api_call', 'route', 'controller', 'model', 'file'];
  for (const typeName of preferredOrder) {
    if (steps.length >= 7) break;
    for (const candidate of validNodes) {
      if (candidate.type !== typeName) continue;
      if (steps.length >= 7) break;
      pushTourStep(steps, seenIds, candidate, fileMap, 'Architecture', candidate.type);
    }
  }

  const finalSteps = steps.slice(0, 8);
  return {
    title: `${projectName} Guided Tour`,
    summary: `A ${finalSteps.length}-step architectural walkthrough covering entry points, authentication, core workflows, and data models.`,
    source: 'fallback',
    steps: finalSteps,
  };
}
