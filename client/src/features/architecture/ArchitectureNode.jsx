import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { motion } from 'framer-motion';
import {
  AppWindow,
  Boxes,
  Cpu,
  Database,
  FileCode2,
  Route,
  Send,
  Shield,
  Table2,
} from 'lucide-react';
import { NODE_HEIGHT, NODE_TYPE_STYLES, NODE_WIDTH } from './graphLayout';

export const NODE_TYPE_ICONS = {
  page: AppWindow,
  component: Boxes,
  api_call: Send,
  route: Route,
  middleware: Shield,
  controller: Cpu,
  model: Database,
  collection: Table2,
  file: FileCode2,
};

function ArchitectureNode({ data }) {
  const {
    node,
    isSelected,
    isDimmed,
    isMatch,
    isFlowActive,
    isFlowVisited,
    isFlowDimmed,
    flowDirection,
    reducedMotion,
  } = data;

  const palette = NODE_TYPE_STYLES[node.type] || NODE_TYPE_STYLES.file;
  const Icon = NODE_TYPE_ICONS[node.type] || FileCode2;

  const activeAccent = flowDirection === 'response' ? '#34D399' : '#67E8F9';
  const effectiveDimmed = isDimmed || isFlowDimmed;

  const borderColor = isFlowActive
    ? activeAccent
    : isSelected
      ? '#67E8F9'
      : isMatch
        ? '#34D399'
        : isFlowVisited
          ? flowDirection === 'response'
            ? 'rgba(52, 211, 153, 0.55)'
            : 'rgba(103, 232, 249, 0.55)'
          : palette.border;

  const boxShadow = isFlowActive
    ? flowDirection === 'response'
      ? '0 0 0 2px rgba(52, 211, 153, 0.55), 0 0 28px rgba(52, 211, 153, 0.32)'
      : '0 0 0 2px rgba(103, 232, 249, 0.55), 0 0 28px rgba(103, 232, 249, 0.34)'
    : isSelected
      ? '0 0 0 2px rgba(103, 232, 249, 0.45), 0 12px 30px rgba(103, 232, 249, 0.24)'
      : isMatch
        ? '0 0 0 2px rgba(52, 211, 153, 0.45), 0 8px 20px rgba(52, 211, 153, 0.18)'
        : '0 8px 20px rgba(0, 0, 0, 0.45)';

  return (
    <div
      style={{
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        borderColor,
        backgroundColor: isFlowActive
          ? flowDirection === 'response'
            ? 'rgba(52, 211, 153, 0.14)'
            : 'rgba(103, 232, 249, 0.16)'
          : isSelected
            ? 'rgba(103, 232, 249, 0.14)'
            : 'rgba(19, 22, 24, 0.9)',
        boxShadow,
        opacity: effectiveDimmed ? 0.18 : 1,
      }}
      className="group relative flex flex-col justify-between rounded-xl border px-3 py-2.5 backdrop-blur-md transition-all duration-150"
    >
      {isFlowActive && !reducedMotion && (
        <motion.span
          aria-hidden="true"
          style={{ borderColor: activeAccent }}
          initial={{ scale: 0.98, opacity: 0.85 }}
          animate={{ scale: [0.98, 1.09, 1.18], opacity: [0.85, 0.35, 0] }}
          transition={{ duration: 1.35, repeat: Infinity, ease: 'easeOut' }}
          className="pointer-events-none absolute -inset-1.5 rounded-2xl border-2"
        />
      )}

      {isFlowActive && reducedMotion && (
        <span
          aria-hidden="true"
          style={{ borderColor: activeAccent }}
          className="pointer-events-none absolute -inset-1 rounded-2xl border-2 opacity-80"
        />
      )}

      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-0 !bg-transparent"
      />

      <div className="flex items-center justify-between gap-2">
        <span
          style={{
            backgroundColor: palette.bg,
            color: palette.text,
            borderColor: palette.border,
          }}
          className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase"
        >
          <Icon className="h-3 w-3 shrink-0" />
          {palette.label}
        </span>

        <div className="flex items-center gap-1.5">
          {node.meta?.routePath && (
            <span className="max-w-[85px] truncate font-mono text-[10px] text-[#67E8F9]">
              {node.meta.routePath}
            </span>
          )}
          {node.meta?.unmatched && (
            <span className="rounded bg-amber-500/20 px-1 py-0.5 font-mono text-[9px] text-amber-300">
              unmatched
            </span>
          )}
        </div>
      </div>

      <div className="min-w-0">
        <p className="truncate text-xs font-semibold text-zinc-100">
          {node.label}
        </p>
        <p
          title={`${node.file}:${node.startLine}`}
          className="truncate font-mono text-[10px] text-zinc-400"
        >
          {node.file}:{node.startLine}
        </p>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-0 !bg-transparent"
      />
    </div>
  );
}

export default memo(ArchitectureNode);
