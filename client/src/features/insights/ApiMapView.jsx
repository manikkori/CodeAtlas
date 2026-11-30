import { useMemo, useState } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Loader2,
  RefreshCw,
  Route,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import {
  computeLaneLayout,
  EDGE_TYPE_STYLES,
  NODE_TYPE_STYLES,
} from '../architecture/graphLayout';
import LaneHeaderNode from '../architecture/LaneHeaderNode';
import { buildApiEndpointsSummary } from './apiMapUtils';
import ApiRouteNode from './ApiRouteNode';

const NODE_TYPES = {
  architectureNode: ApiRouteNode,
  laneHeader: LaneHeaderNode,
};

const METHOD_FILTERS = ['ALL', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

function methodBadgeStyle(method) {
  switch (method) {
    case 'POST':
      return 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300';
    case 'PUT':
    case 'PATCH':
      return 'border-amber-400/35 bg-amber-500/12 text-amber-300';
    case 'DELETE':
      return 'border-rose-400/35 bg-rose-500/12 text-rose-300';
    default:
      return 'border-[#67E8F9]/35 bg-[#67E8F9]/12 text-[#67E8F9]';
  }
}

function ApiMapInner({
  graph,
  loadingGraph,
  graphError,
  analyzing,
  onRunAnalysis,
  onOpenInFiles,
}) {
  const reducedMotion = useReducedMotion();
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [onlyUnprotected, setOnlyUnprotected] = useState(false);
  const [viewMode, setViewMode] = useState('split'); // 'split' | 'table' | 'graph'
  const [selectedEndpointId, setSelectedEndpointId] = useState('');

  const { endpoints, subgraphNodes, subgraphEdges } = useMemo(
    () => buildApiEndpointsSummary(graph),
    [graph]
  );

  const unprotectedMutationCount = useMemo(
    () => endpoints.filter((e) => e.isUnprotectedMutation).length,
    [endpoints]
  );

  const filteredEndpoints = useMemo(() => {
    const q = search.trim().toLowerCase();
    return endpoints.filter((ep) => {
      if (methodFilter !== 'ALL' && ep.method !== methodFilter) return false;
      if (onlyUnprotected && !ep.isUnprotectedMutation) return false;
      if (!q) return true;
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q) ||
        ep.middlewares.some((m) => m.label.toLowerCase().includes(q)) ||
        ep.callers.some((c) => c.label.toLowerCase().includes(q)) ||
        ep.controller?.label?.toLowerCase().includes(q)
      );
    });
  }, [endpoints, search, methodFilter, onlyUnprotected]);

  const endpointById = useMemo(
    () => new Map(endpoints.map((ep) => [ep.id, ep])),
    [endpoints]
  );

  const layout = useMemo(
    () => computeLaneLayout(subgraphNodes, subgraphEdges),
    [subgraphNodes, subgraphEdges]
  );

  const { rfNodes, rfEdges } = useMemo(() => {
    const nextNodes = layout.baseNodes.map((item) => {
      if (item.type === 'laneHeader') return item;
      const ep = endpointById.get(item.id);
      return {
        ...item,
        data: {
          ...item.data,
          isSelected: item.id === selectedEndpointId,
          isProtected: Boolean(ep?.isProtected),
          isUnprotectedMutation: Boolean(ep?.isUnprotectedMutation),
          reducedMotion,
        },
      };
    });

    const nextEdges = layout.baseEdges.map((edge) => {
      const styleCfg = EDGE_TYPE_STYLES[edge.type] || EDGE_TYPE_STYLES.calls_api;
      const isHighlight =
        selectedEndpointId &&
        (edge.from === selectedEndpointId || edge.to === selectedEndpointId);

      return {
        id: edge.id,
        source: edge.from,
        target: edge.to,
        type: 'smoothstep',
        animated: edge.type === 'calls_api' && !reducedMotion,
        style: {
          stroke: isHighlight ? '#67E8F9' : styleCfg.stroke,
          strokeWidth: isHighlight ? 2.5 : styleCfg.strokeWidth,
          strokeDasharray: styleCfg.strokeDasharray,
          opacity: selectedEndpointId ? (isHighlight ? 1 : 0.25) : 0.75,
        },
      };
    });

    return { rfNodes: nextNodes, rfEdges: nextEdges };
  }, [layout, endpointById, selectedEndpointId, reducedMotion]);

  if (loadingGraph) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="qdt-dark-card flex items-center gap-3 rounded-2xl px-6 py-4 text-sm text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-[#67E8F9]" />
          <span>Mapping API endpoints...</span>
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
            {graphError || 'Run analysis to map Express endpoints and frontend callers.'}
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

  if (endpoints.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="qdt-dark-card w-full max-w-md rounded-2xl p-6 text-center">
          <Route className="mx-auto h-7 w-7 text-[#34D399]" />
          <h2 className="mt-3 text-base font-semibold text-white">
            No Express routes detected
          </h2>
          <p className="mt-1.5 text-sm text-zinc-400">
            Express endpoints, middleware chains, and frontend callers appear here once detected.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#0B0D0E]">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.08] bg-[#0D1012]/95 px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter endpoints, middleware, callers..."
              aria-label="Filter API endpoints"
              className="w-56 rounded-lg border border-white/10 bg-[#0B0D0E] py-1.5 pr-7 pl-8 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#67E8F9] focus:outline-none sm:w-64"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear endpoint filter"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-zinc-500 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {METHOD_FILTERS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethodFilter(m)}
                className={`rounded-md border px-2 py-1 font-mono text-[11px] transition ${
                  methodFilter === m
                    ? 'border-[#67E8F9] bg-[#67E8F9]/15 text-[#67E8F9]'
                    : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setOnlyUnprotected((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              onlyUnprotected
                ? 'border-red-500 bg-red-500/20 text-red-200'
                : 'border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/15'
            }`}
          >
            <span className="relative flex h-2 w-2">
              {!reducedMotion && unprotectedMutationCount > 0 && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
              )}
              <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
            </span>
            Unprotected mutations ({unprotectedMutationCount})
          </button>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/4 p-0.5 text-xs">
          {[
            { id: 'split', label: 'Split' },
            { id: 'table', label: 'Table' },
            { id: 'graph', label: 'Graph' },
          ].map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setViewMode(mode.id)}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                viewMode === mode.id
                  ? 'bg-white text-[#101213] font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden xl:flex-row">
        {(viewMode === 'split' || viewMode === 'table') && (
          <div
            className={`overflow-auto border-b border-white/[0.08] bg-[#0B0D0F] xl:border-r xl:border-b-0 ${
              viewMode === 'split' ? 'max-h-[45%] xl:max-h-none xl:w-[54%]' : 'flex-1'
            }`}
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-white/[0.08] bg-[#0D1012] text-[11px] font-medium tracking-wide text-zinc-400 uppercase">
                <tr>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Full path</th>
                  <th className="px-4 py-3">Middleware chain</th>
                  <th className="px-4 py-3">Auth</th>
                  <th className="px-4 py-3">Frontend callers</th>
                  <th className="px-4 py-3">Handler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {filteredEndpoints.map((ep) => {
                  const selected = ep.id === selectedEndpointId;
                  return (
                    <tr
                      key={ep.id}
                      onClick={() => setSelectedEndpointId(ep.id)}
                      className={`cursor-pointer transition ${
                        selected ? 'bg-[#67E8F9]/12' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {ep.isUnprotectedMutation && (
                            <span
                              title="Unprotected mutating route"
                              className="relative flex h-2.5 w-2.5 shrink-0"
                            >
                              {!reducedMotion && (
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                              )}
                              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
                            </span>
                          )}
                          <span
                            className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${methodBadgeStyle(ep.method)}`}
                          >
                            {ep.method}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3 font-mono text-zinc-100">
                        <button
                          type="button"
                          disabled={!onOpenInFiles}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenInFiles?.(ep.file);
                          }}
                          className="enabled:hover:text-[#67E8F9] enabled:hover:underline disabled:cursor-default"
                        >
                          {ep.path}
                        </button>
                      </td>

                      <td className="px-4 py-3">
                        {ep.middlewares.length === 0 ? (
                          <span className="text-zinc-500">None</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {ep.middlewares.map((mw) => (
                              <button
                                key={`${ep.id}-${mw.id}`}
                                type="button"
                                disabled={!onOpenInFiles}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenInFiles?.(mw.file);
                                }}
                                className="rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200 enabled:hover:bg-amber-500/20 disabled:cursor-default"
                              >
                                {mw.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        {ep.isProtected ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                            <ShieldCheck className="h-3 w-3" />
                            Protected
                          </span>
                        ) : ep.isUnprotectedMutation ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-500/35 bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-300">
                            <ShieldAlert className="h-3 w-3" />
                            Unprotected
                          </span>
                        ) : (
                          <span className="text-zinc-500">Public read</span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {ep.callers.length === 0 ? (
                          <span className="text-zinc-500">No UI callers</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {ep.callers.map((caller) => (
                              <button
                                key={`${ep.id}-${caller.id}`}
                                type="button"
                                disabled={!onOpenInFiles}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenInFiles?.(caller.file);
                                }}
                                className="rounded border border-sky-400/35 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] text-sky-200 enabled:hover:bg-sky-500/20 disabled:cursor-default"
                              >
                                {caller.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 font-mono text-zinc-400">
                        {ep.controller ? (
                          <button
                            type="button"
                            disabled={!onOpenInFiles}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenInFiles?.(ep.controller.file);
                            }}
                            className="enabled:hover:text-white disabled:cursor-default"
                          >
                            {ep.controller.label}
                          </button>
                        ) : (
                          'inline'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {filteredEndpoints.length === 0 && (
              <div className="p-8 text-center text-xs text-zinc-500">
                No endpoints match your current filters.
              </div>
            )}
          </div>
        )}

        {(viewMode === 'split' || viewMode === 'graph') && (
          <div className="relative min-h-[280px] flex-1">
            <ReactFlow
              nodes={rfNodes}
              edges={rfEdges}
              nodeTypes={NODE_TYPES}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              minZoom={0.15}
              maxZoom={2}
              nodesDraggable={false}
              nodesConnectable={false}
              onNodeClick={(_evt, rfNode) => {
                if (rfNode.type === 'architectureNode') {
                  setSelectedEndpointId(rfNode.id);
                }
              }}
              onPaneClick={() => setSelectedEndpointId('')}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="rgba(255, 255, 255, 0.07)" gap={22} size={1} />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                nodeColor={(rfNode) => {
                  if (rfNode.type === 'laneHeader') return 'transparent';
                  if (rfNode.data?.isUnprotectedMutation) return '#EF4444';
                  const type = rfNode.data?.node?.type;
                  return NODE_TYPE_STYLES[type]?.color || '#64748B';
                }}
                maskColor="rgba(9, 10, 15, 0.72)"
              />
            </ReactFlow>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Phase 6c API Map view (table + interactive endpoint graph).
 */
export default function ApiMapView(props) {
  return (
    <ReactFlowProvider>
      <ApiMapInner {...props} />
    </ReactFlowProvider>
  );
}
