import { TYPE_TO_LANE } from '../architecture/graphLayout.js';

const LAYER_LABELS = {
  ui: 'Pages / Components',
  api: 'API Calls',
  routes: 'Routes & Middleware',
  controllers: 'Controllers',
  models: 'Models',
  collections: 'Collections',
  files: 'Files',
};

const REVERSE_EDGE_TYPES = new Set([
  'imports',
  'uses_model',
  'handled_by',
  'applies_middleware',
  'calls_api',
  'renders',
  'queries',
  'mounted_at',
]);

/**
 * Computes reverse-dependency blast radius BFS from any selected node or file.
 * Distance 0 = origin; distance >= 1 = impacted upstream callers/routes/components.
 */
export function computeBlastRadius(originNodeId, graph) {
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];

  if (!originNodeId || nodes.length === 0) {
    return {
      originNode: null,
      distances: new Map(),
      affectedEdgeIds: new Set(),
      groupedByLayer: [],
      totalAffected: 0,
    };
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const originNode = nodeMap.get(originNodeId);
  if (!originNode) {
    return {
      originNode: null,
      distances: new Map(),
      affectedEdgeIds: new Set(),
      groupedByLayer: [],
      totalAffected: 0,
    };
  }

  // Build reverse dependency map: target -> [{ upstreamId, edgeId, type }]
  const reverseAdj = new Map();
  for (const edge of edges) {
    if (!REVERSE_EDGE_TYPES.has(edge.type)) continue;
    if (!reverseAdj.has(edge.to)) reverseAdj.set(edge.to, []);
    reverseAdj.get(edge.to).push({
      upstreamId: edge.from,
      edgeId: edge.id,
      type: edge.type,
    });
  }

  const distances = new Map();
  const affectedEdgeIds = new Set();
  const queue = [];

  distances.set(originNodeId, 0);
  queue.push(originNodeId);

  // When starting from a file node, bridge same-file semantic declarations (e.g. User model in User.js)
  if (originNode.type === 'file') {
    for (const node of nodes) {
      if (node.file === originNode.file && node.id !== originNode.id) {
        distances.set(node.id, 0);
        queue.push(node.id);
      }
    }
  }

  while (queue.length > 0) {
    const currentId = queue.shift();
    const currentDist = distances.get(currentId) ?? 0;

    for (const { upstreamId, edgeId } of reverseAdj.get(currentId) || []) {
      if (!nodeMap.has(upstreamId)) continue;
      affectedEdgeIds.add(edgeId);

      if (!distances.has(upstreamId)) {
        distances.set(upstreamId, currentDist + 1);
        queue.push(upstreamId);
      }
    }
  }

  // Group affected nodes (distance > 0) by layer for "What could break"
  const layerBuckets = new Map();
  let totalAffected = 0;

  for (const [nodeId, distance] of distances.entries()) {
    if (distance === 0) continue;
    const node = nodeMap.get(nodeId);
    if (!node) continue;
    totalAffected += 1;

    const laneId = TYPE_TO_LANE[node.type] || 'files';
    if (!layerBuckets.has(laneId)) {
      layerBuckets.set(laneId, []);
    }
    layerBuckets.get(laneId).push({ node, distance });
  }

  const layerOrder = [
    'controllers',
    'routes',
    'api',
    'ui',
    'models',
    'collections',
    'files',
  ];

  const groupedByLayer = layerOrder
    .filter((laneId) => layerBuckets.has(laneId))
    .map((laneId) => {
      const items = layerBuckets.get(laneId);
      items.sort((a, b) => a.distance - b.distance || a.node.label.localeCompare(b.node.label));
      return {
        laneId,
        title: LAYER_LABELS[laneId] || laneId,
        count: items.length,
        items,
      };
    });

  return {
    originNode,
    distances,
    affectedEdgeIds,
    groupedByLayer,
    totalAffected,
  };
}
