const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'do',
  'does',
  'for',
  'from',
  'how',
  'i',
  'in',
  'into',
  'is',
  'it',
  'of',
  'on',
  'or',
  'show',
  'tell',
  'that',
  'the',
  'this',
  'to',
  'what',
  'when',
  'where',
  'which',
  'who',
  'why',
  'with',
  'work',
  'works',
]);

const SEMANTIC_EDGE_TYPES = new Set([
  'calls_api',
  'renders',
  'handled_by',
  'applies_middleware',
  'uses_model',
  'queries',
  'mounted_at',
]);

export const HARD_CONTEXT_TOKEN_BUDGET = 6000;

/**
 * Approximates token count conservatively (~3.5 chars per token).
 */
export function estimateTokens(value) {
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  return Math.ceil(str.length / 3.5);
}

/**
 * Splits camelCase, paths, and identifiers into normalized lowercase lexical tokens.
 */
export function tokenizeText(text) {
  if (!text) return [];
  const expanded = String(text)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .toLowerCase();

  return expanded
    .split(/\s+/)
    .filter((tok) => tok.length > 1 && !STOP_WORDS.has(tok));
}

function buildNodeSearchText(node) {
  const parts = [
    node.label,
    node.type,
    node.file,
    node.meta?.routePath,
    node.meta?.path,
    node.meta?.componentName,
    node.meta?.modelName,
    node.meta?.collectionName,
    node.meta?.method,
  ];

  if (Array.isArray(node.meta?.fields)) {
    for (const field of node.meta.fields) {
      parts.push(field.name, field.type, field.ref);
    }
  }

  return parts.filter(Boolean).join(' ');
}

/**
 * Computes BM25-style scores over graph nodes.
 */
