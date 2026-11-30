import { useCallback, useEffect, useMemo, useRef } from 'react';
import Editor from '@monaco-editor/react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Code2,
  FileCode2,
  Loader2,
  Lock,
  X,
} from 'lucide-react';
import { NODE_TYPE_ICONS } from './ArchitectureNode';
import { NODE_TYPE_STYLES } from './graphLayout';

function defineDarkTheme(monaco) {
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

/**
 * Right slide-over inspector for a selected graph node with synchronized Monaco line highlights.
 */
export default function NodeDetailPanel({
  node,
  graph,
  showCode = true,
  fileCache,
  loadingPaths,
  errorPaths,
  onLoadFile,
  onSelectNode,
  onClose,
  onOpenInFiles,
}) {
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const decorationsRef = useRef(null);

  const filePath = node?.file || '';
  const fileData = showCode && filePath ? fileCache[filePath] : null;
  const isLoadingFile = showCode && filePath ? Boolean(loadingPaths[filePath]) : false;
  const fileError = showCode && filePath ? errorPaths[filePath] : '';

  useEffect(() => {
    if (showCode && filePath && !fileData && !isLoadingFile && !fileError && onLoadFile) {
      onLoadFile(filePath);
    }
  }, [showCode, filePath, fileData, isLoadingFile, fileError, onLoadFile]);

  const connections = useMemo(() => {
    if (!node || !graph) return { incoming: [], outgoing: [] };
    const nodeMap = new Map((graph.nodes || []).map((n) => [n.id, n]));
    const incoming = [];
    const outgoing = [];

    for (const edge of graph.edges || []) {
      if (edge.to === node.id && nodeMap.has(edge.from)) {
        incoming.push({ edge, target: nodeMap.get(edge.from) });
      }
      if (edge.from === node.id && nodeMap.has(edge.to)) {
        outgoing.push({ edge, target: nodeMap.get(edge.to) });
      }
    }
    return { incoming, outgoing };
  }, [node, graph]);

  const applyDecorations = useCallback(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco || !node || !fileData) return;

    const model = editor.getModel();
    const maxLine = model ? model.getLineCount() : fileData.lineCount || 1;
    const startLine = Math.max(1, Math.min(Number(node.startLine) || 1, maxLine));
    const endLine = Math.max(
      startLine,
      Math.min(Number(node.endLine) || startLine, maxLine)
    );

    if (decorationsRef.current) {
      decorationsRef.current.clear();
      decorationsRef.current = null;
    }

    decorationsRef.current = editor.createDecorationsCollection([
      {
        range: new monaco.Range(startLine, 1, endLine, 1),
        options: {
          isWholeLine: true,
          className: 'monaco-range-highlight',
          linesDecorationsClassName: 'monaco-range-lines-margin',
          overviewRuler: {
            color: '#7C5CFF',
            position: monaco.editor.OverviewRulerLane.Full,
          },
        },
      },
    ]);

    editor.revealLineInCenter(startLine);
  }, [node, fileData]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      applyDecorations();
    });
    return () => cancelAnimationFrame(frame);
  }, [applyDecorations]);

  function handleEditorMount(editor, monaco) {
    editorRef.current = editor;
    monacoRef.current = monaco;
    applyDecorations();
  }

  if (!node) return null;

  const palette = NODE_TYPE_STYLES[node.type] || NODE_TYPE_STYLES.file;
  const Icon = NODE_TYPE_ICONS[node.type] || FileCode2;

  return (
    <motion.aside
      initial={{ opacity: 0, x: 28 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 28 }}
      transition={{ duration: 0.2 }}
      className="glass-panel fixed inset-x-0 top-16 bottom-0 z-30 flex w-full flex-col border-l border-white/10 bg-[#141729]/97 md:static md:inset-auto md:h-full md:w-[410px] lg:w-[460px]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-white/8 p-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              style={{
                backgroundColor: palette.bg,
                color: palette.text,
                borderColor: palette.border,
              }}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium uppercase"
            >
              <Icon className="h-3 w-3" />
              {palette.label}
            </span>
            <span className="font-mono text-xs text-[#22D3EE]">
              L{node.startLine}
              {node.endLine && node.endLine !== node.startLine
                ? `-${node.endLine}`
                : ''}
            </span>
          </div>

          <h2 className="mt-2 truncate text-base font-semibold text-white">
            {node.label}
          </h2>
          <p
            title={`${node.file}:${node.startLine}`}
            className="mt-0.5 truncate font-mono text-xs text-zinc-400"
          >
            {node.file}:{node.startLine}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {node.file && showCode && onOpenInFiles && (
            <button
              type="button"
              onClick={() => onOpenInFiles(node.file)}
              title="Open in full Files editor"
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-200 transition hover:border-[#7C5CFF]/50 hover:text-white"
            >
              <Code2 className="h-3.5 w-3.5 text-[#7C5CFF]" />
              Open
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close node inspector"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/8 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="max-h-44 overflow-y-auto border-b border-white/8 p-4 space-y-3">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-zinc-400 uppercase">
            <ArrowDownLeft className="h-3.5 w-3.5 text-[#22D3EE]" />
            Incoming ({connections.incoming.length})
          </p>
          {connections.incoming.length === 0 ? (
            <p className="mt-1 text-xs text-zinc-500">No incoming edges</p>
          ) : (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {connections.incoming.map(({ edge, target }) => (
                <button
                  key={`in-${edge.id}`}
                  type="button"
                  onClick={() => onSelectNode(target.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/4 px-2 py-1 font-mono text-[11px] text-zinc-200 transition hover:border-[#7C5CFF]/60 hover:bg-[#7C5CFF]/15"
                >
                  <span className="text-zinc-500">{edge.type}:</span>
                  <span className="max-w-[140px] truncate">{target.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-zinc-400 uppercase">
            <ArrowUpRight className="h-3.5 w-3.5 text-[#7C5CFF]" />
            Outgoing ({connections.outgoing.length})
          </p>
          {connections.outgoing.length === 0 ? (
            <p className="mt-1 text-xs text-zinc-500">No outgoing edges</p>
          ) : (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {connections.outgoing.map(({ edge, target }) => (
                <button
                  key={`out-${edge.id}`}
                  type="button"
                  onClick={() => onSelectNode(target.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/4 px-2 py-1 font-mono text-[11px] text-zinc-200 transition hover:border-[#7C5CFF]/60 hover:bg-[#7C5CFF]/15"
                >
                  <span className="text-zinc-500">{edge.type}:</span>
                  <span className="max-w-[140px] truncate">{target.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="relative min-h-0 flex-1 bg-[#090A0F]">
        {!showCode && (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-400">
              <Lock className="h-4 w-4 text-[#7C5CFF]" />
            </div>
            <p className="mt-3 text-xs font-medium text-zinc-200">
              Source code hidden by owner
            </p>
            <p className="mt-1 max-w-xs text-[11px] text-zinc-500">
              Line reference: {node.file}:{node.startLine}
              {node.endLine && node.endLine !== node.startLine ? `-${node.endLine}` : ''}.
            </p>
          </div>
        )}

        {showCode && !filePath && (
          <div className="flex h-full items-center justify-center p-6 text-xs text-zinc-500">
            This node has no associated source file.
          </div>
        )}

        {showCode && filePath && isLoadingFile && (
          <div className="flex h-full items-center justify-center gap-2 text-xs text-zinc-300">
            <Loader2 className="h-4 w-4 animate-spin text-[#7C5CFF]" />
            <span>Loading {filePath}...</span>
          </div>
        )}

        {showCode && filePath && !isLoadingFile && fileError && (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center">
            <AlertCircle className="h-6 w-6 text-red-400" />
            <p className="mt-2 text-xs text-red-300">{fileError}</p>
            <button
              type="button"
              onClick={() => onLoadFile(filePath)}
              className="mt-3 rounded-lg bg-[#7C5CFF] px-3 py-1.5 text-xs font-medium text-white"
            >
              Retry
            </button>
          </div>
        )}

        {showCode && filePath && !isLoadingFile && !fileError && fileData && (
          <Editor
            height="100%"
            path={`inspector:${fileData.path}`}
            language={fileData.language || 'plaintext'}
            value={fileData.content}
            theme="codeatlas-dark"
            beforeMount={defineDarkTheme}
            onMount={handleEditorMount}
            loading={
              <div className="flex h-full items-center justify-center gap-2 text-xs text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin text-[#7C5CFF]" />
                <span>Opening source lines...</span>
              </div>
            }
            options={{
              readOnly: true,
              domReadOnly: true,
              minimap: { enabled: false },
              fontFamily: '"JetBrains Mono", ui-monospace, monospace',
              fontSize: 12.5,
              lineHeight: 19,
              scrollBeyondLastLine: false,
              automaticLayout: true,
              padding: { top: 10, bottom: 10 },
            }}
          />
        )}
      </div>
    </motion.aside>
  );
}
