import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { FileCode2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { NODE_TYPE_ICONS } from '../architecture/ArchitectureNode';
import { NODE_HEIGHT, NODE_TYPE_STYLES, NODE_WIDTH } from '../architecture/graphLayout';

/**
 * Custom React Flow node for API Map with pulsing red indicator on unprotected mutations.
 */
function ApiMapNode({ data }) {
  const {
    node,
    isSelected,
    isProtected,
    isUnprotectedMutation,
    reducedMotion,
  } = data;

  const palette = NODE_TYPE_STYLES[node.type] || NODE_TYPE_STYLES.route;
  const Icon = NODE_TYPE_ICONS[node.type] || FileCode2;

  return (
    <div
      style={{
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        borderColor: isSelected
          ? '#67E8F9'
          : isUnprotectedMutation
            ? '#EF4444'
            : palette.border,
        backgroundColor: isSelected
          ? 'rgba(103, 232, 249, 0.14)'
          : isUnprotectedMutation
            ? 'rgba(239, 68, 68, 0.12)'
            : 'rgba(19, 22, 24, 0.92)',
        boxShadow: isSelected
          ? '0 0 0 2px rgba(103, 232, 249, 0.45)'
          : isUnprotectedMutation
            ? '0 0 0 1px rgba(239, 68, 68, 0.45), 0 8px 20px rgba(239, 68, 68, 0.18)'
            : '0 8px 20px rgba(0, 0, 0, 0.45)',
      }}
      className="relative flex flex-col justify-between rounded-xl border px-3 py-2.5 backdrop-blur-md transition"
    >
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
          className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase"
        >
          <Icon className="h-3 w-3 shrink-0" />
          {palette.label}
        </span>

        {node.type === 'route' && isProtected && (
          <span className="inline-flex items-center gap-1 rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
            <ShieldCheck className="h-3 w-3" />
            Protected
          </span>
        )}

        {node.type === 'route' && isUnprotectedMutation && (
          <span
            title="Mutating route without auth middleware"
            className="inline-flex items-center gap-1.5 rounded border border-red-500/40 bg-red-500/15 px-1.5 py-0.5 text-[10px] font-medium text-red-300"
          >
            <span className="relative flex h-2.5 w-2.5">
              {!reducedMotion && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
              )}
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
            </span>
            <ShieldAlert className="h-3 w-3" />
          </span>
        )}
      </div>

      <div className="min-w-0">
        <p className="truncate text-xs font-semibold text-zinc-100">
          {node.label}
        </p>
        <p className="truncate font-mono text-[10px] text-zinc-400">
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

export default memo(ApiMapNode);
