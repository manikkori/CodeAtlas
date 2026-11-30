import dagre from '@dagrejs/dagre';

export const NODE_WIDTH = 236;
export const NODE_HEIGHT = 76;
export const LANE_WIDTH = 300;
export const LANE_PADDING_X = 32;
export const ROW_GAP = 24;
export const HEADER_HEIGHT = 44;
export const HEADER_GAP_Y = 26;
export const MAX_RENDERED_NODES = 400;

export const LANE_DEFINITIONS = [
  { id: 'files', title: 'Files', types: ['file'] },
  { id: 'ui', title: 'Pages / Components', types: ['page', 'component'] },
  { id: 'api', title: 'API Calls', types: ['api_call'] },
  { id: 'routes', title: 'Routes', types: ['route', 'middleware'] },
  { id: 'controllers', title: 'Controllers', types: ['controller'] },
  { id: 'models', title: 'Models', types: ['model'] },
  { id: 'collections', title: 'Collections', types: ['collection'] },
];

export const TYPE_TO_LANE = {
  file: 'files',
  page: 'ui',
  component: 'ui',
  api_call: 'api',
  route: 'routes',
  middleware: 'routes',
  controller: 'controllers',
  model: 'models',
  collection: 'collections',
};

export const NODE_TYPE_STYLES = {
  page: {
    label: 'Page',
    color: '#818CF8',
    bg: 'rgba(99, 102, 241, 0.14)',
    border: 'rgba(129, 140, 248, 0.42)',
    text: '#C7D2FE',
  },
  component: {
    label: 'Component',
    color: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.13)',
    border: 'rgba(56, 189, 248, 0.38)',
    text: '#BAE6FD',
  },
  api_call: {
    label: 'API Call',
    color: '#67E8F9',
    bg: 'rgba(103, 232, 249, 0.12)',
    border: 'rgba(103, 232, 249, 0.42)',
    text: '#A5F3FC',
  },
  route: {
    label: 'Route',
    color: '#34D399',
    bg: 'rgba(52, 211, 153, 0.12)',
    border: 'rgba(52, 211, 153, 0.4)',
    text: '#A7F3D0',
  },
  middleware: {
    label: 'Middleware',
    color: '#FBBF24',
    bg: 'rgba(251, 191, 36, 0.12)',
    border: 'rgba(251, 191, 36, 0.4)',
    text: '#FDE68A',
  },
  controller: {
    label: 'Controller',
    color: '#2DD4BF',
    bg: 'rgba(45, 212, 191, 0.12)',
    border: 'rgba(45, 212, 191, 0.4)',
    text: '#99F6E4',
  },
  model: {
    label: 'Model',
    color: '#FB7185',
    bg: 'rgba(251, 113, 133, 0.12)',
    border: 'rgba(251, 113, 133, 0.4)',
    text: '#FECDD3',
  },
  collection: {
    label: 'Collection',
    color: '#E879F9',
    bg: 'rgba(232, 121, 249, 0.12)',
    border: 'rgba(232, 121, 249, 0.4)',
    text: '#F5D0FE',
  },
  file: {
    label: 'File',
    color: '#94A3B8',
    bg: 'rgba(148, 163, 184, 0.10)',
    border: 'rgba(148, 163, 184, 0.30)',
    text: '#CBD5E1',
  },
};

export const EDGE_TYPE_STYLES = {
  calls_api: { stroke: '#67E8F9', strokeWidth: 2, label: 'calls api' },
  handled_by: { stroke: '#2DD4BF', strokeWidth: 1.8, label: 'handled by' },
  applies_middleware: {
    stroke: '#FBBF24',
    strokeWidth: 1.6,
    strokeDasharray: '5 4',
    label: 'middleware',
  },
  uses_model: { stroke: '#FB7185', strokeWidth: 1.8, label: 'uses model' },
  queries: { stroke: '#E879F9', strokeWidth: 1.8, label: 'queries' },
  renders: { stroke: '#60A5FA', strokeWidth: 1.6, label: 'renders' },
  mounted_at: {
    stroke: '#34D399',
    strokeWidth: 1.4,
    strokeDasharray: '3 4',
    label: 'mounted at',
  },
  imports: { stroke: '#64748B', strokeWidth: 1.2, label: 'imports' },
};

function getClusterFolder(filePath) {
  const parts = String(filePath || 'root').split('/').filter(Boolean);
  if (parts.length <= 1) return 'root';
  if (parts.length === 2) return parts[0];
  return `${parts[0]}/${parts[1]}`;
}

/**
 * Applies node type filters, "show files" visibility, and ~400-node cluster collapsing.
 */
