import { memo } from 'react';
import { HEADER_HEIGHT } from './graphLayout';

function LaneHeaderNode({ data }) {
  return (
    <div
      style={{ width: data.width, height: data.height }}
      className="pointer-events-none rounded-2xl border border-white/6 bg-white/[0.015]"
    >
      <div
        style={{ height: HEADER_HEIGHT }}
        className="flex items-center justify-between border-b border-white/[0.08] bg-[#0D1012]/85 px-4 rounded-t-2xl"
      >
        <span className="text-xs font-semibold tracking-wide text-zinc-200 uppercase">
          {data.title}
        </span>
        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[11px] text-zinc-400">
          {data.count}
        </span>
      </div>
    </div>
  );
}

export default memo(LaneHeaderNode);
