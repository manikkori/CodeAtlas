import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { motion } from 'framer-motion';
import { FileCode2 } from 'lucide-react';
import { NODE_TYPE_ICONS } from '../architecture/ArchitectureNode';
import { NODE_HEIGHT, NODE_TYPE_STYLES, NODE_WIDTH } from '../architecture/graphLayout';

function getBlastColors(distance) {
  if (distance === 0) {
    return {
      border: '#EF4444',
      bg: 'rgba(239, 68, 68, 0.22)',
      glow: '0 0 0 2px rgba(239, 68, 68, 0.55), 0 0 28px rgba(239, 68, 68, 0.35)',
      badgeBg: 'rgba(239, 68, 68, 0.25)',
      badgeText: '#FCA5A5',
      label: 'Origin',
    };
  }
  if (distance === 1) {
    return {
      border: '#F43F5E',
      bg: 'rgba(244, 63, 94, 0.16)',
      glow: '0 0 0 1px rgba(244, 63, 94, 0.45), 0 8px 22px rgba(244, 63, 94, 0.22)',
      badgeBg: 'rgba(244, 63, 94, 0.2)',
      badgeText: '#FDA4AF',
      label: 'd=1',
    };
  }
  if (distance === 2) {
    return {
      border: '#F97316',
      bg: 'rgba(249, 115, 22, 0.14)',
      glow: '0 0 0 1px rgba(249, 115, 22, 0.4), 0 8px 20px rgba(249, 115, 22, 0.18)',
      badgeBg: 'rgba(249, 115, 22, 0.2)',
      badgeText: '#FDBA74',
      label: 'd=2',
    };
  }
  return {
    border: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.13)',
    glow: '0 0 0 1px rgba(245, 158, 11, 0.38)',
    badgeBg: 'rgba(245, 158, 11, 0.2)',
    badgeText: '#FCD34D',
    label: `d=${distance}`,
  };
}

function BlastNode({ data }) {
  const { node, distance, isAffected, isOrigin, hasOrigin, reducedMotion } = data;
  const palette = NODE_TYPE_STYLES[node.type] || NODE_TYPE_STYLES.file;
  const Icon = NODE_TYPE_ICONS[node.type] || FileCode2;
  const blast = isAffected ? getBlastColors(distance) : null;

  return (
    <div
      style={{
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        borderColor: blast ? blast.border : palette.border,
        backgroundColor: blast ? blast.bg : 'rgba(16, 18, 26, 0.86)',
        boxShadow: blast ? blast.glow : '0 8px 20px rgba(0, 0, 0, 0.35)',
        opacity: hasOrigin && !isAffected ? 0.16 : 1,
      }}
      className="relative flex cursor-pointer flex-col justify-between rounded-xl border px-3 py-2.5 backdrop-blur-md transition-all duration-150"
    >
      {isOrigin && !reducedMotion && (
        <>
          <motion.span
            aria-hidden="true"
            initial={{ scale: 0.95, opacity: 0.85 }}
            animate={{ scale: [0.95, 1.18, 1.38], opacity: [0.85, 0.35, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
            className="pointer-events-none absolute -inset-2 rounded-2xl border-2 border-red-500"
          />
          <motion.span
            aria-hidden="true"
            initial={{ scale: 0.95, opacity: 0.7 }}
            animate={{ scale: [0.95, 1.28, 1.52], opacity: [0.7, 0.25, 0] }}
            transition={{
              duration: 1.8,
              delay: 0.65,
              repeat: Infinity,
              ease: 'easeOut',
            }}
            className="pointer-events-none absolute -inset-3 rounded-2xl border border-orange-400"
          />
        </>
      )}

      {isOrigin && reducedMotion && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1.5 rounded-2xl border-2 border-red-500 opacity-85"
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
          className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase"
        >
          <Icon className="h-3 w-3 shrink-0" />
          {palette.label}
        </span>

        {blast && (
          <span
            style={{
              backgroundColor: blast.badgeBg,
              color: blast.badgeText,
            }}
            className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
          >
            {blast.label}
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

export default memo(BlastNode);
