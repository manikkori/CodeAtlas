import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { AnimatePresence } from 'framer-motion';
import {
  ChevronRight,
  Eye,
  EyeOff,
  Filter,
  List,
  Loader2,
  Maximize,
  Network,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import MapExportButtons from '../../components/MapExportButtons';
import ArchitectureNode from './ArchitectureNode';
import ClusterNode from './ClusterNode';
import {
  applyInteractionStyles,
  buildClusteredSubgraph,
  computeLaneLayout,
  EDGE_TYPE_STYLES,
  NODE_TYPE_STYLES,
} from './graphLayout';
import LaneHeaderNode from './LaneHeaderNode';
import NodeDetailPanel from './NodeDetailPanel';

const NODE_TYPES = {
  architectureNode: ArchitectureNode,
  laneHeader: LaneHeaderNode,
  clusterNode: ClusterNode,
};

const FILTERABLE_TYPES = [
  'page',
  'component',
  'api_call',
  'route',
  'middleware',
  'controller',
  'model',
  'collection',
];

function readSavedViewport(projectId) {
  try {
    const raw = sessionStorage.getItem(`codeatlas:viewport:${projectId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.x === 'number' &&
      typeof parsed?.y === 'number' &&
      typeof parsed?.zoom === 'number'
    ) {
      return parsed;
    }
  } catch {
    // ignore storage parse failure
  }
  return null;
}

function saveViewport(projectId, viewport) {
  try {
    sessionStorage.setItem(
      `codeatlas:viewport:${projectId}`,
      JSON.stringify(viewport)
    );
  } catch {
    // ignore storage quota errors
  }
}

function ArchitectureMapInner({
  projectId,
  graph,
  loadingGraph,
  graphError,
  analyzing,
  onRunAnalysis,
  requestedNodeTarget = null,
  showCode = true,
  readOnly = false,
  fileCache,
  loadingPaths,
  errorPaths,
  onLoadFile,
  onOpenInFiles,
}) {
  const mapContainerRef = useRef(null);
  const [rfInstance, setRfInstance] = useState(null);
  const [savedViewport] = useState(() => readSavedViewport(projectId));
  const [isMobileScreen, setIsMobileScreen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [mobileMode, setMobileMode] = useState('list'); // 'list' on mobile (<768px), 'map' on tablet+

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileScreen(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const [showFiles, setShowFiles] = useState(false);
  const [activeTypes, setActiveTypes] = useState(() => new Set(FILTERABLE_TYPES));
  const [expandedClusters, setExpandedClusters] = useState(() => new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [matchCursor, setMatchCursor] = useState(0);

  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [hoveredNodeId, setHoveredNodeId] = useState(null);

  const effectiveTypes = useMemo(() => {
    const set = new Set(activeTypes);
    if (showFiles) {
      set.add('file');
    } else {
      set.delete('file');
    }
    return set;
  }, [activeTypes, showFiles]);

  const subgraph = useMemo(() => {
    if (!graph) {
      return { nodes: [], edges: [], clusteredCount: 0, totalBeforeCap: 0 };
    }
    return buildClusteredSubgraph(graph.nodes, graph.edges, {
      showFiles,
      activeTypes: effectiveTypes,
      expandedClusters,
    });
  }, [graph, showFiles, effectiveTypes, expandedClusters]);

  const layout = useMemo(
    () => computeLaneLayout(subgraph.nodes, subgraph.edges),
    [subgraph.nodes, subgraph.edges]
  );

  // Compute connected nodes & edges on hover
  const { connectedNodeIds, connectedEdgeIds } = useMemo(() => {
    const nodeIds = new Set();
    const edgeIds = new Set();
    if (!hoveredNodeId) return { connectedNodeIds: nodeIds, connectedEdgeIds: edgeIds };

    nodeIds.add(hoveredNodeId);
    for (const edge of subgraph.edges) {
      if (edge.from === hoveredNodeId || edge.to === hoveredNodeId) {
        edgeIds.add(edge.id);
        nodeIds.add(edge.from);
        nodeIds.add(edge.to);
      }
    }
    return { connectedNodeIds: nodeIds, connectedEdgeIds: edgeIds };
  }, [hoveredNodeId, subgraph.edges]);

  // Search matching over visible graph nodes
  const matchedNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return subgraph.nodes.filter((n) => {
      if (n.kind === 'clusterNode') return false;
      return (
        n.label?.toLowerCase().includes(q) ||
        n.file?.toLowerCase().includes(q) ||
        n.type?.toLowerCase().includes(q) ||
        n.meta?.path?.toLowerCase().includes(q) ||
        n.meta?.routePath?.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, subgraph.nodes]);

  const matchedNodeIds = useMemo(
    () => new Set(matchedNodes.map((n) => n.id)),
    [matchedNodes]
  );

  const { rfNodes, rfEdges } = useMemo(
    () =>
      applyInteractionStyles(layout, {
        selectedNodeId,
        hoveredNodeId,
        matchedNodeIds,
        connectedNodeIds,
        connectedEdgeIds,
      }),
    [
      layout,
      selectedNodeId,
      hoveredNodeId,
      matchedNodeIds,
      connectedNodeIds,
      connectedEdgeIds,
    ]
  );

  const zoomToNodeId = useCallback(
    (nodeId) => {
      if (!rfInstance || !nodeId) return;
      const target = layout.baseNodes.find((n) => n.id === nodeId);
      if (!target) return;
      rfInstance.fitView({
        nodes: [{ id: target.id }],
        duration: 380,
        padding: 0.45,
        maxZoom: 1.25,
      });
    },
    [rfInstance, layout.baseNodes]
  );

  // Zoom to search matches automatically when search query updates
  useEffect(() => {
    setMatchCursor(0);
    if (matchedNodes.length > 0 && rfInstance) {
      if (matchedNodes.length === 1) {
        zoomToNodeId(matchedNodes[0].id);
      } else {
        rfInstance.fitView({
          nodes: matchedNodes.slice(0, 12).map((n) => ({ id: n.id })),
          duration: 350,
          padding: 0.25,
          maxZoom: 1.15,
        });
      }
    }
  }, [searchQuery, matchedNodes, rfInstance, zoomToNodeId]);

  function handleCycleMatch() {
    if (matchedNodes.length === 0) return;
    const nextIdx = matchCursor % matchedNodes.length;
    const target = matchedNodes[nextIdx];
    setSelectedNodeId(target.id);
    zoomToNodeId(target.id);
    setMatchCursor((nextIdx + 1) % matchedNodes.length);
  }

  function handleToggleType(typeName) {
    setActiveTypes((prev) => {
      const next = new Set(prev);
      if (next.has(typeName)) {
        next.delete(typeName);
      } else {
        next.add(typeName);
      }
      return next;
    });
  }

  function handleSelectNodeById(nodeId) {
    setSelectedNodeId(nodeId);
    zoomToNodeId(nodeId);
  }

  // Jump to a requested node (e.g. from Interview "Show in code") and open Monaco detail panel
  useEffect(() => {
    const targetId = requestedNodeTarget?.nodeId;
    if (!targetId || !graph) return;
    const targetNode = (graph.nodes || []).find((n) => n.id === targetId);
    if (!targetNode) return;

    if (targetNode.type === 'file') {
      setShowFiles(true);
    } else if (FILTERABLE_TYPES.includes(targetNode.type)) {
      setActiveTypes((prev) => {
        if (prev.has(targetNode.type)) return prev;
        const next = new Set(prev);
        next.add(targetNode.type);
        return next;
      });
    }

    setSelectedNodeId(targetNode.id);
    const t = setTimeout(() => zoomToNodeId(targetNode.id), 90);
    return () => clearTimeout(t);
  }, [requestedNodeTarget, graph, zoomToNodeId]);

  function handleNodeClick(_evt, rfNode) {
    if (rfNode.type === 'clusterNode') {
      const key = rfNode.data?.clusterKey;
      if (key) {
        setExpandedClusters((prev) => {
          const next = new Set(prev);
          next.add(key);
          return next;
        });
      }
      return;
    }
    if (rfNode.type === 'architectureNode') {
      setSelectedNodeId(rfNode.id);
    }
  }

  const selectedNode = useMemo(() => {
    if (!selectedNodeId || !graph) return null;
    return (graph.nodes || []).find((n) => n.id === selectedNodeId) || null;
  }, [selectedNodeId, graph]);

  if (loadingGraph) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="qdt-dark-card flex items-center gap-3 rounded-2xl px-6 py-4 text-sm text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-[#67E8F9]" />
          <span>Building architecture map...</span>
        </div>
      </div>
    );
  }

  if (!graph) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="qdt-dark-card w-full max-w-md rounded-2xl p-6 text-center">
          <Sparkles className="mx-auto h-7 w-7 text-[#67E8F9]" />
          <h2 className="mt-3 text-base font-semibold text-white">
            {graphError ? 'Unable to load architecture graph' : 'No graph available yet'}
          </h2>
          <p className="mt-1.5 text-sm text-zinc-400">
            {graphError || 'Analyze this project to map its architecture lanes.'}
          </p>
          {!readOnly && onRunAnalysis && (
            <button
              type="button"
              disabled={analyzing}
              onClick={onRunAnalysis}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#101213] transition hover:bg-[#67E8F9] disabled:opacity-60"
            >
              {analyzing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              {analyzing ? 'Analyzing...' : 'Run analysis'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-[#0B0D0E]">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.08] bg-[#0D1012]/95 px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleCycleMatch();
                }
              }}
              placeholder="Search nodes, routes, files..."
              aria-label="Search architecture nodes"
              className="w-56 rounded-lg border border-white/10 bg-[#0B0D0E] py-1.5 pr-7 pl-8 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#67E8F9] focus:outline-none sm:w-64"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear node search"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {searchQuery.trim() && (
            <button
              type="button"
              onClick={handleCycleMatch}
              disabled={matchedNodes.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-[#34D399]/35 bg-[#34D399]/10 px-2.5 py-1.5 font-mono text-[11px] text-[#34D399] transition hover:bg-[#34D399]/20 disabled:opacity-50"
            >
              {matchedNodes.length} match{matchedNodes.length === 1 ? '' : 'es'}
              {matchedNodes.length > 0 && <ChevronRight className="h-3 w-3" />}
            </button>
          )}

          <div className="hidden h-5 w-px bg-white/10 lg:block" />

          <div className="flex flex-wrap items-center gap-1">
            <Filter className="mr-1 h-3.5 w-3.5 text-zinc-500" />
            {FILTERABLE_TYPES.map((typeName) => {
              const style = NODE_TYPE_STYLES[typeName];
              const active = activeTypes.has(typeName);
              return (
                <button
                  key={typeName}
                  type="button"
                  onClick={() => handleToggleType(typeName)}
                  style={
                    active
                      ? {
                          backgroundColor: style.bg,
                          borderColor: style.border,
                          color: style.text,
                        }
                      : undefined
                  }
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? ''
                      : 'border-white/8 bg-white/[0.02] text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {style.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isMobileScreen && (
            <button
              type="button"
              onClick={() => setMobileMode((m) => (m === 'list' ? 'map' : 'list'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/4 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-[#67E8F9]/50"
            >
              {mobileMode === 'list' ? (
                <>
                  <Network className="h-3.5 w-3.5 text-[#67E8F9]" />
                  Map
                </>
              ) : (
                <>
                  <List className="h-3.5 w-3.5 text-[#34D399]" />
                  List
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowFiles((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              showFiles
                ? 'border-[#67E8F9]/50 bg-[#67E8F9]/14 text-white'
                : 'border-white/10 bg-white/4 text-zinc-300 hover:border-white/20'
            }`}
          >
            {showFiles ? (
              <Eye className="h-3.5 w-3.5 text-[#67E8F9]" />
            ) : (
              <EyeOff className="h-3.5 w-3.5 text-zinc-400" />
            )}
            Show files
          </button>

          <MapExportButtons
            getContainer={() => mapContainerRef.current}
            rfInstance={rfInstance}
            filenameBase="codeatlas-architecture"
          />

          <button
            type="button"
            onClick={() =>
              rfInstance?.fitView({ padding: 0.16, duration: 350 })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/4 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-[#67E8F9]/50 hover:text-white"
          >
            <Maximize className="h-3.5 w-3.5 text-[#67E8F9]" />
            Fit view
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {isMobileScreen && mobileMode === 'list' ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-2">
            {(searchQuery.trim() ? matchedNodes : subgraph.nodes.filter((n) => n.kind !== 'clusterNode')).length === 0 ? (
              <div className="qdt-dark-card rounded-2xl p-6 text-center text-xs text-zinc-300">
                No matching architecture nodes found.
              </div>
            ) : (
              (searchQuery.trim()
                ? matchedNodes
                : subgraph.nodes.filter((n) => n.kind !== 'clusterNode')
              ).map((node) => {
                const st = NODE_TYPE_STYLES[node.type] || NODE_TYPE_STYLES.file;
                const active = selectedNodeId === node.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setSelectedNodeId(node.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-[#67E8F9] bg-[#67E8F9]/12'
                        : 'border-white/10 bg-[#0D1012]/90 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        style={{
                          backgroundColor: st.bg,
                          color: st.text,
                          borderColor: st.border,
                        }}
                        className="rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase"
                      >
                        {st.label}
                      </span>
                      <span className="font-mono text-[10px] text-zinc-400">
                        L{node.startLine}
                      </span>
                    </div>
                    <p className="mt-1.5 truncate text-sm font-medium text-white">
                      {node.label}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-400">
                      {node.file}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        ) : (
        <div ref={mapContainerRef} className="relative min-w-0 flex-1">
          {subgraph.nodes.length === 0 ? (
            <div className="flex h-full items-center justify-center p-6 text-center">
              <div className="qdt-dark-card max-w-sm rounded-2xl p-6">
                <p className="text-sm font-medium text-white">
                  No matching nodes visible
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  Enable more node types or toggle &ldquo;Show files&rdquo; to inspect
                  raw module imports.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTypes(new Set(FILTERABLE_TYPES));
                    setShowFiles(true);
                  }}
                  className="mt-4 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-[#101213] hover:bg-[#67E8F9]"
                >
                  Reset filters
                </button>
              </div>
            </div>
          ) : (
            <ReactFlow
              nodes={rfNodes}
              edges={rfEdges}
              nodeTypes={NODE_TYPES}
              onInit={setRfInstance}
              defaultViewport={savedViewport || undefined}
              fitView={!savedViewport}
              fitViewOptions={{ padding: 0.16 }}
              minZoom={0.12}
              maxZoom={2}
              onlyRenderVisibleElements
              nodesDraggable={false}
              nodesConnectable={false}
              onNodeClick={handleNodeClick}
              onPaneClick={() => setSelectedNodeId(null)}
              onNodeMouseEnter={(_evt, rfNode) => {
                if (rfNode.type !== 'laneHeader') {
                  setHoveredNodeId(rfNode.id);
                }
              }}
              onNodeMouseLeave={() => setHoveredNodeId(null)}
              onMoveEnd={(_evt, viewport) => saveViewport(projectId, viewport)}
              proOptions={{ hideAttribution: true }}
            >
              <Background
                color="rgba(255, 255, 255, 0.08)"
                gap={22}
                size={1}
              />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                nodeColor={(rfNode) => {
                  if (rfNode.type === 'laneHeader') return 'transparent';
                  if (rfNode.type === 'clusterNode') return '#67E8F9';
                  const type = rfNode.data?.node?.type;
                  return NODE_TYPE_STYLES[type]?.color || '#64748B';
                }}
                maskColor="rgba(11, 13, 14, 0.75)"
              />
            </ReactFlow>
          )}

          {subgraph.clusteredCount > 0 && (
            <div className="glass-panel pointer-events-auto absolute top-3 left-3 flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs text-zinc-300">
              <span>
                Showing {subgraph.nodes.length} of {subgraph.totalBeforeCap} nodes
                ({subgraph.clusteredCount} collapsed clusters — click a cluster to
                expand)
              </span>
              {expandedClusters.size > 0 && (
                <button
                  type="button"
                  onClick={() => setExpandedClusters(new Set())}
                  className="text-[#67E8F9] hover:underline"
                >
                  Collapse all
                </button>
              )}
            </div>
          )}

          <div className="glass-panel pointer-events-none absolute bottom-3 left-14 hidden items-center gap-3 rounded-xl px-3 py-1.5 text-[11px] text-zinc-400 xl:flex">
            {Object.entries(EDGE_TYPE_STYLES).map(([key, cfg]) => (
              <span key={key} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-0.5 w-3.5"
                  style={{
                    backgroundColor: cfg.stroke,
                  }}
                />
                <span>{cfg.label}</span>
              </span>
            ))}
          </div>
        </div>
        )}

        <AnimatePresence>
          {selectedNode && (
            <NodeDetailPanel
              node={selectedNode}
              graph={graph}
              showCode={showCode}
              fileCache={fileCache}
              loadingPaths={loadingPaths}
              errorPaths={errorPaths}
              onLoadFile={onLoadFile}
              onSelectNode={handleSelectNodeById}
              onClose={() => setSelectedNodeId(null)}
              onOpenInFiles={onOpenInFiles}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/**
 * Phase 3 interactive Architecture Map wrapped in ReactFlowProvider.
 */
export default function ArchitectureView(props) {
  return (
    <ReactFlowProvider>
      <ArchitectureMapInner {...props} />
    </ReactFlowProvider>
  );
}