export function buildClusteredSubgraph(
  rawNodes = [],
  rawEdges = [],
  {
    showFiles = false,
    activeTypes = null,
    expandedClusters = new Set(),
    pinnedNodeIds = new Set(),
  } = {}
) {
  const visibleRawNodes = rawNodes.filter((n) => {
    if (!showFiles && n.type === 'file') return false;
    if (activeTypes && activeTypes.size > 0 && !activeTypes.has(n.type)) {
      return false;
    }
    return true;
  });

  if (visibleRawNodes.length <= MAX_RENDERED_NODES) {
    const idSet = new Set(visibleRawNodes.map((n) => n.id));
    const visibleEdges = rawEdges.filter(
      (e) => idSet.has(e.from) && idSet.has(e.to)
    );
    return {
      nodes: visibleRawNodes.map((n) => ({ ...n, kind: 'graphNode' })),
      edges: visibleEdges,
      clusteredCount: 0,
      totalBeforeCap: visibleRawNodes.length,
    };
  }

  // Group nodes by (laneId, folderPrefix) so dense folders collapse cleanly
  const groups = new Map();
  for (const node of visibleRawNodes) {
    const laneId = TYPE_TO_LANE[node.type] || 'files';
    const folder = getClusterFolder(node.file);
    const key = `${laneId}::${folder}`;
    if (!groups.has(key)) {
      groups.set(key, { key, laneId, folder, items: [] });
    }
    groups.get(key).items.push(node);
  }

  // Expand smallest or explicitly expanded groups while staying under MAX_RENDERED_NODES
  const sortedGroups = Array.from(groups.values()).sort(
    (a, b) => a.items.length - b.items.length
  );

  const selectedNodes = [];
  const collapsedGroups = new Map();
  const nodeToClusterId = new Map();

  let remainingBudget = MAX_RENDERED_NODES - sortedGroups.length;
  for (const group of sortedGroups) {
    const isExpanded = expandedClusters.has(group.key);
    const hasPinned = group.items.some((item) => pinnedNodeIds.has(item.id));
    const fitsBudget =
      group.items.length <= 6 || (isExpanded && group.items.length <= remainingBudget + 1);

    if (
      isExpanded ||
      hasPinned ||
      (fitsBudget && selectedNodes.length + group.items.length <= MAX_RENDERED_NODES)
    ) {
      for (const item of group.items) {
        selectedNodes.push({ ...item, kind: 'graphNode' });
      }
      if (!isExpanded) {
        remainingBudget -= group.items.length - 1;
      }
    } else {
      const clusterId = `cluster:${group.key}`;
      const primaryType = group.items[0]?.type || 'file';
      const clusterNode = {
        id: clusterId,
        kind: 'clusterNode',
        type: primaryType,
        clusterKey: group.key,
        laneId: group.laneId,
        label: `${group.folder} (${group.items.length})`,
        file: group.folder,
        count: group.items.length,
        items: group.items,
      };
      collapsedGroups.set(clusterId, clusterNode);
      selectedNodes.push(clusterNode);
      for (const item of group.items) {
        nodeToClusterId.set(item.id, clusterId);
      }
    }
  }

  const visibleIdSet = new Set(selectedNodes.map((n) => n.id));
  const remappedEdgesMap = new Map();

  for (const edge of rawEdges) {
    const fromId = visibleIdSet.has(edge.from)
      ? edge.from
      : nodeToClusterId.get(edge.from);
    const toId = visibleIdSet.has(edge.to)
      ? edge.to
      : nodeToClusterId.get(edge.to);

    if (!fromId || !toId || fromId === toId) continue;
    const dedupKey = `${edge.type}:${fromId}->${toId}`;
    if (!remappedEdgesMap.has(dedupKey)) {
      remappedEdgesMap.set(dedupKey, {
        ...edge,
        id: remappedEdgesMap.has(edge.id) ? dedupKey : edge.id,
        from: fromId,
        to: toId,
      });
    }
  }

  return {
    nodes: selectedNodes,
    edges: Array.from(remappedEdgesMap.values()),
    clusteredCount: collapsedGroups.size,
    totalBeforeCap: visibleRawNodes.length,
  };
}

/**
 * Computes static left-to-right lane positions using Dagre for crossing minimization.
 */
