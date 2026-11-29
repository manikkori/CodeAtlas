import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { Maximize2, Layers } from 'lucide-react';
import { NODE_HEIGHT, NODE_WIDTH } from './graphLayout';

function ClusterNode({ data }) {
  return (
    <div
      style={{
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        opacity: data.isDimmed ? 0.22 : 1,
      }}
      className="flex cursor-pointer flex-col justify-between rounded-xl border border-dashed border-[#7C5CFF]/50 bg-[#7C5CFF]/10 px-3 py-2.5 backdrop-blur-md transition hover:border-[#7C5CFF] hover:bg-[#7C5CFF]/20"
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-0 !bg-transparent"
      />

      <div className="flex items-center justify-between text-[10px] font-medium text-[#C4B5FD]">
        <span className="inline-flex items-center gap-1 uppercase">
          <Layers className="h-3 w-3" />
          Cluster ({data.count})
        </span>
        <span className="inline-flex items-center gap-1 text-[#22D3EE]">
          <Maximize2 className="h-3 w-3" />
          Expand
        </span>
      </div>

      <p className="truncate font-mono text-xs font-medium text-white">
        {data.file}
      </p>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-0 !bg-transparent"
      />
    </div>
  );
}

export default memo(ClusterNode);
