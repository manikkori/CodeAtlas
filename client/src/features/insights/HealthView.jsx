import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dagre from '@dagrejs/dagre';
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Activity,
  AlertTriangle,
  Code2,
  FileWarning,
  Loader2,
  Maximize,
  RefreshCw,
  Repeat,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import MapExportButtons from '../../components/MapExportButtons';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import HealthNode from './HealthNode';
import { analyzeCodebaseHealth } from './healthAnalysis';

const NODE_TYPES = {
  healthNode: HealthNode,
};

function computeDagreLayout(files, importEdges) {
  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: 'LR',
    nodesep: 28,
    ranksep: 72,
    marginx: 24,
    marginy: 24,
  });
  g.setDefaultEdgeLabel(() => ({}));

  for (const file of files) {
    g.setNode(file.id, {
      width: file.width,
      height: file.height,
    });
  }

  for (const edge of importEdges) {
    if (g.hasNode(edge.source) && g.hasNode(edge.target)) {
      g.setEdge(edge.source, edge.target);
    }
  }

  dagre.layout(g);

  return files.map((file) => {
    const pos = g.node(file.id);
    return {
      ...file,
      position: {
        x: (pos?.x || 0) - file.width / 2,
        y: (pos?.y || 0) - file.height / 2,
      },
    };
  });
}

