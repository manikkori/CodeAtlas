import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { AlertTriangle, FileCode2, Repeat } from 'lucide-react';

function HealthNode({ data, selected }) {
  const {
    label,
    file,
    loc,
    complexity,
    isComplexityEstimated,
    tier,
    inCycle,
    isUnused,
    inDegree,
    outDegree,
    dimmed,
    focused,
  } = data;

  const dirParts = String(file || '').split('/');
  dirParts.pop();
  const dirLabel = dirParts.join('/') || 'root';

  let borderColor = tier?.border || 'rgba(148, 163, 184, 0.35)';
  let bgColor = tier?.bg || 'rgba(18, 20, 28, 0.92)';
  let boxShadow = '0 6px 20px rgba(0, 0, 0, 0.45)';

  if (inCycle) {
    borderColor = '#EF4444';
    boxShadow = '0 0 0 2px rgba(239, 68, 68, 0.35), 0 8px 24px rgba(239, 68, 68, 0.25)';
  }
  if (focused || selected) {
    borderColor = '#67E8F9';
    boxShadow = '0 0 0 2px rgba(103, 232, 249, 0.45), 0 10px 28px rgba(103, 232, 249, 0.22)';
  }

  return (
    <div
      className="relative flex h-full w-full flex-col justify-between rounded-xl px-3 py-2 text-left backdrop-blur-md transition-opacity duration-150"
      style={{
        backgroundColor: '#131618',
        backgroundImage: `linear-gradient(135deg, ${bgColor}, rgba(13, 16, 18, 0.96))`,
        border: `1.5px solid ${borderColor}`,
        boxShadow,
        opacity: dimmed ? 0.2 : 1,
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-0 !bg-slate-400/70"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-0 !bg-slate-400/70"
      />

      <div className="flex items-start justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <FileCode2
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: inCycle ? '#F87171' : tier?.text || '#A1A1AA' }}
          />
          <span className="truncate font-mono text-[11px] font-semibold text-zinc-100">
            {label}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {inCycle && (
            <span
              title="Part of a circular import"
              className="inline-flex items-center gap-0.5 rounded border border-red-500/50 bg-red-500/20 px-1 py-0.5 font-mono text-[9px] font-semibold text-red-300"
            >
              <Repeat className="h-2.5 w-2.5" />
              Cycle
            </span>
          )}
          {isUnused && !inCycle && (
            <span
              title="No inbound imports detected"
              className="inline-flex items-center gap-0.5 rounded border border-amber-500/40 bg-amber-500/15 px-1 py-0.5 font-mono text-[9px] font-medium text-amber-300"
            >
              <AlertTriangle className="h-2.5 w-2.5" />
              Unused
            </span>
          )}
        </div>
      </div>

      <p className="truncate font-mono text-[10px] text-zinc-400" title={file}>
        {dirLabel}
      </p>

      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
        <span className="text-zinc-300">{loc} LOC</span>
        <span
          className="rounded px-1.5 py-0.5 font-semibold"
          style={{
            backgroundColor: tier?.bg,
            color: tier?.text,
            border: `1px solid ${tier?.border}`,
          }}
          title={
            isComplexityEstimated
              ? 'Estimated complexity (re-run analysis for exact AST complexity)'
              : 'Approximate cyclomatic complexity'
          }
        >
          {isComplexityEstimated ? '~' : ''}C:{complexity}
        </span>
        <span className="text-zinc-500" title={`Inbound: ${inDegree}, Outbound: ${outDegree}`}>
          {inDegree}in/{outDegree}out
        </span>
      </div>
    </div>
  );
}

export default memo(HealthNode);
