const COMPLEXITY_TIERS = {
  low: {
    key: 'low',
    label: 'Low',
    color: '#10B981',
    bg: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.5)',
    text: '#34D399',
  },
  moderate: {
    key: 'moderate',
    label: 'Moderate',
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.55)',
    text: '#FBBF24',
  },
  high: {
    key: 'high',
    label: 'High',
    color: '#F97316',
    bg: 'rgba(249, 115, 22, 0.16)',
    border: 'rgba(249, 115, 22, 0.6)',
    text: '#FB923C',
  },
  critical: {
    key: 'critical',
    label: 'Very high',
    color: '#EF4444',
    bg: 'rgba(239, 68, 68, 0.18)',
    border: 'rgba(239, 68, 68, 0.65)',
    text: '#F87171',
  },
};

export function getComplexityTier(complexity) {
  const value = Number(complexity) || 1;
  if (value <= 5) return COMPLEXITY_TIERS.low;
  if (value <= 14) return COMPLEXITY_TIERS.moderate;
  if (value <= 24) return COMPLEXITY_TIERS.high;
  return COMPLEXITY_TIERS.critical;
}

export function computeNodeDimensions(loc, maxLoc) {
  const safeMax = Math.max(Number(maxLoc) || 0, 1);
  const safeLoc = Math.max(Number(loc) || 0, 0);
  const ratio = Math.min(1, Math.sqrt(safeLoc / safeMax));
  return {
    width: Math.round(144 + ratio * 100),
    height: Math.round(58 + ratio * 40),
  };
}

function getEdgeEndpoints(edge) {
  return {
    source: edge.from ?? edge.source,
    target: edge.to ?? edge.target,
  };
}

function getEdgeKey(edge) {
  const { source, target } = getEdgeEndpoints(edge);
  return edge.id || `${source}->${target}:${edge.type || 'imports'}`;
}

function isEntryPointFile(filePath, nodeTypesInFile) {
  const normalized = String(filePath || '').replace(/\\/g, '/');
  const base = normalized.split('/').pop() || '';

  if (
    /^(index|main|app|server)\.(js|jsx|mjs|cjs|ts|tsx)$/i.test(base) ||
    /\.(config|test|spec)\.(js|jsx|mjs|cjs|ts|tsx)$/i.test(base) ||
    /^(vite|jest|vitest|webpack|tailwind|postcss|eslint|babel)\.config\./i.test(base) ||
    /\.(json|css|scss|less|md|html)$/i.test(base)
  ) {
    return true;
  }

  if (nodeTypesInFile && (nodeTypesInFile.has('page') || nodeTypesInFile.has('route'))) {
    return true;
  }

  return false;
}

/**
 * Finds a short closed walk inside a strongly connected component for display.
 */
function buildSampleLoopPath(sccNodeIds, adj, fileById) {
  if (sccNodeIds.length === 1) {
    const onlyId = sccNodeIds[0];
    const name = fileById.get(onlyId)?.file || onlyId;
    return [name, name];
  }

  const sccSet = new Set(sccNodeIds);
  const startId = sccNodeIds[0];

  // BFS from startId's neighbors back to startId within sccSet
  const queue = [];
  const parent = new Map();
  for (const nextId of adj.get(startId) || []) {
    if (!sccSet.has(nextId)) continue;
    parent.set(nextId, startId);
    queue.push(nextId);
  }

  let foundReturn = false;
  while (queue.length > 0) {
    const curr = queue.shift();
    if (curr === startId) {
      foundReturn = true;
      break;
    }
    for (const nextId of adj.get(curr) || []) {
      if (!sccSet.has(nextId)) continue;
      if (nextId === startId) {
        parent.set('__END__', curr);
        foundReturn = true;
        break;
      }
      if (!parent.has(nextId)) {
        parent.set(nextId, curr);
        queue.push(nextId);
      }
    }
    if (foundReturn) break;
  }

  if (foundReturn) {
    const chainIds = [startId];
    let cur = parent.get('__END__') || startId;
    const rev = [];
    let guard = 0;
    while (cur && cur !== startId && guard < sccNodeIds.length + 2) {
      rev.push(cur);
      cur = parent.get(cur);
      guard += 1;
    }
    rev.reverse();
    chainIds.push(...rev, startId);
    return chainIds.map((id) => fileById.get(id)?.file || id);
  }

  return sccNodeIds.map((id) => fileById.get(id)?.file || id);
}

