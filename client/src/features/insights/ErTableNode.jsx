import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { Database, KeyRound, Link2 } from 'lucide-react';

export const ER_NODE_WIDTH = 286;

export function getErNodeHeight(fields = []) {
  return 68 + Math.max(1, fields.length) * 30;
}

/**
 * Custom React Flow ER Table Node for a Mongoose schema/model.
 */
function ErTableNode({ data }) {
  const { model, collectionName, isSelected, onOpenFile } = data;
  const fields = model.meta?.fields || [];

  return (
    <div
      style={{ width: ER_NODE_WIDTH }}
      className={`overflow-hidden rounded-2xl border bg-[#131618]/96 shadow-2xl backdrop-blur-md transition ${
        isSelected
          ? 'border-[#67E8F9] ring-2 ring-[#67E8F9]/45'
          : 'border-white/12 hover:border-[#67E8F9]/45'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border !border-[#67E8F9] !bg-[#0B0D0E]"
      />

      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-white/[0.04] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Database className="h-4 w-4 shrink-0 text-[#FB7185]" />
          <span className="truncate text-sm font-semibold text-white">
            {model.label}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {collectionName && (
            <span className="rounded-md border border-fuchsia-400/35 bg-fuchsia-500/15 px-1.5 py-0.5 font-mono text-[10px] text-fuchsia-200">
              {collectionName}
            </span>
          )}
        </div>
      </div>

      <div className="divide-y divide-white/6">
        {fields.length === 0 ? (
          <div className="px-3.5 py-2.5 text-xs text-zinc-500">
            No schema fields detected
          </div>
        ) : (
          fields.map((field) => (
            <div
              key={`${model.id}-${field.name}`}
              className="flex h-[30px] items-center justify-between gap-2 px-3.5 text-xs"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                {field.ref ? (
                  <Link2 className="h-3 w-3 shrink-0 text-[#67E8F9]" />
                ) : field.unique ? (
                  <KeyRound className="h-3 w-3 shrink-0 text-amber-300" />
                ) : (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-600" />
                )}
                <span className="truncate font-mono text-zinc-200">
                  {field.name}
                  {field.required ? (
                    <span className="ml-0.5 text-rose-400">*</span>
                  ) : null}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <span className="font-mono text-[11px] text-zinc-400">
                  {field.type}
                </span>
                {field.ref && (
                  <span className="rounded border border-[#67E8F9]/35 bg-[#67E8F9]/12 px-1.5 py-0.5 font-mono text-[10px] text-[#67E8F9]">
                    {field.ref}
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="flex items-center justify-between border-t border-white/8 bg-white/[0.02] px-3.5 py-1.5 text-[10px] text-zinc-500">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenFile?.(model.file);
          }}
          className="truncate font-mono hover:text-[#67E8F9]"
        >
          {model.file}:{model.startLine}
        </button>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border !border-[#67E8F9] !bg-[#0B0D0E]"
      />
    </div>
  );
}

export default memo(ErTableNode);
