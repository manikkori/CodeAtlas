import { useCallback, useEffect, useRef } from 'react';
import Editor from '@monaco-editor/react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Code2,
  FileCode2,
  Loader2,
  Lock,
} from 'lucide-react';
import { NODE_TYPE_ICONS } from '../architecture/ArchitectureNode';
import { NODE_TYPE_STYLES } from '../architecture/graphLayout';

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
 * Right panel synchronized to the active FlowPlayer step with Monaco line decorations.
 */
export default function FlowStepPanel({
  playableFlow,
  stepIndex,
  showCode = true,
  fileCache,
  loadingPaths,
  errorPaths,
  onLoadFile,
  onSelectStep,
  onOpenInFiles,
}) {
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const decorationsRef = useRef(null);

  const steps = playableFlow?.steps || [];
  const step = steps[stepIndex] || null;
  const filePath = step?.file || '';
  const fileData = showCode && filePath ? fileCache[filePath] : null;
  const isLoadingFile = showCode && filePath ? Boolean(loadingPaths[filePath]) : false;
  const fileError = showCode && filePath ? errorPaths[filePath] : '';

  useEffect(() => {
    if (showCode && filePath && !fileData && !isLoadingFile && !fileError && onLoadFile) {
      onLoadFile(filePath);
    }
  }, [showCode, filePath, fileData, isLoadingFile, fileError, onLoadFile]);

  const applyStepHighlight = useCallback(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco || !step || !fileData) return;

    const model = editor.getModel();
    const maxLine = model ? model.getLineCount() : fileData.lineCount || 1;
    const startLine = Math.max(1, Math.min(Number(step.startLine) || 1, maxLine));
    const endLine = Math.max(
      startLine,
      Math.min(Number(step.endLine) || startLine, maxLine)
    );

    if (decorationsRef.current) {
      decorationsRef.current.clear();
      decorationsRef.current = null;
    }

    const isResponse = step.direction === 'response';
    decorationsRef.current = editor.createDecorationsCollection([
      {
        range: new monaco.Range(startLine, 1, endLine, 1),
        options: {
          isWholeLine: true,
          className: isResponse
            ? 'monaco-range-highlight-cyan'
            : 'monaco-range-highlight',
          linesDecorationsClassName: isResponse
            ? 'monaco-range-lines-margin-cyan'
            : 'monaco-range-lines-margin',
          overviewRuler: {
            color: isResponse ? '#22D3EE' : '#7C5CFF',
            position: monaco.editor.OverviewRulerLane.Full,
          },
        },
      },
    ]);

    editor.revealLineInCenter(startLine);
  }, [step, fileData]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      applyStepHighlight();
    });
    return () => cancelAnimationFrame(frame);
  }, [applyStepHighlight]);

  function handleEditorMount(editor, monaco) {
    editorRef.current = editor;
    monacoRef.current = monaco;
    applyStepHighlight();
  }

  if (!playableFlow || !step) {
    return (
      <aside className="glass-panel flex h-full w-full items-center justify-center border-l border-white/10 p-6 text-xs text-zinc-400 sm:w-[420px] lg:w-[460px]">
        Select a flow to inspect step narration and synchronized code lines.
      </aside>
    );
  }

  const isResponse = step.direction === 'response';
  const palette = NODE_TYPE_STYLES[step.nodeType] || NODE_TYPE_STYLES.file;
  const Icon = NODE_TYPE_ICONS[step.nodeType] || FileCode2;
  const lineRangeText =
    step.endLine && step.endLine !== step.startLine
      ? `${step.file}:${step.startLine}-${step.endLine}`
      : `${step.file}:${step.startLine}`;

  return (
    <aside className="glass-panel flex max-h-[45vh] w-full shrink-0 flex-col border-t border-white/10 bg-[#141729]/95 lg:max-h-none lg:h-full lg:w-[420px] lg:border-t-0 lg:border-l xl:w-[460px]">
      <div className="border-b border-white/8 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                isResponse
                  ? 'border-[#22D3EE]/40 bg-[#22D3EE]/12 text-[#22D3EE]'
                  : 'border-[#7C5CFF]/45 bg-[#7C5CFF]/15 text-[#C4B5FD]'
              }`}
            >
              Step {stepIndex + 1}/{steps.length} · {step.direction}
            </span>

            <span
              style={{
                backgroundColor: palette.bg,
                color: palette.text,
                borderColor: palette.border,
              }}
              className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase"
            >
              <Icon className="h-3 w-3" />
              {palette.label}
            </span>
          </div>

          {step.file && showCode && onOpenInFiles && (
            <button
              type="button"
              onClick={() => onOpenInFiles(step.file)}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-zinc-200 transition hover:border-[#7C5CFF]/50 hover:text-white"
            >
              <Code2 className="h-3.5 w-3.5 text-[#7C5CFF]" />
              Files
            </button>
          )}
        </div>

        <motion.div
          key={`${playableFlow.id}-${stepIndex}`}
          initial={{ opacity: 0.5, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
        >
          <h2 className="mt-2.5 text-base font-semibold text-white">
            {step.title}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">
            {step.narration}
          </p>
        </motion.div>

        {step.file &&
          (showCode && onOpenInFiles ? (
            <button
              type="button"
              onClick={() => onOpenInFiles(step.file)}
              title={lineRangeText}
              className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/10 bg-white/4 px-2.5 py-1 font-mono text-xs text-[#22D3EE] transition hover:border-[#22D3EE]/50"
            >
              <FileCode2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{lineRangeText}</span>
            </button>
          ) : (
            <div
              title={lineRangeText}
              className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/10 bg-white/4 px-2.5 py-1 font-mono text-xs text-[#22D3EE]"
            >
              <FileCode2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{lineRangeText}</span>
            </div>
          ))}
      </div>

      <div className="max-h-36 overflow-y-auto border-b border-white/8 p-2">
        <div className="space-y-1">
          {steps.map((s, idx) => {
            const active = idx === stepIndex;
            const resp = s.direction === 'response';
            return (
              <button
                key={`${playableFlow.id}-step-${idx}`}
                type="button"
                onClick={() => onSelectStep(idx)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                  active
                    ? resp
                      ? 'bg-[#22D3EE]/15 text-white ring-1 ring-[#22D3EE]/50'
                      : 'bg-[#7C5CFF]/20 text-white ring-1 ring-[#7C5CFF]/50'
                    : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      resp ? 'bg-[#22D3EE]' : 'bg-[#7C5CFF]'
                    }`}
                  />
                  <span className="truncate">{s.title}</span>
                </span>
                <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                  {idx + 1}
                </span>
              </button>
            );
          })}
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
              Showing graph step narration and code location ({lineRangeText}).
            </p>
          </div>
        )}

        {showCode && !filePath && (
          <div className="flex h-full items-center justify-center p-6 text-xs text-zinc-500">
            No source file attached to this step.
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
            path={`flow-inspector:${fileData.path}`}
            language={fileData.language || 'plaintext'}
            value={fileData.content}
            theme="codeatlas-dark"
            beforeMount={defineDarkTheme}
            onMount={handleEditorMount}
            loading={
              <div className="flex h-full items-center justify-center gap-2 text-xs text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin text-[#7C5CFF]" />
                <span>Syncing source lines...</span>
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
    </aside>
  );
}
