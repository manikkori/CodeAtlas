import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Eye,
  EyeOff,
  FileCode2,
  Flame,
  Loader2,
  Maximize,
  Radar,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import ClusterNode from '../architecture/ClusterNode';
import {
  buildClusteredSubgraph,
  computeLaneLayout,
  EDGE_TYPE_STYLES,
} from '../architecture/graphLayout';
import LaneHeaderNode from '../architecture/LaneHeaderNode';
import BlastNode from './BlastNode';
import { computeBlastRadius } from './blastRadius';

const NODE_TYPES = {
  architectureNode: BlastNode,
  laneHeader: LaneHeaderNode,
  clusterNode: ClusterNode,
};

function getImpactBadgeStyle(distance) {
  if (distance === 1) return 'border-rose-500/40 bg-rose-500/15 text-rose-300';
  if (distance === 2) return 'border-orange-500/40 bg-orange-500/15 text-orange-300';
  return 'border-amber-500/40 bg-amber-500/15 text-amber-300';
}

function BlastRadiusInner({
  graph,
  loadingGraph,
  graphError,
  analyzing,
  onRunAnalysis,
  onOpenInFiles,
}) {
  const reducedMotion = useReducedMotion();
  const [rfInstance, setRfInstance] = useState(null);
  const [showFiles, setShowFiles] = useState(true);
  const [pickerQuery, setPickerQuery] = useState('');
  const [selectedOriginId, setSelectedOriginId] = useState('');

  // Pick a sensible initial target (first model, controller, or route)
  useEffect(() => {
    const nodes = graph?.nodes || [];
    if (nodes.length === 0) {
      setSelectedOriginId('');
      return;
    }
    if (selectedOriginId && nodes.some((n) => n.id === selectedOriginId)) {
      return;
    }
    const preferred =
      nodes.find((n) => n.type === 'model') ||
      nodes.find((n) => n.type === 'controller') ||
      nodes.find((n) => n.type === 'route') ||
      nodes[0];
    setSelectedOriginId(preferred.id);
  }, [graph, selectedOriginId]);

  const blast = useMemo(
    () => computeBlastRadius(selectedOriginId, graph),
    [selectedOriginId, graph]
  );

  const pinnedIds = useMemo(
    () => new Set(blast.distances.keys()),
    [blast.distances]
  );

  const subgraph = useMemo(() => {
    if (!graph) return { nodes: [], edges: [] };
    return buildClusteredSubgraph(graph.nodes, graph.edges, {
      showFiles,
      pinnedNodeIds: pinnedIds,
    });
  }, [graph, showFiles, pinnedIds]);

  const layout = useMemo(
    () => computeLaneLayout(subgraph.nodes, subgraph.edges),
    [subgraph.nodes, subgraph.edges]
  );

  const { rfNodes, rfEdges } = useMemo(() => {
    const hasOrigin = Boolean(blast.originNode);
    const nextNodes = layout.baseNodes.map((item) => {
      if (item.type === 'laneHeader') return item;
      if (item.type === 'clusterNode') {
        return {
          ...item,
          data: { ...item.data, isDimmed: hasOrigin },
        };
      }
      const dist = blast.distances.get(item.id);
      const isAffected = dist !== undefined;
      return {
        ...item,
        data: {
          ...item.data,
          distance: dist,
          isAffected,
          isOrigin: item.id === selectedOriginId,
          hasOrigin,
          reducedMotion,
        },
      };
    });

    const nextEdges = layout.baseEdges.map((edge) => {
      const styleCfg = EDGE_TYPE_STYLES[edge.type] || EDGE_TYPE_STYLES.imports;
      const isImpacted = blast.affectedEdgeIds.has(edge.id);
      return {
        id: edge.id,
        source: edge.from,
        target: edge.to,
        type: 'smoothstep',
        animated: isImpacted && !reducedMotion,
        markerEnd: {
          type: 'arrowclosed',
          width: 14,
          height: 14,
          color: isImpacted ? '#F97316' : styleCfg.stroke,
        },
        style: {
          stroke: isImpacted ? '#F97316' : styleCfg.stroke,
          strokeWidth: isImpacted ? 2.4 : 1.1,
          strokeDasharray: styleCfg.strokeDasharray,
          opacity: hasOrigin ? (isImpacted ? 0.92 : 0.08) : 0.65,
        },
      };
    });

    return { rfNodes: nextNodes, rfEdges: nextEdges };
  }, [layout, blast, selectedOriginId, reducedMotion]);

  const fitBlastView = useCallback(() => {
    if (!rfInstance || layout.baseNodes.length === 0) return;
    const affectedRf = layout.baseNodes
      .filter((n) => blast.distances.has(n.id))
      .map((n) => ({ id: n.id }));
    if (affectedRf.length > 0) {
      rfInstance.fitView({
        nodes: affectedRf,
        padding: 0.25,
        duration: reducedMotion ? 0 : 380,
        maxZoom: 1.15,
      });
    } else {
      rfInstance.fitView({ padding: 0.18, duration: reducedMotion ? 0 : 350 });
    }
  }, [rfInstance, layout.baseNodes, blast.distances, reducedMotion]);

  useEffect(() => {
    const t = setTimeout(() => fitBlastView(), 50);
    return () => clearTimeout(t);
  }, [selectedOriginId, fitBlastView]);

  const selectableNodes = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const list = (graph?.nodes || []).filter((n) =>
      showFiles ? true : n.type !== 'file'
    );
    if (!q) return list.slice(0, 60);
    return list
      .filter(
        (n) =>
          n.label?.toLowerCase().includes(q) ||
          n.file?.toLowerCase().includes(q) ||
          n.type?.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [graph, pickerQuery, showFiles]);

  if (loadingGraph) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="qdt-dark-card flex items-center gap-3 rounded-2xl px-6 py-4 text-sm text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-[#67E8F9]" />
          <span>Calculating blast radius...</span>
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
            {graphError ? 'Unable to load graph' : 'Analyze project first'}
          </h2>
          <p className="mt-1.5 text-sm text-zinc-400">
            {graphError || 'Run analysis to compute reverse-dependency blast radius.'}
          </p>
          <button
            type="button"
            disabled={analyzing}
            onClick={onRunAnalysis}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#101213] hover:bg-[#67E8F9]"
          >
            {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Run analysis
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
      <div className="relative flex min-h-[270px] flex-1 flex-col bg-[#0B0D0E] lg:min-h-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0D1012]/95 px-4 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200">
              <Radar className="h-4 w-4 text-red-400" />
              Select any node or file on the map to trace impact
            </span>
            {blast.originNode && (
              <span className="rounded-md border border-red-500/35 bg-red-500/15 px-2 py-0.5 font-mono text-[11px] text-red-200">
                {blast.originNode.type}: {blast.originNode.label}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFiles((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                showFiles
                  ? 'border-[#67E8F9]/50 bg-[#67E8F9]/15 text-white'
                  : 'border-white/10 bg-white/4 text-zinc-300'
              }`}
            >
              {showFiles ? <Eye className="h-3.5 w-3.5 text-[#67E8F9]" /> : <EyeOff className="h-3.5 w-3.5" />}
              Include files
            </button>

            <button
              type="button"
              onClick={fitBlastView}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/4 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#67E8F9]/50"
            >
              <Maximize className="h-3.5 w-3.5 text-[#67E8F9]" />
              Fit impact
            </button>
          </div>
        </div>

        <div className="relative min-h-0 flex-1">
          <ReactFlow
            nodes={rfNodes}
            edges={rfEdges}
            nodeTypes={NODE_TYPES}
            onInit={setRfInstance}
            fitView
            minZoom={0.12}
            maxZoom={2}
            onlyRenderVisibleElements
            nodesDraggable={false}
            nodesConnectable={false}
            onNodeClick={(_evt, rfNode) => {
              if (rfNode.type === 'architectureNode') {
                setSelectedOriginId(rfNode.id);
              }
            }}
            proOptions={{ hideAttribution: true }}
          >
            <Background color="rgba(255, 255, 255, 0.07)" gap={22} size={1} />
            <Controls showInteractive={false} />
            <MiniMap
              pannable
              zoomable
              nodeColor={(rfNode) => {
                if (rfNode.type === 'laneHeader') return 'transparent';
                if (rfNode.data?.isOrigin) return '#EF4444';
                if (rfNode.data?.isAffected) return '#F97316';
                return 'rgba(113,113,122,0.25)';
              }}
              maskColor="rgba(9, 10, 15, 0.72)"
            />
          </ReactFlow>

          <div className="glass-panel pointer-events-none absolute bottom-3 left-14 hidden items-center gap-3 rounded-xl px-3 py-1.5 text-[11px] text-zinc-300 sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
              Origin / d=1
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
              d=2
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              d=3+
            </span>
          </div>
        </div>
      </div>

      <aside className="qdt-dark-card flex max-h-[46vh] w-full shrink-0 flex-col border-t border-white/10 bg-[#0B0D0F] lg:max-h-none lg:w-96 lg:border-t-0 lg:border-l">
        <div className="border-b border-white/8 p-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Flame className="h-4 w-4 text-red-400" />
              What could break
            </h2>
            <span className="rounded-full border border-red-500/35 bg-red-500/15 px-2.5 py-0.5 font-mono text-xs text-red-200">
              {blast.totalAffected} impacted
            </span>
          </div>

          <div className="relative mt-3">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              placeholder="Pick origin node or file..."
              aria-label="Filter blast radius origin node"
              className="w-full rounded-lg border border-white/10 bg-[#0B0D0E] py-1.5 pr-3 pl-8 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#67E8F9] focus:outline-none"
            />
          </div>

          <select
            aria-label="Select blast radius origin"
            value={selectedOriginId}
            onChange={(e) => setSelectedOriginId(e.target.value)}
            className="mt-2 w-full rounded-lg border border-white/10 bg-[#0B0D0E] px-2.5 py-1.5 font-mono text-xs text-zinc-200 focus:border-[#67E8F9] focus:outline-none"
          >
            {selectableNodes.map((n) => (
              <option key={n.id} value={n.id}>
                [{n.type}] {n.label} — {n.file}
              </option>
            ))}
          </select>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {blast.groupedByLayer.length === 0 ? (
            <div className="rounded-xl border border-white/8 bg-white/3 p-5 text-center text-xs text-zinc-400">
              No upstream dependents found for this selection.
            </div>
          ) : (
            blast.groupedByLayer.map((group) => (
              <div key={group.laneId}>
                <div className="flex items-center justify-between text-xs font-medium text-zinc-300">
                  <span>{group.title}</span>
                  <span className="rounded bg-white/8 px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                    {group.count}
                  </span>
                </div>

                <ul className="mt-2 space-y-1.5">
                  {group.items.map(({ node, distance }) => (
                    <li
                      key={`blast-${node.id}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-white/[0.025] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setSelectedOriginId(node.id)}
                          className="block truncate text-left text-xs font-medium text-zinc-100 hover:text-[#67E8F9]"
                        >
                          {node.label}
                        </button>
                        <button
                          type="button"
                          disabled={!onOpenInFiles}
                          onClick={() => onOpenInFiles?.(node.file)}
                          className="mt-0.5 flex items-center gap-1 truncate font-mono text-[10px] text-zinc-400 enabled:hover:text-white disabled:cursor-default"
                        >
                          <FileCode2 className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {node.file}:{node.startLine}
                          </span>
                        </button>
                      </div>

                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${getImpactBadgeStyle(distance)}`}
                      >
                        d={distance}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}

/**
 * Phase 6a Blast Radius interactive view.
 */
export default function BlastRadiusView(props) {
  return (
    <ReactFlowProvider>
      <BlastRadiusInner {...props} />
    </ReactFlowProvider>
  );
}
