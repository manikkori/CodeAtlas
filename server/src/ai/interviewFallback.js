function buildCodeRef(node, fileMap) {
  if (!node || !fileMap.has(node.file)) return null;
  const fileDoc = fileMap.get(node.file);
  const maxLine = Math.max(1, Number(fileDoc?.lineCount) || 1);
  const startLine = Math.max(1, Math.min(Number(node.startLine) || 1, maxLine));
  const endLine = Math.max(
    startLine,
    Math.min(Number(node.endLine) || startLine, maxLine)
  );
  return {
    nodeId: node.id,
    file: node.file,
    startLine,
    endLine,
  };
}

/**
 * Generates a verified deterministic 60-second elevator pitch and interview question set from the graph.
 */
export function buildFallbackInterview({
  projectName = 'This project',
  graph,
  fileMap,
}) {
  const nodes = (graph?.nodes || []).filter((n) => n && fileMap.has(n.file));
  const stats = graph?.stats || {};
  const flows = graph?.flows || [];

  const pages = nodes.filter((n) => n.type === 'page' || n.type === 'component');
  const routes = nodes.filter((n) => n.type === 'route');
  const middlewares = nodes.filter((n) => n.type === 'middleware');
  const controllers = nodes.filter((n) => n.type === 'controller');
  const models = nodes.filter((n) => n.type === 'model');
  const apiCalls = nodes.filter((n) => n.type === 'api_call');

  const authMw =
    middlewares.find((m) => /auth|protect|verify|jwt|session/i.test(m.label)) ||
    middlewares[0];
  const authRoute =
    routes.find((r) => /auth|login|register|signup/i.test(r.label)) || routes[0];
  const crudRoute =
    routes.find((r) => !/auth|login|register|signup/i.test(r.label)) || routes[1] || routes[0];
  const primaryModel = models[0];
  const secondaryModel = models[1] || models[0];
  const primaryPage = pages[0];
  const primaryCtrl = controllers[0];
  const primaryCall = apiCalls[0];

  const modelNames = models.map((m) => m.label).join(', ') || 'application state';
  const flowNames = flows
    .slice(0, 3)
    .map((f) => f.title)
    .join(', ');

  const pitch60s = `${projectName} is a ${
    pages.length > 0 && routes.length > 0 ? 'full-stack MERN' : 'JavaScript'
  } application comprising ${stats.totalFiles ?? fileMap.size} files, ${
    pages.length
  } UI components/pages, ${routes.length} Express endpoints, and ${
    models.length
  } Mongoose models (${modelNames}). Frontend views${
    primaryPage ? ` such as ${primaryPage.label}` : ''
  } dispatch HTTP requests${
    flowNames ? ` (including ${flowNames})` : ''
  } into Express route handlers${
    authMw ? ` protected by ${authMw.label} authentication middleware` : ''
  }, which delegate business logic to dedicated controllers and persist structured documents in MongoDB.`;

  const questions = [];
  const pushQuestion = (item, refNodes) => {
    const codeRefs = refNodes
      .map((n) => buildCodeRef(n, fileMap))
      .filter(Boolean);
    if (codeRefs.length === 0) return;
    questions.push({
      id: `q-${questions.length + 1}`,
      ...item,
      codeRefs,
    });
  };

  if (authMw || authRoute) {
    pushQuestion(
      {
        category: 'auth',
        difficulty: 'medium',
        question: authMw
          ? `How does "${authMw.label}" guard protected routes, and what happens when a token is missing or invalid?`
          : `How are authentication requests handled in "${authRoute.label}"?`,
        answerHint: authMw
          ? `Middleware ${authMw.label} (${authMw.file}) inspects credentials before allowing execution to reach downstream controllers, rejecting unauthorized callers with a 401/403 status.`
          : `Route ${authRoute.label} validates incoming credentials and delegates token/session creation to its controller.`,
      },
      [authMw, authRoute].filter(Boolean)
    );
  }

  if (crudRoute) {
    pushQuestion(
      {
        category: 'security',
        difficulty: 'medium',
        question: `What authorization and input-validation checks protect "${crudRoute.label}" against unauthorized writes or malformed payloads?`,
        answerHint: `Review route middleware attached to ${crudRoute.label} and verify controller ownership checks and payload validation before mutating database records.`,
      },
      [crudRoute, authMw].filter(Boolean)
    );
  }

  if (primaryModel) {
    const fieldCount = (primaryModel.meta?.fields || []).length;
    const refText = (primaryModel.meta?.refs || [])
      .map((r) => `${r.field} -> ${r.targetModel}`)
      .join(', ');
    pushQuestion(
      {
        category: 'data_modeling',
        difficulty: 'medium',
        question: `Why is the "${primaryModel.label}" Mongoose schema structured with ${fieldCount} fields${
          refText ? ` and ref relation (${refText})` : ''
        }, and what trade-offs exist versus embedding?`,
        answerHint: refText
          ? `Referencing (${refText}) keeps documents bounded and enables independent querying/indexing while requiring populate or extra lookups on reads.`
          : `Inspect required/unique field constraints on ${primaryModel.label} and consider query access patterns and document growth limits.`,
      },
      [primaryModel, secondaryModel].filter((n, idx, arr) => n && arr.indexOf(n) === idx)
    );
  }

  if (primaryCtrl) {
    pushQuestion(
      {
        category: 'error_handling',
        difficulty: 'easy',
        question: `How does controller "${primaryCtrl.label}" propagate async database or validation errors without crashing the Express process?`,
        answerHint: `Check try/catch blocks or async wrapper usage in ${primaryCtrl.file} to ensure rejected promises forward structured JSON errors to central error middleware.`,
      },
      [primaryCtrl]
    );
  }

  if (primaryCall && crudRoute) {
    pushQuestion(
      {
        category: 'error_handling',
        difficulty: 'medium',
        question: `How does the frontend call "${primaryCall.label}" stay synchronized with backend route "${crudRoute.label}" when network or 4xx/5xx failures occur?`,
        answerHint: `Inspect how ${primaryCall.file} catches failed responses, resets loading flags, and surfaces server error messages in UI state.`,
      },
      [primaryCall, crudRoute]
    );
  }

  if (routes.length > 0 || primaryModel) {
    pushQuestion(
      {
        category: 'scalability',
        difficulty: 'hard',
        question: `As data volume grows in ${
          primaryModel ? `the ${primaryModel.label} collection` : 'the API layer'
        }, which queries, indexes, or pagination strategies would you add first?`,
        answerHint: `Look for unbounded `.concat(
          `find() queries in controllers/models, add compound MongoDB indexes matching filter + sort keys, and enforce cursor or limit/skip pagination.`
        ),
      },
      [primaryModel, primaryCtrl, crudRoute].filter(Boolean).slice(0, 2)
    );
  }

  // Ensure at least 1 verified question even on tiny/non-MERN repos
  if (questions.length === 0 && nodes.length > 0) {
    const first = nodes[0];
    pushQuestion(
      {
        category: 'error_handling',
        difficulty: 'easy',
        question: `Walk through the responsibilities and failure modes of "${first.label}" in ${first.file}.`,
        answerHint: `Explain inputs, side effects, dependency boundaries, and how errors are surfaced around lines ${first.startLine}-${first.endLine}.`,
      },
      [first]
    );
  }

  return {
    pitch60s,
    questions,
    source: 'fallback',
  };
}
