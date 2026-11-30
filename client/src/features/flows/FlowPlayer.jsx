import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Maximize } from 'lucide-react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import ArchitectureNode from '../architecture/ArchitectureNode';
import ClusterNode from '../architecture/ClusterNode';
import {
  buildClusteredSubgraph,
  computeLaneLayout,
  EDGE_TYPE_STYLES,
  NODE_TYPE_STYLES,
} from '../architecture/graphLayout';
import LaneHeaderNode from '../architecture/LaneHeaderNode';
import AnimatedFlowEdge from './AnimatedFlowEdge';
import FlowControlsBar from './FlowControlsBar';
import FlowStepPanel from './FlowStepPanel';

const NODE_TYPES = {
  architectureNode: ArchitectureNode,
  laneHeader: LaneHeaderNode,
  clusterNode: ClusterNode,
};

const EDGE_TYPES = {
  flowEdge: AnimatedFlowEdge,
};

const BASE_STEP_DURATION_MS = 1600;

function FlowPlayerInner({
  graph,
  playableFlow,
  autoPlay = false,
  requestedStep = null,
  showCode = true,
  fileCache,
  loadingPaths,
  errorPaths,
  onLoadFile,
  onOpenInFiles,
}) {
  const reducedMotion = useReducedMotion();
  const [rfInstance, setRfInstance] = useState(null);

  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);

  const steps = playableFlow?.steps || [];
  const totalSteps = steps.length;
  const activeStep = steps[stepIndex] || null;

  // Reset step state when active flow changes
  useEffect(() => {
    setStepIndex(0);
    setIsPlaying(Boolean(autoPlay && totalSteps > 1));
  }, [playableFlow?.id, autoPlay, totalSteps]);

  // Allow parent callers (e.g., citation chips in AskView) to jump to a step
  useEffect(() => {
    if (
      requestedStep &&
      typeof requestedStep.index === 'number' &&
      requestedStep.index >= 0 &&
      requestedStep.index < totalSteps
    ) {
      setIsPlaying(false);
      setStepIndex(requestedStep.index);
    }
  }, [requestedStep, totalSteps]);

  const stepDurationMs = Math.round(BASE_STEP_DURATION_MS / speed);
  const packetDurationMs = reducedMotion
    ? 0
    : Math.max(260, Math.round(stepDurationMs * 0.62));

  // Playback timer
  useEffect(() => {
    if (!isPlaying || totalSteps <= 1) return undefined;

    const timer = setTimeout(() => {
      setStepIndex((prev) => {
        if (prev < totalSteps - 1) {
          return prev + 1;
        }
        if (loop) {
          return 0;
        }
        setIsPlaying(false);
        return prev;
      });
    }, stepDurationMs);

    return () => clearTimeout(timer);
  }, [isPlaying, stepIndex, totalSteps, loop, stepDurationMs]);

  const handlePrev = useCallback(() => {
    if (totalSteps === 0) return;
    setIsPlaying(false);
    setStepIndex((prev) => {
      if (prev > 0) return prev - 1;
      return loop ? totalSteps - 1 : 0;
    });
  }, [totalSteps, loop]);

  const handleNext = useCallback(() => {
    if (totalSteps === 0) return;
    setIsPlaying(false);
    setStepIndex((prev) => {
      if (prev < totalSteps - 1) return prev + 1;
      return loop ? 0 : totalSteps - 1;
    });
  }, [totalSteps, loop]);

  const handleTogglePlay = useCallback(() => {
    if (totalSteps <= 1) return;
    if (!isPlaying && stepIndex >= totalSteps - 1) {
      setStepIndex(0);
    }
    setIsPlaying((prev) => !prev);
  }, [totalSteps, isPlaying, stepIndex]);

  const handleScrub = useCallback(
    (nextIndex) => {
      if (totalSteps === 0) return;
      const clamped = Math.max(0, Math.min(nextIndex, totalSteps - 1));
      setStepIndex(clamped);
    },
    [totalSteps]
  );

  // Keyboard shortcuts: Space (play/pause), ArrowLeft (prev), ArrowRight (next)
  useEffect(() => {
    function onKeyDown(e) {
      const target = e.target;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable ||
        target?.closest?.('.monaco-editor')
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handlePrev, handleNext]);

  const flowNodeIds = useMemo(
    () => new Set(steps.map((s) => s.nodeId)),
    [steps]
  );

  const flowEdgeIds = useMemo(
    () => new Set(steps.map((s) => s.edgeId).filter(Boolean)),
    [steps]
  );

  const subgraph = useMemo(() => {
    if (!graph) return { nodes: [], edges: [] };
    return buildClusteredSubgraph(graph.nodes, graph.edges, {
      showFiles: false,
      pinnedNodeIds: flowNodeIds,
    });
  }, [graph, flowNodeIds]);

  const layout = useMemo(
    () => computeLaneLayout(subgraph.nodes, subgraph.edges),
    [subgraph.nodes, subgraph.edges]
  );

  // Fit flow nodes in view whenever selected flow or instance changes
  const fitFlowView = useCallback(() => {
    if (!rfInstance || layout.baseNodes.length === 0) return;
    const targets = layout.baseNodes
      .filter((n) => flowNodeIds.has(n.id))
      .map((n) => ({ id: n.id }));
    if (targets.length > 0) {
      rfInstance.fitView({
        nodes: targets,
        padding: 0.25,
        duration: reducedMotion ? 0 : 400,
        maxZoom: 1.15,
      });
    } else {
      rfInstance.fitView({ padding: 0.18, duration: reducedMotion ? 0 : 350 });
    }
  }, [rfInstance, layout.baseNodes, flowNodeIds, reducedMotion]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fitFlowView();
    }, 40);
    return () => clearTimeout(timer);
  }, [playableFlow?.id, fitFlowView]);

  const { visitedNodeDirection, traversedEdgeDirection } = useMemo(() => {
    const nodeDir = new Map();
    const edgeDir = new Map();
    for (let i = 0; i <= stepIndex && i < steps.length; i += 1) {
      const s = steps[i];
      nodeDir.set(s.nodeId, s.direction);
      if (s.edgeId) {
        edgeDir.set(s.edgeId, s.direction);
      }
    }
    return {
      visitedNodeDirection: nodeDir,
      traversedEdgeDirection: edgeDir,
    };
  }, [steps, stepIndex]);

  const { rfNodes, rfEdges } = useMemo(() => {
    const hasActiveFlow = Boolean(playableFlow && steps.length > 0);
    const activeNodeId = activeStep?.nodeId || null;
    const activeEdgeId = activeStep?.edgeId || null;
    const activeDirection = activeStep?.direction || 'request';

    const nextNodes = layout.baseNodes.map((item) => {
      if (item.type === 'laneHeader') return item;
      if (!hasActiveFlow) return item;

      const inFlow = flowNodeIds.has(item.id);
      if (item.type === 'clusterNode') {
        return {
          ...item,
          data: { ...item.data, isDimmed: true },
        };
      }

      const isActive = item.id === activeNodeId;
      const isVisited = visitedNodeDirection.has(item.id);
      const nodeDir = isActive
        ? activeDirection
        : visitedNodeDirection.get(item.id) || 'request';

      return {
        ...item,
        selected: isActive,
        data: {
          ...item.data,
          isFlowActive: isActive,
          isFlowVisited: isVisited,
          isFlowDimmed: !inFlow,
          flowDirection: nodeDir,
          reducedMotion,
        },
      };
    });

    const nextEdges = layout.baseEdges.map((edge) => {
      const styleCfg = EDGE_TYPE_STYLES[edge.type] || EDGE_TYPE_STYLES.imports;
      const isInFlow = !hasActiveFlow || flowEdgeIds.has(edge.id);
      const isActiveTransition = hasActiveFlow && edge.id === activeEdgeId;
      const isTraversed = hasActiveFlow && traversedEdgeDirection.has(edge.id);
      const lastDirection = traversedEdgeDirection.get(edge.id) || 'request';

      return {
        id: edge.id,
        source: edge.from,
        target: edge.to,
        type: 'flowEdge',
        zIndex: isActiveTransition ? 30 : isInFlow ? 10 : 0,
        markerEnd: {
          type: 'arrowclosed',
          width: 14,
          height: 14,
          color: isActiveTransition
            ? activeDirection === 'response'
              ? '#34D399'
              : '#67E8F9'
            : isInFlow
              ? styleCfg.stroke
              : '#3F3F46',
        },
        style: {
          stroke: isInFlow ? styleCfg.stroke : '#52525B',
          strokeWidth: isInFlow ? styleCfg.strokeWidth : 1,
          strokeDasharray: styleCfg.strokeDasharray,
          opacity: hasActiveFlow ? (isInFlow ? 0.35 : 0.08) : 0.7,
        },
        data: {
          edgeType: edge.type,
          isInFlow,
          isTraversed,
          isActiveTransition,
          activeDirection,
          lastDirection,
          packetDurationMs,
          reducedMotion,
          isPlaying,
          stepKey: `${playableFlow?.id || 'none'}:${stepIndex}`,
        },
      };
    });

    return { rfNodes: nextNodes, rfEdges: nextEdges };
  }, [
    layout,
    playableFlow,
    steps.length,
    activeStep,
    flowNodeIds,
    flowEdgeIds,
    visitedNodeDirection,
    traversedEdgeDirection,
    reducedMotion,
    packetDurationMs,
    isPlaying,
    stepIndex,
  ]);

  function handleNodeClick(_evt, rfNode) {
    if (!playableFlow || rfNode.type !== 'architectureNode') return;
    const targetIdx = steps.findIndex((s) => s.nodeId === rfNode.id);
    if (targetIdx !== -1) {
      setIsPlaying(false);
      setStepIndex(targetIdx);
    }
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#101213] lg:flex-row">
      <div className="relative min-h-[260px] min-w-0 flex-1 lg:min-h-0">
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          onInit={setRfInstance}
          fitView
          fitViewOptions={{ padding: 0.22 }}
          minZoom={0.12}
          maxZoom={2}
          onlyRenderVisibleElements
          nodesDraggable={false}
          nodesConnectable={false}
          onNodeClick={handleNodeClick}
          proOptions={{ hideAttribution: true }}
        >
          <Background color="rgba(255, 255, 255, 0.07)" gap={22} size={1} />
          <Controls showInteractive={false} />
          <MiniMap
            pannable
            zoomable
            nodeColor={(rfNode) => {
              if (rfNode.type === 'laneHeader') return 'transparent';
              if (rfNode.data?.isFlowActive) {
                return rfNode.data.flowDirection === 'response'
                  ? '#34D399'
                  : '#67E8F9';
              }
              if (rfNode.data?.isFlowDimmed) return 'rgba(113,113,122,0.25)';
              const type = rfNode.data?.node?.type;
              return NODE_TYPE_STYLES[type]?.color || '#64748B';
            }}
            maskColor="rgba(11, 13, 14, 0.75)"
          />
        </ReactFlow>

        {playableFlow && (
          <div className="glass-panel pointer-events-auto absolute top-3 left-3 flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs">
            <span className="font-mono font-semibold text-white">
              {playableFlow.title}
            </span>
            <span className="hidden items-center gap-2 text-[11px] text-zinc-400 sm:inline-flex">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#67E8F9]" />
                Request
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#34D399]" />
                Response
              </span>
            </span>
            <button
              type="button"
              onClick={fitFlowView}
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-zinc-300 transition hover:border-[#67E8F9]/50 hover:text-white"
            >
              <Maximize className="h-3 w-3 text-[#67E8F9]" />
              Fit flow
            </button>
          </div>
        )}

        {playableFlow && (
          <div className="pointer-events-none absolute inset-x-4 bottom-4 z-20 flex justify-center">
            <div className="pointer-events-auto w-full max-w-2xl">
              <FlowControlsBar
                steps={steps}
                stepIndex={stepIndex}
                isPlaying={isPlaying}
                speed={speed}
                loop={loop}
                onTogglePlay={handleTogglePlay}
                onPrev={handlePrev}
                onNext={handleNext}
                onScrub={handleScrub}
                onSpeedChange={setSpeed}
                onToggleLoop={() => setLoop((v) => !v)}
              />
            </div>
          </div>
        )}
      </div>

      <FlowStepPanel
        playableFlow={playableFlow}
        stepIndex={stepIndex}
        showCode={showCode}
        fileCache={fileCache}
        loadingPaths={loadingPaths}
        errorPaths={errorPaths}
        onLoadFile={onLoadFile}
        onSelectStep={(idx) => {
          setIsPlaying(false);
          handleScrub(idx);
        }}
        onOpenInFiles={onOpenInFiles}
      />
    </div>
  );
}

/**
 * Reusable interactive flow player for deterministic flows and storyboards.
 */
export default function FlowPlayer(props) {
  return (
    <ReactFlowProvider>
      <FlowPlayerInner {...props} />
    </ReactFlowProvider>
  );
}
