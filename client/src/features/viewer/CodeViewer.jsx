import { useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  AlertCircle,
  Check,
  Copy,
  FileCode2,
  Loader2,
  X,
} from 'lucide-react';
import { formatBytes } from '../../lib/projectFilter';

function handleBeforeMount(monaco) {
  monaco.editor.defineTheme('codeatlas-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#090A0F',
      'editor.lineHighlightBackground': '#7C5CFF14',
      'editor.selectionBackground': '#7C5CFF38',
      'editorLineNumber.foreground': '#52525B',
      'editorLineNumber.activeForeground': '#A1A1AA',
      'editorGutter.background': '#090A0F',
    },
  });
}

function getBaseName(filePath) {
  const parts = String(filePath || '').split('/');
  return parts[parts.length - 1] || filePath;
}

/**
 * Tabbed read-only Monaco code viewer for project source files.
 */
export default function CodeViewer({
  openTabs,
  activePath,
  fileCache,
  loadingPaths,
  errorPaths,
  onSelectTab,
  onCloseTab,
  onRetryFile,
}) {
  const [copied, setCopied] = useState(false);

  const activeFile = activePath ? fileCache[activePath] : null;
  const isLoading = activePath ? Boolean(loadingPaths[activePath]) : false;
  const loadError = activePath ? errorPaths[activePath] : '';

  async function handleCopyContent() {
    if (!activeFile?.content) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#090A0F]">
      <div className="flex items-center gap-1 overflow-x-auto border-b border-white/8 bg-[#0E1017]/90 px-2 pt-2">
        {openTabs.length === 0 ? (
          <div className="px-3 pb-2 text-xs text-zinc-500">No file open</div>
        ) : (
          openTabs.map((tabPath) => {
            const isActive = tabPath === activePath;
            return (
              <div
                key={tabPath}
                onClick={() => onSelectTab(tabPath)}
                role="tab"
                aria-selected={isActive}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectTab(tabPath);
                  }
                }}
                title={tabPath}
                className={`group flex max-w-[210px] shrink-0 cursor-pointer items-center gap-2 rounded-t-lg border border-b-0 px-3 py-1.5 text-xs transition ${
                  isActive
                    ? 'border-white/12 bg-[#090A0F] text-white'
                    : 'border-transparent bg-transparent text-zinc-400 hover:bg-white/4 hover:text-zinc-200'
                }`}
              >
                <FileCode2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isActive ? 'text-[#7C5CFF]' : 'text-zinc-500'
                  }`}
                />
                <span className="truncate font-mono">{getBaseName(tabPath)}</span>
                <button
                  type="button"
                  aria-label={`Close ${getBaseName(tabPath)}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tabPath);
                  }}
                  className="rounded p-0.5 text-zinc-500 opacity-70 transition hover:bg-white/10 hover:text-white group-hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {activePath && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 bg-[#0B0D13] px-4 py-2 text-xs">
          <span className="truncate font-mono text-zinc-300">{activePath}</span>
          <div className="flex items-center gap-3 text-zinc-400">
            {activeFile && (
              <>
                <span className="rounded-md border border-white/8 bg-white/4 px-2 py-0.5 font-mono text-[11px] text-[#22D3EE]">
                  {activeFile.language}
                </span>
                <span className="font-mono text-[11px]">
                  {activeFile.lineCount} lines
                </span>
                <span className="font-mono text-[11px]">
                  {formatBytes(activeFile.size)}
                </span>
                <button
                  type="button"
                  onClick={handleCopyContent}
                  className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/4 px-2 py-1 text-[11px] text-zinc-300 transition hover:border-[#7C5CFF]/50 hover:text-white"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        {!activePath && (
          <div className="flex h-full flex-col items-center justify-center p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-white/4 text-[#7C5CFF]">
              <FileCode2 className="h-6 w-6" />
            </div>
            <p className="mt-4 text-sm font-medium text-zinc-200">
              Select a file from the explorer
            </p>
            <p className="mt-1 max-w-sm text-xs text-zinc-500">
              Open files from the left tree to inspect source code in the
              read-only Monaco viewer.
            </p>
          </div>
        )}

        {activePath && isLoading && (
          <div className="flex h-full items-center justify-center gap-2.5 text-sm text-zinc-300">
            <Loader2 className="h-4 w-4 animate-spin text-[#7C5CFF]" />
            <span>Loading file...</span>
          </div>
        )}

        {activePath && !isLoading && loadError && (
          <div className="flex h-full items-center justify-center p-6">
            <div className="glass-panel max-w-md rounded-2xl p-5 text-center">
              <AlertCircle className="mx-auto h-6 w-6 text-red-400" />
              <p className="mt-3 text-sm font-medium text-white">
                Could not load file
              </p>
              <p className="mt-1 text-xs text-red-300">{loadError}</p>
              <button
                type="button"
                onClick={() => onRetryFile(activePath)}
                className="mt-4 rounded-lg bg-[#7C5CFF] px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[#6D4AFF]"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {activePath && !isLoading && !loadError && activeFile && (
          <Editor
            height="100%"
            path={activeFile.path}
            language={activeFile.language || 'plaintext'}
            value={activeFile.content}
            theme="codeatlas-dark"
            beforeMount={handleBeforeMount}
            loading={
              <div className="flex h-full items-center justify-center gap-2 text-xs text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin text-[#7C5CFF]" />
                <span>Initializing Monaco editor...</span>
              </div>
            }
            options={{
              readOnly: true,
              domReadOnly: true,
              minimap: { enabled: false },
              fontFamily: '"JetBrains Mono", ui-monospace, monospace',
              fontSize: 13,
              lineHeight: 20,
              scrollBeyondLastLine: false,
              renderLineHighlight: 'line',
              padding: { top: 12, bottom: 12 },
              automaticLayout: true,
            }}
          />
        )}
      </div>
    </div>
  );
}