export function computeLaneLayout(subgraphNodes = [], subgraphEdges = []) {
  if (subgraphNodes.length === 0) {
    return { baseNodes: [], baseEdges: [] };
  }

  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'LR', nodesep: 24, ranksep: 80 });
  g.setDefaultEdgeLabel(() => ({}));

  for (const node of subgraphNodes) {
    g.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }
  for (const edge of subgraphEdges) {
    if (g.hasNode(edge.from) && g.hasNode(edge.to)) {
      g.setEdge(edge.from, edge.to);
    }
  }

  dagre.layout(g);

  const activeLanes = LANE_DEFINITIONS.filter((lane) =>
    subgraphNodes.some(
      (n) => (n.laneId || TYPE_TO_LANE[n.type] || 'files') === lane.id
    )
  );

  const laneBuckets = new Map(activeLanes.map((l) => [l.id, []]));
  for (const node of subgraphNodes) {
    const laneId = node.laneId || TYPE_TO_LANE[node.type] || 'files';
    laneBuckets.get(laneId)?.push(node);
  }

  for (const bucket of laneBuckets.values()) {
    bucket.sort((a, b) => {
      if (a.type !== b.type && (a.type === 'middleware' || b.type === 'middleware')) {
        return a.type === 'route' ? -1 : 1;
      }
      const ay = g.node(a.id)?.y ?? 0;
      const by = g.node(b.id)?.y ?? 0;
      if (ay !== by) return ay - by;
      return String(a.file || '').localeCompare(String(b.file || ''));
    });
  }

  const maxRows = Math.max(
    1,
    ...Array.from(laneBuckets.values()).map((b) => b.length)
  );
  const contentHeight = maxRows * (NODE_HEIGHT + ROW_GAP);
  const baseNodes = [];

  activeLanes.forEach((lane, laneIndex) => {
    const laneX = laneIndex * (LANE_WIDTH + LANE_PADDING_X);
    const bucket = laneBuckets.get(lane.id) || [];
    const laneHeight = Math.max(contentHeight + 110, 260);

    baseNodes.push({
      id: `lane-header:${lane.id}`,
      type: 'laneHeader',
      position: { x: laneX, y: 0 },
      draggable: false,
      selectable: false,
      connectable: false,
      focusable: false,
      zIndex: -10,
      style: { pointerEvents: 'none' },
      data: {
        title: lane.title,
        count: bucket.length,
        width: NODE_WIDTH + 32,
        height: laneHeight,
      },
    });

    const columnTop = HEADER_HEIGHT + HEADER_GAP_Y;
    bucket.forEach((node, rowIdx) => {
      const x = laneX + 16;
      const y = columnTop + rowIdx * (NODE_HEIGHT + ROW_GAP);

      if (node.kind === 'clusterNode') {
        baseNodes.push({
          id: node.id,
          type: 'clusterNode',
          position: { x, y },
          data: { ...node },
        });
      } else {
        baseNodes.push({
          id: node.id,
          type: 'architectureNode',
          position: { x, y },
          data: { node },
        });
      }
    });
  });

  return { baseNodes, baseEdges: subgraphEdges };
}

/**
 * Applies selection, hover-dimming, and search highlights without re-running Dagre.
 */
export function applyInteractionStyles(
  { baseNodes = [], baseEdges = [] },
  {
    selectedNodeId = null,
    hoveredNodeId = null,
    matchedNodeIds = new Set(),
    connectedNodeIds = new Set(),
    connectedEdgeIds = new Set(),
  } = {}
) {
  const rfNodes = baseNodes.map((item) => {
    if (item.type === 'laneHeader') {
      return item;
    }
    const isHovered = item.id === hoveredNodeId;
    const isDimmed =
      Boolean(hoveredNodeId) && !isHovered && !connectedNodeIds.has(item.id);

    if (item.type === 'clusterNode') {
      return {
        ...item,
        data: { ...item.data, isDimmed },
      };
    }

    const isSelected = item.id === selectedNodeId;
    const isMatch = matchedNodeIds.has(item.id);

    return {
      ...item,
      selected: isSelected,
      data: {
        ...item.data,
        isSelected,
        isHovered,
        isConnected: connectedNodeIds.has(item.id),
        isDimmed,
        isMatch,
      },
    };
  });

  const rfEdges = baseEdges.map((edge) => {
    const styleCfg = EDGE_TYPE_STYLES[edge.type] || EDGE_TYPE_STYLES.imports;
    const isConnected = connectedEdgeIds.has(edge.id);
    const isDimmed = Boolean(hoveredNodeId) && !isConnected;

    return {
      id: edge.id,
      source: edge.from,
      target: edge.to,
      type: 'smoothstep',
      animated: edge.type === 'calls_api' && (!hoveredNodeId || isConnected),
      markerEnd: {
        type: 'arrowclosed',
        width: 15,
        height: 15,
        color: isConnected ? '#67E8F9' : styleCfg.stroke,
      },
      style: {
        stroke: isConnected ? '#67E8F9' : styleCfg.stroke,
        strokeWidth: isConnected ? styleCfg.strokeWidth + 1 : styleCfg.strokeWidth,
        strokeDasharray: styleCfg.strokeDasharray,
        opacity: isDimmed ? 0.12 : isConnected ? 1 : 0.72,
        transition: 'opacity 150ms ease, stroke 150ms ease',
      },
      data: edge,
    };
  });

  return { rfNodes, rfEdges };
}