/**
 * Runs Tarjan's strongly connected components algorithm on directed file imports.
 */
export function findCircularImports(fileNodes, importEdges) {
  const fileById = new Map(fileNodes.map((n) => [n.id, n]));
  const adj = new Map();
  for (const n of fileNodes) {
    adj.set(n.id, new Set());
  }

  for (const edge of importEdges) {
    const { source, target } = getEdgeEndpoints(edge);
    if (adj.has(source) && adj.has(target)) {
      adj.get(source).add(target);
    }
  }

  let index = 0;
  const indices = new Map();
  const lowlink = new Map();
  const onStack = new Set();
  const stack = [];
  const rawSccs = [];

  function strongConnect(v) {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) || []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v), lowlink.get(w)));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v), indices.get(w)));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const component = [];
      let w = null;
      do {
        w = stack.pop();
        onStack.delete(w);
        component.push(w);
      } while (w !== v);

      const isSelfLoop = component.length === 1 && adj.get(component[0])?.has(component[0]);
      if (component.length > 1 || isSelfLoop) {
        component.sort((a, b) =>
          (fileById.get(a)?.file || a).localeCompare(fileById.get(b)?.file || b)
        );
        rawSccs.push(component);
      }
    }
  }

  const orderedFileIds = [...fileById.keys()].sort((a, b) =>
    (fileById.get(a)?.file || a).localeCompare(fileById.get(b)?.file || b)
  );
  for (const id of orderedFileIds) {
    if (!indices.has(id)) {
      strongConnect(id);
    }
  }

  const nodeToScc = new Map();
  const cycleNodeIds = new Set();
  const cycleEdgeIds = new Set();

  rawSccs.forEach((component, sccIdx) => {
    for (const id of component) {
      nodeToScc.set(id, sccIdx);
      cycleNodeIds.add(id);
    }
  });

  const sccEdgeBuckets = rawSccs.map(() => []);
  for (const edge of importEdges) {
    const { source, target } = getEdgeEndpoints(edge);
    const sIdx = nodeToScc.get(source);
    const tIdx = nodeToScc.get(target);
    if (sIdx !== undefined && sIdx === tIdx) {
      const key = getEdgeKey(edge);
      cycleEdgeIds.add(key);
      sccEdgeBuckets[sIdx].push(key);
    }
  }

  const cycles = rawSccs.map((component, idx) => ({
    id: `cycle-${idx + 1}`,
    nodeIds: component,
    edgeIds: sccEdgeBuckets[idx],
    files: component.map((id) => fileById.get(id)?.file || id),
    loopPath: buildSampleLoopPath(component, adj, fileById),
  }));

  return { cycles, cycleNodeIds, cycleEdgeIds };
}

/**
 * Computes file-level health metrics from a semantic project graph.
 */
