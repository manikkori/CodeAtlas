import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Database,
  FileCode2,
  GitMerge,
  Loader2,
  Play,
  RefreshCw,
  Route,
  Sparkles,
} from 'lucide-react';

/**
 * Phase 2 Project Overview tab: 6 stat cards, warnings, and a plain list of deterministic flows.
 */
export default function OverviewTab({
  project,
  graph,
  loadingGraph,
  graphError,
  analyzing,
  readOnly = false,
  onRunAnalysis,
  onOpenFileInCode,
  onPlayFlow,
}) {
  const nodeMap = useMemo(() => {
    const map = new Map();
    for (const node of graph?.nodes || []) {
      map.set(node.id, node);
    }
    return map;
  }, [graph]);

  if (loadingGraph) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="glass-panel flex items-center gap-3 rounded-2xl px-6 py-4 text-sm text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-[#7C5CFF]" />
          <span>Loading analysis overview...</span>
        </div>
      </div>
    );
  }

  if (!graph) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="glass-panel w-full max-w-md rounded-2xl p-6 text-center">
          <Sparkles className="mx-auto h-7 w-7 text-[#7C5CFF]" />
          <h2 className="mt-3 text-base font-semibold text-white">
            {graphError ? 'Analysis unavailable' : 'Project not analyzed yet'}
          </h2>
          <p className="mt-1.5 text-sm text-zinc-400">
            {graphError ||
              'Run static analysis to extract components, routes, models, and deterministic flows.'}
          </p>
          {!readOnly && onRunAnalysis && (
            <button
              type="button"
              disabled={analyzing}
              onClick={onRunAnalysis}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#6D4AFF] disabled:opacity-60"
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

  const stats = graph.stats || {};
  const flows = graph.flows || [];
  const warnings = graph.warnings || [];

  const statCards = [
    {
      label: 'Files',
      value: stats.totalFiles ?? project?.stats?.fileCount ?? 0,
      sub: `${stats.filesAnalyzed ?? 0} parsed`,
      icon: FileCode2,
      tone: 'violet',
    },
    {
      label: 'Components',
      value: stats.components ?? 0,
      sub: `${stats.pages ?? 0} routed pages`,
      icon: Boxes,
      tone: 'violet',
    },
    {
      label: 'Routes',
      value: stats.routes ?? 0,
      sub: `${stats.apiCalls ?? 0} API calls`,
      icon: Route,
      tone: 'cyan',
    },
    {
      label: 'Models',
      value: stats.models ?? 0,
      sub: `${stats.collections ?? 0} collections`,
      icon: Database,
      tone: 'cyan',
    },
    {
      label: 'Flows',
      value: stats.flows ?? flows.length,
      sub: 'deterministic traces',
      icon: GitMerge,
      tone: 'violet',
    },
    {
      label: 'Warnings',
      value: stats.warnings ?? warnings.length,
      sub: warnings.length > 0 ? 'check parse warnings' : 'clean parse',
      icon: AlertTriangle,
      tone: warnings.length > 0 ? 'amber' : 'emerald',
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Static Analysis Overview
            </h2>
            <p className="mt-0.5 font-mono text-xs text-zinc-400">
              Graph v{graph.version || 1} | analyzed in {stats.durationMs ?? 0} ms
            </p>
          </div>

          {!readOnly && onRunAnalysis && (
            <button
              type="button"
              disabled={analyzing}
              onClick={onRunAnalysis}
              className="glass-panel inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-[#7C5CFF]/50 hover:text-white disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#22D3EE] ${analyzing ? 'animate-spin' : ''}`}
              />
              {analyzing ? 'Analyzing...' : 'Re-analyze'}
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {statCards.map((card, index) => {
            const Icon = card.icon;
            const iconStyle =
              card.tone === 'cyan'
                ? 'border-[#22D3EE]/30 bg-[#22D3EE]/10 text-[#22D3EE]'
                : card.tone === 'amber'
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                  : card.tone === 'emerald'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-[#7C5CFF]/30 bg-[#7C5CFF]/15 text-[#7C5CFF]';

            return (
              <motion.div
                key={card.label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: index * 0.03 }}
                className="glass-panel rounded-2xl p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-400">
                    {card.label}
                  </span>
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border ${iconStyle}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 font-mono text-2xl font-semibold text-white">
                  {card.value}
                </p>
                <p className="mt-1 text-xs text-zinc-500">{card.sub}</p>
              </motion.div>
            );
          })}
        </div>

        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-white/8 pb-4">
            <div>
              <h3 className="text-base font-semibold text-white">
                Deterministic Flows
              </h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Matched frontend API calls traced end-to-end through routes,
                controllers, models, and collections.
              </p>
            </div>
            <span className="rounded-full border border-[#7C5CFF]/35 bg-[#7C5CFF]/15 px-3 py-1 font-mono text-xs text-zinc-200">
              {flows.length} flows
            </span>
          </div>

          {flows.length === 0 ? (
            <div className="py-10 text-center text-sm text-zinc-400">
              No matched end-to-end flows detected yet. Ensure frontend API
              calls match backend Express routes.
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-white/8">
              {flows.map((flow) => {
                const requestSteps = (flow.steps || []).filter(
                  (s) => s.direction === 'request'
                );
                const entryNode = nodeMap.get(flow.entryNodeId);

                return (
                  <li key={flow.id} className="py-4 first:pt-2 last:pb-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="rounded-lg border border-[#7C5CFF]/40 bg-[#7C5CFF]/15 px-2.5 py-1 font-mono text-xs font-medium text-white">
                          {flow.title}
                        </span>
                        {entryNode?.file && (
                          <button
                            type="button"
                            onClick={() => onOpenFileInCode(entryNode.file)}
                            className="font-mono text-xs text-zinc-400 underline decoration-white/20 underline-offset-4 transition hover:text-[#22D3EE]"
                          >
                            {entryNode.file}
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs text-zinc-400">
                          {flow.steps?.length || 0} steps (request + response)
                        </span>
                        {onPlayFlow && (
                          <button
                            type="button"
                            onClick={() => onPlayFlow(flow.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#7C5CFF]/45 bg-[#7C5CFF]/15 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-[#7C5CFF]"
                          >
                            <Play className="h-3 w-3" />
                            Play
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                      {requestSteps.map((step, idx) => {
                        const node = nodeMap.get(step.nodeId);
                        if (!node) return null;
                        return (
                          <span
                            key={`${flow.id}-${idx}-${step.nodeId}`}
                            className="inline-flex items-center gap-1.5"
                          >
                            {idx > 0 && (
                              <ArrowRight className="h-3 w-3 text-zinc-600" />
                            )}
                            <button
                              type="button"
                              disabled={!onOpenFileInCode}
                              onClick={() =>
                                node.file && onOpenFileInCode?.(node.file)
                              }
                              title={`${node.type}: ${node.file}:${node.startLine}`}
                              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/4 px-2 py-0.5 font-mono text-[11px] text-zinc-200 transition enabled:hover:border-[#7C5CFF]/50 enabled:hover:text-white disabled:cursor-default"
                            >
                              <span className="text-zinc-500">{node.type}:</span>
                              <span>{node.label}</span>
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {warnings.length > 0 && (
          <section className="glass-panel rounded-2xl border border-amber-500/25 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              <span>Parse Warnings ({warnings.length})</span>
            </div>
            <ul className="mt-3 space-y-2 text-xs">
              {warnings.map((w, idx) => (
                <li
                  key={`${w.file}-${idx}`}
                  className="rounded-xl border border-white/8 bg-white/3 px-3 py-2"
                >
                  <button
                    type="button"
                    disabled={!onOpenFileInCode}
                    onClick={() => onOpenFileInCode?.(w.file)}
                    className="font-mono font-medium text-amber-200 enabled:hover:underline disabled:cursor-default"
                  >
                    {w.file}
                  </button>
                  <p className="mt-0.5 text-zinc-400">{w.message}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
