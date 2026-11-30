import { useEffect, useMemo, useState } from 'react';
import {
  GitMerge,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { buildPlayableFlow } from './flowNarration';
import FlowPlayer from './FlowPlayer';

function getMethodColor(title) {
  const method = String(title || '').split(' ')[0]?.toUpperCase();
  if (method === 'POST') return 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300';
  if (method === 'PUT' || method === 'PATCH') {
    return 'border-amber-400/35 bg-amber-500/12 text-amber-300';
  }
  if (method === 'DELETE') return 'border-rose-400/35 bg-rose-500/12 text-rose-300';
  return 'border-[#67E8F9]/35 bg-[#67E8F9]/12 text-[#67E8F9]';
}

/**
 * Phase 4 Flows view: searchable flow selector + interactive FlowPlayer.
 */
export default function FlowsView({
  graph,
  loadingGraph,
  graphError,
  analyzing,
  onRunAnalysis,
  initialFlowId = '',
  showCode = true,
  fileCache,
  loadingPaths,
  errorPaths,
  onLoadFile,
  onOpenInFiles,
}) {
  const [search, setSearch] = useState('');
  const [selectedFlowId, setSelectedFlowId] = useState(initialFlowId);
  const [autoPlayNext, setAutoPlayNext] = useState(false);

  const flows = graph?.flows || [];
  const nodeMap = useMemo(
    () => new Map((graph?.nodes || []).map((n) => [n.id, n])),
    [graph]
  );

  // Sync explicit initialFlowId when navigated from Overview
  useEffect(() => {
    if (initialFlowId && flows.some((f) => f.id === initialFlowId)) {
      setSelectedFlowId(initialFlowId);
      setAutoPlayNext(true);
    }
  }, [initialFlowId, flows]);

  // Select default flow if current selection is absent
  useEffect(() => {
    if (flows.length === 0) {
      setSelectedFlowId('');
      return;
    }
    if (!selectedFlowId || !flows.some((f) => f.id === selectedFlowId)) {
      const loginFlow = flows.find((f) => /login/i.test(f.title));
      setSelectedFlowId((loginFlow || flows[0]).id);
      setAutoPlayNext(false);
    }
  }, [flows, selectedFlowId]);

  const filteredFlows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return flows;
    return flows.filter((flow) => {
      if (flow.title?.toLowerCase().includes(q)) return true;
      return (flow.steps || []).some((step) => {
        const node = nodeMap.get(step.nodeId);
        return (
          node?.label?.toLowerCase().includes(q) ||
          node?.file?.toLowerCase().includes(q)
        );
      });
    });
  }, [flows, search, nodeMap]);

  const activeFlow = useMemo(
    () => flows.find((f) => f.id === selectedFlowId) || null,
    [flows, selectedFlowId]
  );

  const playableFlow = useMemo(
    () => buildPlayableFlow(activeFlow, graph),
    [activeFlow, graph]
  );

  if (loadingGraph) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="qdt-dark-card flex items-center gap-3 rounded-2xl px-6 py-4 text-sm text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-[#67E8F9]" />
          <span>Loading deterministic flows...</span>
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
            {graphError ? 'Unable to load flows' : 'No analysis graph available'}
          </h2>
          <p className="mt-1.5 text-sm text-zinc-400">
            {graphError || 'Run analysis to extract interactive request/response flows.'}
          </p>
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
        </div>
      </div>
    );
  }

  if (flows.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="qdt-dark-card w-full max-w-md rounded-2xl p-6 text-center">
          <GitMerge className="mx-auto h-7 w-7 text-[#67E8F9]" />
          <h2 className="mt-3 text-base font-semibold text-white">
            No end-to-end flows detected
          </h2>
          <p className="mt-1.5 text-sm text-zinc-400">
            Flows appear when frontend API calls match backend Express routes.
            Inspect the Architecture map to check unmatched API calls or routes.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
      <aside className="flex max-h-[34vh] w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#0B0D0F] md:max-h-none md:w-72 md:border-r md:border-b-0">
        <div className="border-b border-white/[0.08] p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wide text-zinc-200 uppercase">
              Flows ({flows.length})
            </span>
          </div>

          <div className="relative mt-2.5">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search flows, routes, files..."
              aria-label="Search deterministic flows"
              className="w-full rounded-lg border border-white/10 bg-[#0B0D0E] py-1.5 pr-7 pl-8 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#67E8F9] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear flow search"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="max-h-48 flex-1 space-y-1.5 overflow-y-auto p-2 md:max-h-none">
          {filteredFlows.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-zinc-500">
              No flows match &ldquo;{search.trim()}&rdquo;
            </p>
          ) : (
            filteredFlows.map((flow) => {
              const isSelected = flow.id === selectedFlowId;
              const entryNode = nodeMap.get(flow.entryNodeId);
              const parts = String(flow.title || '').split(' ');
              const method = parts[0] || 'GET';
              const routePath = parts.slice(1).join(' ') || flow.title;

              return (
                <button
                  key={flow.id}
                  type="button"
                  onClick={() => {
                    setSelectedFlowId(flow.id);
                    setAutoPlayNext(true);
                  }}
                  className={`flex w-full flex-col gap-1.5 rounded-xl border p-3 text-left transition ${
                    isSelected
                      ? 'border-[#67E8F9]/60 bg-[#67E8F9]/12 shadow-lg shadow-[#67E8F9]/10'
                      : 'border-white/6 bg-white/[0.02] hover:border-white/15 hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${getMethodColor(flow.title)}`}
                    >
                      {method}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-400">
                      <Play className="h-2.5 w-2.5 text-[#67E8F9]" />
                      {flow.steps?.length || 0} steps
                    </span>
                  </div>

                  <p className="truncate font-mono text-xs font-medium text-white">
                    {routePath}
                  </p>

                  {entryNode && (
                    <p className="truncate text-[11px] text-zinc-400">
                      Starts at {entryNode.label}
                    </p>
                  )}
                </button>
              );
            })
          )}
        </div>
      </aside>

      <FlowPlayer
        graph={graph}
        playableFlow={playableFlow}
        autoPlay={autoPlayNext}
        showCode={showCode}
        fileCache={fileCache}
        loadingPaths={loadingPaths}
        errorPaths={errorPaths}
        onLoadFile={onLoadFile}
        onOpenInFiles={onOpenInFiles}
      />
    </div>
  );
}