export function analyzeCodebaseHealth(graph) {
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const edges = Array.isArray(graph?.edges) ? graph.edges : [];

  const fileNodes = nodes.filter((n) => n.type === 'file');
  const fileById = new Map(fileNodes.map((n) => [n.id, n]));

  // Track semantic node types present inside each file path (for entry-point detection + complexity fallback)
  const typesByFilePath = new Map();
  const symbolCountByFilePath = new Map();
  for (const node of nodes) {
    if (!node.file || node.type === 'file') continue;
    if (!typesByFilePath.has(node.file)) {
      typesByFilePath.set(node.file, new Set());
    }
    typesByFilePath.get(node.file).add(node.type);
    symbolCountByFilePath.set(node.file, (symbolCountByFilePath.get(node.file) || 0) + 1);
  }

  // Deduplicate file->file import edges (supports graph.edges with from/to or source/target)
  const importEdges = [];
  const seenImportPairs = new Set();
  for (const edge of edges) {
    if (edge.type !== 'imports') continue;
    const { source, target } = getEdgeEndpoints(edge);
    if (!fileById.has(source) || !fileById.has(target)) continue;
    const pairKey = `${source}->${target}`;
    if (seenImportPairs.has(pairKey)) continue;
    seenImportPairs.add(pairKey);
    importEdges.push({
      ...edge,
      source,
      target,
    });
  }

  const inDegree = new Map();
  const outDegree = new Map();
  for (const edge of importEdges) {
    outDegree.set(edge.source, (outDegree.get(edge.source) || 0) + 1);
    inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1);
  }

  const { cycles, cycleNodeIds, cycleEdgeIds } = findCircularImports(fileNodes, importEdges);

  let maxLoc = 0;
  let totalLoc = 0;
  let totalComplexity = 0;
  let hasEstimatedComplexity = false;

  const rawEntries = fileNodes.map((node) => {
    const loc = Number(node.meta?.lineCount) || Math.max(1, (node.endLine || 1) - (node.startLine || 1) + 1);
    const hasAstComplexity = typeof node.meta?.complexity === 'number' && Number.isFinite(node.meta.complexity);
    const symbolCount = symbolCountByFilePath.get(node.file) || 0;
    const complexity = hasAstComplexity
      ? node.meta.complexity
      : Math.max(1, Math.round(loc / 25) + Math.max(0, symbolCount - 1));

    if (!hasAstComplexity) {
      hasEstimatedComplexity = true;
    }

    if (loc > maxLoc) maxLoc = loc;
    totalLoc += loc;
    totalComplexity += complexity;

    const inDeg = inDegree.get(node.id) || 0;
    const outDeg = outDegree.get(node.id) || 0;
    const typesInFile = typesByFilePath.get(node.file);
    const entryPoint = isEntryPointFile(node.file, typesInFile);
    const unused = inDeg === 0 && !entryPoint;

    return {
      id: node.id,
      label: node.label || node.file.split('/').pop() || node.id,
      file: node.file,
      startLine: node.startLine || 1,
      endLine: node.endLine || loc,
      language: node.meta?.language || 'javascript',
      loc,
      complexity,
      isComplexityEstimated: !hasAstComplexity,
      tier: getComplexityTier(complexity),
      inDegree: inDeg,
      outDegree: outDeg,
      inCycle: cycleNodeIds.has(node.id),
      isEntryPoint: entryPoint,
      isUnused: unused,
    };
  });

  const files = rawEntries
    .map((entry) => ({
      ...entry,
      ...computeNodeDimensions(entry.loc, maxLoc),
    }))
    .sort((a, b) => a.file.localeCompare(b.file));

  const unusedFiles = files
    .filter((f) => f.isUnused)
    .sort((a, b) => a.file.localeCompare(b.file));

  const largestFiles = [...files].sort((a, b) => b.loc - a.loc || b.complexity - a.complexity);
  const mostComplexFiles = [...files].sort(
    (a, b) => b.complexity - a.complexity || b.loc - a.loc
  );

  const enrichedImportEdges = importEdges.map((edge) => {
    const id = getEdgeKey(edge);
    return {
      ...edge,
      id,
      isCyclic: cycleEdgeIds.has(id),
    };
  });

  return {
    files,
    importEdges: enrichedImportEdges,
    cycles,
    cycleNodeIds,
    cycleEdgeIds,
    unusedFiles,
    largestFiles,
    mostComplexFiles,
    hasEstimatedComplexity,
    summary: {
      totalFiles: files.length,
      totalImports: enrichedImportEdges.length,
      totalLoc,
      avgComplexity: files.length > 0 ? Number((totalComplexity / files.length).toFixed(1)) : 0,
      cycleCount: cycles.length,
      unusedCount: unusedFiles.length,
      maxLoc,
    },
  };
}