function HealthInner({
  graph,
  loadingGraph,
  graphError,
  analyzing,
  onRunAnalysis,
  onOpenInFiles,
}) {
  const reducedMotion = useReducedMotion();
  const mapContainerRef = useRef(null);
  const [rfInstance, setRfInstance] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'cycles' | 'unused' | 'complex'
  const [selectedFileId, setSelectedFileId] = useState('');
  const [selectedCycleId, setSelectedCycleId] = useState('');

  const health = useMemo(() => analyzeCodebaseHealth(graph), [graph]);

  const visibleFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return health.files.filter((file) => {
      if (filterMode === 'cycles' && !file.inCycle) return false;
      if (filterMode === 'unused' && !file.isUnused) return false;
      if (filterMode === 'complex' && file.complexity < 6) return false;
      if (!q) return true;
      return (
        file.file.toLowerCase().includes(q) ||
        file.label.toLowerCase().includes(q)
      );
    });
  }, [health.files, filterMode, searchQuery]);

  const visibleFileIds = useMemo(
    () => new Set(visibleFiles.map((f) => f.id)),
    [visibleFiles]
  );

  const visibleEdges = useMemo(
    () =>
      health.importEdges.filter(
        (e) => visibleFileIds.has(e.source) && visibleFileIds.has(e.target)
      ),
    [health.importEdges, visibleFileIds]
  );

  const positionedFiles = useMemo(
    () => computeDagreLayout(visibleFiles, visibleEdges),
    [visibleFiles, visibleEdges]
  );

  const activeCycle = useMemo(
    () => health.cycles.find((c) => c.id === selectedCycleId) || null,
    [health.cycles, selectedCycleId]
  );

  const activeHighlightNodeIds = useMemo(() => {
    if (activeCycle) {
      return new Set(activeCycle.nodeIds);
    }
    if (!selectedFileId) return null;
    const set = new Set([selectedFileId]);
    for (const edge of visibleEdges) {
      if (edge.source === selectedFileId) set.add(edge.target);
      if (edge.target === selectedFileId) set.add(edge.source);
    }
    return set;
  }, [activeCycle, selectedFileId, visibleEdges]);

  const rfNodes = useMemo(
    () =>
      positionedFiles.map((file) => {
        const hasHighlight = activeHighlightNodeIds !== null;
        const focused =
          file.id === selectedFileId ||
          Boolean(activeCycle && activeCycle.nodeIds.includes(file.id));
        const dimmed = hasHighlight && !activeHighlightNodeIds.has(file.id);

        return {
          id: file.id,
          type: 'healthNode',
          position: file.position,
          width: file.width,
          height: file.height,
          data: {
            ...file,
            focused,
            dimmed,
          },
        };
      }),
    [positionedFiles, activeHighlightNodeIds, selectedFileId, activeCycle]
  );

  const rfEdges = useMemo(
    () =>
      visibleEdges.map((edge) => {
        const isCycleFocus = Boolean(
          activeCycle && activeCycle.edgeIds.includes(edge.id)
        );
        const touchesSelected =
          Boolean(selectedFileId) &&
          (edge.source === selectedFileId || edge.target === selectedFileId);
        const hasHighlight = activeHighlightNodeIds !== null;
        const isHighlighted = isCycleFocus || touchesSelected;

        let stroke = 'rgba(148, 163, 184, 0.35)';
        let strokeWidth = 1.3;
        if (edge.isCyclic) {
          stroke = '#EF4444';
          strokeWidth = 2.2;
        } else if (touchesSelected) {
          stroke = '#67E8F9';
          strokeWidth = 2;
        }

        const opacity = hasHighlight && !isHighlighted && !(edge.isCyclic && activeCycle && activeCycle.edgeIds.includes(edge.id))
          ? 0.14
          : edge.isCyclic || touchesSelected
            ? 0.95
            : 0.65;

        return {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: 'smoothstep',
          animated: (edge.isCyclic || isCycleFocus) && !reducedMotion,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 14,
            height: 14,
            color: stroke,
          },
          style: {
            stroke,
            strokeWidth,
            opacity,
          },
        };
      }),
    [visibleEdges, activeCycle, selectedFileId, activeHighlightNodeIds, reducedMotion]
  );

  const selectedFile = useMemo(
    () => health.files.find((f) => f.id === selectedFileId) || null,
    [health.files, selectedFileId]
  );

  const fitNodes = useCallback(
    (nodeIds = null) => {
      if (!rfInstance) return;
      const duration = reducedMotion ? 0 : 340;
      if (Array.isArray(nodeIds) && nodeIds.length > 0) {
        const targets = nodeIds
          .filter((id) => visibleFileIds.has(id))
          .map((id) => ({ id }));
        if (targets.length > 0) {
          rfInstance.fitView({
            nodes: targets,
            padding: 0.35,
            duration,
            maxZoom: 1.25,
          });
          return;
        }
      }
      rfInstance.fitView({ padding: 0.18, duration });
    },
    [rfInstance, visibleFileIds, reducedMotion]
  );

  useEffect(() => {
    const t = setTimeout(() => fitNodes(), 50);
    return () => clearTimeout(t);
  }, [filterMode, graph, fitNodes]);

  const handleFocusFile = (fileId) => {
    setSelectedCycleId('');
    setSelectedFileId(fileId);
    if (!visibleFileIds.has(fileId)) {
      setFilterMode('all');
      setSearchQuery('');
      setTimeout(() => fitNodes([fileId]), 80);
    } else {
      setTimeout(() => fitNodes([fileId]), 30);
    }
  };

  const handleFocusCycle = (cycle) => {
    setSelectedFileId('');
    setSelectedCycleId((prev) => (prev === cycle.id ? '' : cycle.id));
    if (filterMode === 'unused') {
      setFilterMode('all');
      setTimeout(() => fitNodes(cycle.nodeIds), 80);
    } else {
      setTimeout(() => fitNodes(cycle.nodeIds), 30);
    }
  };

  if (loadingGraph) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="qdt-dark-card flex items-center gap-3 rounded-2xl px-6 py-4 text-sm text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-[#67E8F9]" />
          <span>Analyzing codebase health...</span>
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
            {graphError ||
              'Run analysis to inspect file complexity, circular imports, and unused modules.'}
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
            Run analysis
          </button>
        </div>
      </div>
    );
  }

  if (health.files.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="qdt-dark-card w-full max-w-md rounded-2xl p-6 text-center">
          <Activity className="mx-auto h-7 w-7 text-[#67E8F9]" />
          <h2 className="mt-3 text-base font-semibold text-white">
            No analyzed files found
          </h2>
          <p className="mt-1.5 text-sm text-zinc-400">
            This project graph does not contain any JS/TS file nodes yet.
          </p>
        </div>
      </div>
    );
  }

  const maxLoc = Math.max(health.summary.maxLoc, 1);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
      {/* Dependency Graph Canvas */}
      <div className="relative flex min-h-[270px] flex-1 flex-col bg-[#0B0D0E] lg:min-h-0">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0D1012]/95 px-4 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `All (${health.summary.totalFiles})` },
              {
                id: 'cycles',
                label: `Cycles (${health.cycleNodeIds.size})`,
                alert: health.cycles.length > 0,
              },
              {
                id: 'unused',
                label: `Unused (${health.summary.unusedCount})`,
              },
              {
                id: 'complex',
                label: 'Complex (C>=6)',
              },
            ].map((pill) => {
              const active = filterMode === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => {
                    setFilterMode(pill.id);
                    setSelectedCycleId('');
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? pill.alert
                        ? 'border border-red-500/45 bg-red-500/20 text-red-200'
                        : 'border border-[#67E8F9]/50 bg-[#67E8F9]/15 text-[#67E8F9]'
                      : 'border border-white/8 bg-white/4 text-zinc-400 hover:bg-white/8 hover:text-zinc-200'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter file..."
                className="w-40 rounded-lg border border-white/10 bg-[#0B0D0E] py-1 pl-7 pr-2.5 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#67E8F9] focus:outline-none"
              />
            </div>

            {(selectedFileId || selectedCycleId) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedFileId('');
                  setSelectedCycleId('');
                  setTimeout(() => fitNodes(), 30);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-zinc-300 transition hover:bg-white/10"
              >
                <X className="h-3 w-3" />
                Clear focus
              </button>
            )}

            <MapExportButtons
              getContainer={() => mapContainerRef.current}
              rfInstance={rfInstance}
              filenameBase="codeatlas-health"
            />

            <button
              type="button"
              onClick={() => fitNodes()}
              title="Fit dependency graph"
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-zinc-300 transition hover:bg-white/10"
            >
              <Maximize className="h-3.5 w-3.5" />
              Fit
            </button>
          </div>
        </div>

        {/* Graph */}
        <div ref={mapContainerRef} className="relative min-h-0 flex-1">
          {rfNodes.length === 0 ? (
            <div className="flex h-full items-center justify-center p-6">
              <div className="qdt-dark-card rounded-2xl px-6 py-5 text-center">
                <p className="text-sm font-medium text-zinc-200">
                  No files match the current filter
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('all');
                    setSearchQuery('');
                  }}
                  className="mt-3 rounded-lg bg-[#67E8F9]/15 px-3 py-1.5 text-xs font-medium text-[#67E8F9] hover:bg-[#67E8F9]/25"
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
              onNodeClick={(_, node) => {
                setSelectedCycleId('');
                setSelectedFileId((prev) => (prev === node.id ? '' : node.id));
              }}
              onPaneClick={() => {
                setSelectedFileId('');
                setSelectedCycleId('');
              }}
              minZoom={0.2}
              maxZoom={2}
              fitView
              proOptions={{ hideAttribution: true }}
            >
              <Background color="rgba(255,255,255,0.06)" gap={20} size={1} />
              <Controls position="bottom-right" showInteractive={false} />
              <MiniMap
                position="bottom-left"
                nodeColor={(n) =>
                  n.data?.inCycle
                    ? '#EF4444'
                    : n.data?.tier?.color || '#67E8F9'
                }
                maskColor="rgba(11, 13, 14, 0.75)"
              />
            </ReactFlow>
          )}

          {/* Legend overlay */}
          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[#0D1012]/90 px-3 py-1.5 text-[11px] text-zinc-300 backdrop-blur-md">
            <span className="font-medium text-zinc-400">Size = LOC</span>
            <span className="text-zinc-600">|</span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              C&lt;=5
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              6-14
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-orange-400" />
              15-24
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-red-400" />
              25+ / Cycle
            </span>
          </div>

          {/* Selected File Floating Card */}
          {selectedFile && (
            <div className="qdt-dark-card absolute bottom-3 left-1/2 z-10 flex w-[min(92%,460px)] -translate-x-1/2 items-center justify-between gap-3 rounded-xl px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-mono text-xs font-semibold text-white">
                  {selectedFile.file}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                  {selectedFile.loc} LOC | Complexity{' '}
                  {selectedFile.isComplexityEstimated ? '~' : ''}
                  {selectedFile.complexity} ({selectedFile.tier.label}) |{' '}
                  {selectedFile.inDegree} in / {selectedFile.outDegree} out
                </p>
              </div>
              {onOpenInFiles && (
                <button
                  type="button"
                  onClick={() => onOpenInFiles(selectedFile.file, 1)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#101213] transition hover:bg-[#67E8F9]"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Open file
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Diagnostics Panel */}
      <aside className="flex max-h-[46vh] w-full shrink-0 flex-col border-t border-white/[0.08] bg-[#0B0D0F] lg:max-h-none lg:w-96 lg:border-l lg:border-t-0">
        {/* Metrics Header */}
        <div className="border-b border-white/[0.08] px-4 py-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Activity className="h-4 w-4 text-[#67E8F9]" />
              Codebase Health
            </h2>
            {health.hasEstimatedComplexity && (
              <span className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                ~est complexity
              </span>
            )}
          </div>

          <div className="mt-3 grid grid-cols-4 gap-2">
            <div className="rounded-xl border border-white/8 bg-white/4 px-2.5 py-2">
              <p className="font-mono text-[10px] uppercase text-zinc-500">Files</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-white">
                {health.summary.totalFiles}
              </p>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/4 px-2.5 py-2">
              <p className="font-mono text-[10px] uppercase text-zinc-500">Avg C</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[#67E8F9]">
                {health.summary.avgComplexity}
              </p>
            </div>
            <div
              className={`rounded-xl border px-2.5 py-2 ${
                health.summary.cycleCount > 0
                  ? 'border-red-500/35 bg-red-500/10'
                  : 'border-white/8 bg-white/4'
              }`}
            >
              <p className="font-mono text-[10px] uppercase text-zinc-400">Cycles</p>
              <p
                className={`mt-0.5 font-mono text-sm font-semibold ${
                  health.summary.cycleCount > 0 ? 'text-red-300' : 'text-emerald-300'
                }`}
              >
                {health.summary.cycleCount}
              </p>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/4 px-2.5 py-2">
              <p className="font-mono text-[10px] uppercase text-zinc-500">Unused</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-amber-300">
                {health.summary.unusedCount}
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Breakdown */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
          {/* Section 1: Circular Imports */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                <Repeat className="h-3.5 w-3.5 text-red-400" />
                Circular imports
              </h3>
              <span className="font-mono text-xs text-zinc-500">
                {health.cycles.length}
              </span>
            </div>

            {health.cycles.length === 0 ? (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3 py-2.5 text-xs text-emerald-300">
                No circular import loops detected across {health.summary.totalFiles} files.
              </div>
            ) : (
              <div className="space-y-2">
                {health.cycles.map((cycle, idx) => {
                  const isFocused = selectedCycleId === cycle.id;
                  return (
                    <div
                      key={cycle.id}
                      className={`rounded-xl border p-3 transition ${
                        isFocused
                          ? 'border-red-400/60 bg-red-500/15'
                          : 'border-red-500/30 bg-red-500/8 hover:border-red-400/45'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-red-200">
                          Cycle #{idx + 1} ({cycle.files.length} files)
                        </span>
                        <button
                          type="button"
                          onClick={() => handleFocusCycle(cycle)}
                          className="rounded-md border border-red-400/35 bg-red-500/20 px-2 py-0.5 text-[11px] font-medium text-red-200 hover:bg-red-500/30"
                        >
                          {isFocused ? 'Unfocus' : 'Focus cycle'}
                        </button>
                      </div>
                      <p className="mt-1.5 break-all font-mono text-[11px] leading-relaxed text-zinc-300">
                        {cycle.loopPath.join(' -> ')}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {cycle.files.map((filePath) => (
                          <button
                            key={filePath}
                            type="button"
                            disabled={!onOpenInFiles}
                            onClick={() => onOpenInFiles?.(filePath, 1)}
                            className="rounded border border-white/10 bg-black/25 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300 enabled:hover:border-[#67E8F9]/50 enabled:hover:text-white disabled:cursor-default"
                          >
                            {filePath.split('/').pop()}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 2: Unused Files */}
          <section>
            <div className="mb-1 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                <FileWarning className="h-3.5 w-3.5 text-amber-400" />
                Potentially unused files
              </h3>
              <span className="font-mono text-xs text-zinc-500">
                {health.unusedFiles.length}
              </span>
            </div>
            <p className="mb-2 text-[11px] text-zinc-500">
              Files with 0 inbound imports, excluding entry points, pages, routes, tests, and configs.
            </p>

            {health.unusedFiles.length === 0 ? (
              <div className="rounded-xl border border-white/8 bg-white/4 px-3 py-2.5 text-xs text-zinc-400">
                All non-entry files are imported by at least one module.
              </div>
            ) : (
              <div className="space-y-1.5">
                {health.unusedFiles.map((file) => (
                  <div
                    key={file.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                      selectedFileId === file.id
                        ? 'border-[#67E8F9]/50 bg-[#67E8F9]/10'
                        : 'border-white/8 bg-white/4 hover:border-white/15'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleFocusFile(file.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate font-mono text-xs text-zinc-200">
                        {file.file}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                        {file.loc} LOC | C:{file.complexity}
                      </p>
                    </button>
                    {onOpenInFiles && (
                      <button
                        type="button"
                        onClick={() => onOpenInFiles(file.file, 1)}
                        title="Open in code viewer"
                        className="shrink-0 rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-300 hover:border-[#67E8F9]/50 hover:text-white"
                      >
                        <Code2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Section 3: Largest Files */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                <AlertTriangle className="h-3.5 w-3.5 text-[#67E8F9]" />
                Largest files
              </h3>
              <span className="font-mono text-[11px] text-zinc-500">
                Top {Math.min(health.largestFiles.length, 10)}
              </span>
            </div>

            <div className="space-y-2">
              {health.largestFiles.slice(0, 10).map((file, idx) => {
                const widthPct = Math.max(8, Math.round((file.loc / maxLoc) * 100));
                return (
                  <div
                    key={file.id}
                    className={`rounded-xl border px-3 py-2 transition ${
                      selectedFileId === file.id
                        ? 'border-[#67E8F9]/50 bg-[#67E8F9]/10'
                        : 'border-white/8 bg-white/4 hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleFocusFile(file.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span className="font-mono text-[10px] text-zinc-500">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="truncate font-mono text-xs text-zinc-200">
                          {file.file}
                        </span>
                      </button>
                      {onOpenInFiles && (
                        <button
                          type="button"
                          onClick={() => onOpenInFiles(file.file, 1)}
                          title="Open in code viewer"
                          className="shrink-0 rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                        >
                          <Code2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/8">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: file.tier.color,
                          }}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-zinc-300">
                        {file.loc} LOC
                      </span>
                      <span
                        className="rounded px-1 py-0.5 font-mono text-[10px] font-medium"
                        style={{
                          color: file.tier.text,
                          backgroundColor: file.tier.bg,
                        }}
                      >
                        {file.isComplexityEstimated ? '~' : ''}C:{file.complexity}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}

export default function HealthView(props) {
  return (
    <ReactFlowProvider>
      <HealthInner {...props} />
    </ReactFlowProvider>
  );
}
