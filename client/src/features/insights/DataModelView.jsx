import { useMemo, useRef, useState } from 'react';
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
import { Database, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import MapExportButtons from '../../components/MapExportButtons';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import ErTableNode, { ER_NODE_WIDTH, getErNodeHeight } from './ErTableNode';

const NODE_TYPES = {
  erTable: ErTableNode,
};

function DataModelInner({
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
  const [selectedModelId, setSelectedModelId] = useState('');

  const { rfNodes, rfEdges, modelCount, refCount } = useMemo(() => {
    const nodes = graph?.nodes || [];
    const edges = graph?.edges || [];
    const models = nodes.filter((n) => n.type === 'model');

    if (models.length === 0) {
      return { rfNodes: [], rfEdges: [], modelCount: 0, refCount: 0 };
    }

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const collectionByModel = new Map();
    for (const edge of edges) {
      if (edge.type === 'queries') {
        const coll = nodeMap.get(edge.to);
        if (coll) collectionByModel.set(edge.from, coll.label);
      }
    }

    const modelByName = new Map();
    for (const m of models) {
      modelByName.set(m.label, m);
      if (m.meta?.modelName) modelByName.set(m.meta.modelName, m);
    }

    const refEdges = [];
    for (const m of models) {
      for (const refItem of m.meta?.refs || []) {
        const target = modelByName.get(refItem.targetModel);
        if (!target) continue;
        refEdges.push({
          id: `er-ref:${m.id}.${refItem.field}->${target.id}`,
          source: m.id,
          target: target.id,
          field: refItem.field,
          targetName: target.label,
        });
      }
    }

    const g = new dagre.graphlib.Graph();
    g.setGraph({ rankdir: 'LR', nodesep: 55, ranksep: 120 });
    g.setDefaultEdgeLabel(() => ({}));

    for (const m of models) {
      g.setNode(m.id, {
        width: ER_NODE_WIDTH,
        height: getErNodeHeight(m.meta?.fields || []),
      });
    }
    for (const e of refEdges) {
      g.setEdge(e.source, e.target);
    }
    dagre.layout(g);

    const nextNodes = models.map((m) => {
      const pos = g.node(m.id);
      const height = getErNodeHeight(m.meta?.fields || []);
      return {
        id: m.id,
        type: 'erTable',
        position: {
          x: (pos?.x ?? 0) - ER_NODE_WIDTH / 2,
          y: (pos?.y ?? 0) - height / 2,
        },
        data: {
          model: m,
          collectionName: collectionByModel.get(m.id) || '',
          isSelected: m.id === selectedModelId,
          onOpenFile: onOpenInFiles,
        },
      };
    });

    const nextEdges = refEdges.map((re) => ({
      id: re.id,
      source: re.source,
      target: re.target,
      type: 'smoothstep',
      animated: !reducedMotion,
      label: `${re.field} -> ${re.targetName}`,
      labelStyle: {
        fill: '#E4E4E7',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 11,
      },
      labelBgStyle: {
        fill: '#0D1012',
        fillOpacity: 0.92,
      },
      labelBgPadding: [6, 3],
      labelBgBorderRadius: 6,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: '#67E8F9',
        width: 16,
        height: 16,
      },
      style: {
        stroke: '#67E8F9',
        strokeWidth: 2,
      },
    }));

    return {
      rfNodes: nextNodes,
      rfEdges: nextEdges,
      modelCount: models.length,
      refCount: refEdges.length,
    };
  }, [graph, selectedModelId, reducedMotion, onOpenInFiles]);

  if (loadingGraph) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="qdt-dark-card flex items-center gap-3 rounded-2xl px-6 py-4 text-sm text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-[#67E8F9]" />
          <span>Building data model ER diagram...</span>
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
            {graphError || 'Run static analysis to inspect Mongoose schemas and ref relations.'}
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

  if (modelCount === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="qdt-dark-card w-full max-w-md rounded-2xl p-6 text-center">
          <Database className="mx-auto h-7 w-7 text-[#FB7185]" />
          <h2 className="mt-3 text-base font-semibold text-white">
            No Mongoose schemas detected
          </h2>
          <p className="mt-1.5 text-sm text-zinc-400">
            Models created with <code className="font-mono text-zinc-200">new Schema(...)</code>{' '}
            and <code className="font-mono text-zinc-200">mongoose.model(...)</code> appear here as ER tables.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-[#0B0D0E]">
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0D1012]/95 px-4 py-2 text-xs">
        <div className="flex items-center gap-2 text-zinc-300">
          <Database className="h-4 w-4 text-[#FB7185]" />
          <span className="font-medium text-white">Mongoose ER Diagram</span>
        </div>
        <div className="flex items-center gap-3 font-mono text-zinc-400">
          <span>{modelCount} models</span>
          <span className="text-zinc-600">|</span>
          <span className="text-[#67E8F9]">{refCount} ref relations</span>
          <MapExportButtons
            getContainer={() => mapContainerRef.current}
            rfInstance={rfInstance}
            filenameBase="codeatlas-data-model"
          />
        </div>
      </div>

      <div ref={mapContainerRef} className="relative min-h-0 flex-1">
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          nodeTypes={NODE_TYPES}
          onInit={setRfInstance}
          fitView
          fitViewOptions={{ padding: 0.25 }}
          minZoom={0.2}
          maxZoom={2}
          nodesConnectable={false}
          onNodeClick={(_evt, rfNode) => setSelectedModelId(rfNode.id)}
          onPaneClick={() => setSelectedModelId('')}
          proOptions={{ hideAttribution: true }}
        >
          <Background color="rgba(255, 255, 255, 0.07)" gap={22} size={1} />
          <Controls showInteractive={false} />
          <MiniMap
            pannable
            zoomable
            nodeColor={() => '#FB7185'}
            maskColor="rgba(11, 13, 14, 0.75)"
          />
        </ReactFlow>
      </div>
    </div>
  );
}

/**
 * Phase 6b Data Model ER view.
 */
export default function DataModelView(props) {
  return (
    <ReactFlowProvider>
      <DataModelInner {...props} />
    </ReactFlowProvider>
  );
}
