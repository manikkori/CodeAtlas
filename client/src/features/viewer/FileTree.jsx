import { useMemo, useState } from 'react';
import {
  Braces,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
  Search,
  X,
} from 'lucide-react';

function getFileIcon(language) {
  if (language === 'json' || language === 'yaml') return Braces;
  if (language === 'markdown' || language === 'plaintext') return FileText;
  return FileCode2;
}

function TreeNode({ node, depth, activePath, expandedDirs, onToggleDir, onSelectFile }) {
  if (node.type === 'dir') {
    const isExpanded = expandedDirs.has(node.path);
    const FolderIcon = isExpanded ? FolderOpen : Folder;
    const ChevronIcon = isExpanded ? ChevronDown : ChevronRight;

    return (
      <div>
        <button
          type="button"
          onClick={() => onToggleDir(node.path)}
          style={{ paddingLeft: `${depth * 14 + 10}px` }}
          className="flex w-full items-center gap-1.5 rounded-lg py-1.5 pr-2 text-left text-xs text-zinc-300 transition hover:bg-white/6 hover:text-white"
        >
          <ChevronIcon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
          <FolderIcon className="h-3.5 w-3.5 shrink-0 text-[#7C5CFF]" />
          <span className="truncate font-medium">{node.name}</span>
        </button>

        {isExpanded && node.children && (
          <div>
            {node.children.map((child) => (
              <TreeNode
                key={child.path}
                node={child}
                depth={depth + 1}
                activePath={activePath}
                expandedDirs={expandedDirs}
                onToggleDir={onToggleDir}
                onSelectFile={onSelectFile}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const isActive = activePath === node.path;
  const Icon = getFileIcon(node.language);

  return (
    <button
      type="button"
      onClick={() => onSelectFile(node.path)}
      style={{ paddingLeft: `${depth * 14 + 28}px` }}
      title={node.path}
      className={`flex w-full items-center gap-2 rounded-lg py-1.5 pr-2 text-left text-xs transition ${
        isActive
          ? 'bg-[#7C5CFF]/20 text-white ring-1 ring-[#7C5CFF]/50'
          : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
      }`}
    >
      <Icon
        className={`h-3.5 w-3.5 shrink-0 ${
          isActive ? 'text-[#22D3EE]' : 'text-zinc-500'
        }`}
      />
      <span className="truncate font-mono">{node.name}</span>
    </button>
  );
}

/**
 * Collapsible left sidebar file tree with instant path search.
 */
export default function FileTree({ tree, files, activePath, onSelectFile }) {
  const [query, setQuery] = useState('');
  const [expandedDirs, setExpandedDirs] = useState(() => {
    const initial = new Set();
    for (const node of tree || []) {
      if (node.type === 'dir') {
        initial.add(node.path);
      }
    }
    return initial;
  });

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return (files || []).filter((file) => file.path.toLowerCase().includes(q));
  }, [files, query]);

  function toggleDir(dirPath) {
    setExpandedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) {
        next.delete(dirPath);
      } else {
        next.add(dirPath);
      }
      return next;
    });
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-white/8 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter files..."
            aria-label="Filter project files"
            className="w-full rounded-lg border border-white/10 bg-[#090A0F]/90 py-1.5 pr-7 pl-8 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#7C5CFF] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear filter"
              className="absolute top-1/2 right-2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {query.trim() ? (
          filteredFiles.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-zinc-500">
              No files match &ldquo;{query.trim()}&rdquo;
            </p>
          ) : (
            <div className="space-y-0.5">
              {filteredFiles.map((file) => {
                const isActive = activePath === file.path;
                const Icon = getFileIcon(file.language);
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => onSelectFile(file.path)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      isActive
                        ? 'bg-[#7C5CFF]/20 text-white ring-1 ring-[#7C5CFF]/50'
                        : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
                    <span className="truncate font-mono">{file.path}</span>
                  </button>
                );
              })}
            </div>
          )
        ) : !tree || tree.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-zinc-500">
            No files in this project.
          </p>
        ) : (
          <div className="space-y-0.5">
            {tree.map((node) => (
              <TreeNode
                key={node.path}
                node={node}
                depth={0}
                activePath={activePath}
                expandedDirs={expandedDirs}
                onToggleDir={toggleDir}
                onSelectFile={onSelectFile}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