export function scoreNodesBM25(query, nodes = []) {
  const queryTerms = [...new Set(tokenizeText(query))];
  if (queryTerms.length === 0 || nodes.length === 0) {
    return nodes.map((node, idx) => ({
      node,
      score: node.type === 'file' ? 0.1 : 1 / (idx + 1),
    }));
  }

  const docs = nodes.map((node) => {
    const tokens = tokenizeText(buildNodeSearchText(node));
    const tf = new Map();
    for (const t of tokens) {
      tf.set(t, (tf.get(t) || 0) + 1);
    }
    return { node, tokens, tf, length: tokens.length || 1 };
  });

  const avgdl =
    docs.reduce((sum, d) => sum + d.length, 0) / Math.max(1, docs.length);
  const k1 = 1.5;
  const b = 0.75;

  const dfMap = new Map();
  for (const term of queryTerms) {
    let df = 0;
    for (const doc of docs) {
      if (doc.tf.has(term)) df += 1;
    }
    dfMap.set(term, df);
  }

  const N = docs.length;
  const scored = docs.map((doc) => {
    let score = 0;
    for (const term of queryTerms) {
      const tf = doc.tf.get(term) || 0;
      if (tf === 0) continue;
      const df = dfMap.get(term) || 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const denom = tf + k1 * (1 - b + (b * doc.length) / avgdl);
      score += idf * ((tf * (k1 + 1)) / denom);
    }

    // Small semantic tie-breaker preferring architectural nodes over raw file nodes
    if (score > 0 && doc.node.type !== 'file') {
      score += 0.15;
    }

    return { node: doc.node, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored;
}

function toCompactNode(node) {
  const compact = {
    id: node.id,
    type: node.type,
    label: node.label,
    file: node.file,
    startLine: node.startLine,
    endLine: node.endLine,
  };
  if (node.meta?.routePath || node.meta?.path || node.meta?.method) {
    compact.route = node.meta.routePath || node.meta.path;
    if (node.meta.method) compact.method = node.meta.method;
  }
  if (Array.isArray(node.meta?.fields) && node.meta.fields.length > 0) {
    compact.fields = node.meta.fields.slice(0, 12).map((f) => ({
      name: f.name,
      type: f.type,
      ...(f.ref ? { ref: f.ref } : {}),
    }));
  }
  return compact;
}

/**
 * Retrieves candidate nodes (BM25 + 2-hop graph neighborhood) and candidate flows inside a hard ~6k token budget.
 */
export function retrieveGraphContext(
  question,
  graph,
  { tokenBudget = HARD_CONTEXT_TOKEN_BUDGET } = {}
) {
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const flows = graph?.flows || [];

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const adj = new Map();
  for (const edge of edges) {
    if (!adj.has(edge.from)) adj.set(edge.from, []);
    if (!adj.has(edge.to)) adj.set(edge.to, []);
    adj.get(edge.from).push({ edge, neighborId: edge.to });
    adj.get(edge.to).push({ edge, neighborId: edge.from });
  }

  const scoredNodes = scoreNodesBM25(question, nodes);
  const seedLimit = Math.min(10, scoredNodes.length);
  const seeds = scoredNodes
    .filter((s) => s.score > 0)
    .slice(0, seedLimit)
    .map((s) => s.node);

  if (seeds.length === 0) {
    seeds.push(
      ...nodes.filter((n) => n.type !== 'file').slice(0, seedLimit)
    );
  }

  // 2-hop neighborhood expansion prioritizing semantic architecture edges
  const selectedIds = new Set(seeds.map((s) => s.id));
  let frontier = seeds.map((s) => s.id);

  for (let hop = 0; hop < 2; hop += 1) {
    const nextFrontier = [];
    for (const id of frontier) {
      const neighbors = (adj.get(id) || []).slice().sort((a, b) => {
        const aSem = SEMANTIC_EDGE_TYPES.has(a.edge.type) ? 0 : 1;
        const bSem = SEMANTIC_EDGE_TYPES.has(b.edge.type) ? 0 : 1;
        return aSem - bSem;
      });

      for (const { edge, neighborId } of neighbors) {
        if (selectedIds.size >= 45) break;
        if (hop === 1 && !SEMANTIC_EDGE_TYPES.has(edge.type)) continue;
        if (!selectedIds.has(neighborId) && nodeMap.has(neighborId)) {
          selectedIds.add(neighborId);
          nextFrontier.push(neighborId);
        }
      }
      if (selectedIds.size >= 45) break;
    }
    frontier = nextFrontier;
    if (frontier.length === 0 || selectedIds.size >= 45) break;
  }

  const queryTerms = new Set(tokenizeText(question));
  const scoredFlows = flows.map((flow) => {
    const flowTextParts = [flow.title];
    for (const step of flow.steps || []) {
      const n = nodeMap.get(step.nodeId);
      if (n) flowTextParts.push(n.label, n.file, n.meta?.path);
    }
    const flowTokens = tokenizeText(flowTextParts.join(' '));
    let overlap = 0;
    for (const tok of flowTokens) {
      if (queryTerms.has(tok)) overlap += 1;
    }
    return { flow, score: overlap };
  });
  scoredFlows.sort((a, b) => b.score - a.score);

  const candidateNodesRaw = Array.from(selectedIds)
    .map((id) => nodeMap.get(id))
    .filter(Boolean);
  const candidateFlowRaw = scoredFlows.slice(0, 6).map((s) => s.flow);

  // Also include all nodes belonging to the top 2 flows so flows are self-contained
  for (const topFlow of candidateFlowRaw.slice(0, 2)) {
    for (const step of topFlow.steps || []) {
      if (selectedIds.size >= 55) break;
      if (!selectedIds.has(step.nodeId) && nodeMap.has(step.nodeId)) {
        selectedIds.add(step.nodeId);
        candidateNodesRaw.push(nodeMap.get(step.nodeId));
      }
    }
  }

  let candidateNodes = candidateNodesRaw.map(toCompactNode);
  let candidateFlows = candidateFlowRaw.map((f) => ({
    id: f.id,
    title: f.title,
    entryNodeId: f.entryNodeId,
    steps: f.steps,
  }));

  let candidateEdges = edges
    .filter((e) => selectedIds.has(e.from) && selectedIds.has(e.to))
    .map((e) => ({ from: e.from, to: e.to, type: e.type }));

  // Enforce hard ~6k token context budget cleanly
  while (
    estimateTokens({ candidateNodes, candidateEdges, candidateFlows }) >
      tokenBudget &&
    (candidateNodes.length > 8 ||
      candidateFlows.length > 1 ||
      candidateEdges.length > 10)
  ) {
    if (candidateEdges.length > 40) {
      candidateEdges = candidateEdges.slice(0, Math.floor(candidateEdges.length * 0.75));
    } else if (candidateFlows.length > 2) {
      candidateFlows = candidateFlows.slice(0, candidateFlows.length - 1);
    } else if (candidateNodes.length > 8) {
      candidateNodes = candidateNodes.slice(0, candidateNodes.length - 2);
      const kept = new Set(candidateNodes.map((n) => n.id));
      candidateEdges = candidateEdges.filter(
        (e) => kept.has(e.from) && kept.has(e.to)
      );
    } else {
      break;
    }
  }

  const contextPayload = {
    stats: graph?.stats || {},
    candidateNodes,
    candidateEdges,
    candidateFlows,
  };

  return {
    candidateNodes,
    candidateEdges,
    candidateFlows,
    contextPayload,
    estimatedTokens: estimateTokens(contextPayload),
  };
}
