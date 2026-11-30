import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileCode2,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { api, extractApiErrorMessage } from '../../lib/api';
import { buildPlayableFlow } from '../flows/flowNarration';
import FlowPlayer from '../flows/FlowPlayer';

function generateExampleQuestions(graph) {
  const flows = graph?.flows || [];
  const examples = [];
  const seen = new Set();

  const addQuestion = (q) => {
    const key = q.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      examples.push(q);
    }
  };

  for (const flow of flows) {
    const title = String(flow.title || '');
    const [method = '', rawPath = ''] = title.split(' ');
    const segments = rawPath
      .split('/')
      .filter((seg) => seg && seg !== 'api' && !seg.startsWith(':'));
    const resource = segments[segments.length - 1] || 'this endpoint';

    if (/login/i.test(rawPath)) {
      addQuestion('How does login work?');
    } else if (/register|signup/i.test(rawPath)) {
      addQuestion('How does user registration work?');
    } else if (method === 'GET') {
      addQuestion(`How does fetching ${resource} work?`);
    } else if (method === 'POST') {
      addQuestion(`How does creating ${resource} work?`);
    } else if (method === 'PUT' || method === 'PATCH') {
      addQuestion(`How does updating ${resource} work?`);
    } else if (method === 'DELETE') {
      addQuestion(`How does deleting ${resource} work?`);
    }

    if (examples.length >= 4) break;
  }

  const hasAuthMw = (graph?.nodes || []).some(
    (n) => n.type === 'middleware' && /auth|protect|verify/i.test(n.label)
  );
  if (hasAuthMw && examples.length < 5) {
    addQuestion('How are protected routes authenticated?');
  }

  if (examples.length === 0) {
    addQuestion('How are routes and models structured in this project?');
    addQuestion('Which frontend components make API requests?');
  }

  return examples.slice(0, 5);
}

function readAskHistory(projectId) {
  try {
    const raw = sessionStorage.getItem(`codeatlas:ask-history:${projectId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAskHistory(projectId, items) {
  try {
    sessionStorage.setItem(
      `codeatlas:ask-history:${projectId}`,
      JSON.stringify(items.slice(0, 15))
    );
  } catch {
    // ignore storage quota failure
  }
}

function formatCitation(step) {
  const base = String(step.file || '').split('/').pop() || step.file;
  return step.endLine && step.endLine !== step.startLine
    ? `${base}:${step.startLine}-${step.endLine}`
    : `${base}:${step.startLine}`;
}

/**
 * Phase 5 AI Ask view: question chips, tool status, citations, history, and FlowPlayer playback.
 */
export default function AskView({
  projectId,
  graph,
  loadingGraph,
  graphError,
  analyzing,
  onRunAnalysis,
  fileCache,
  loadingPaths,
  errorPaths,
  onLoadFile,
  onOpenInFiles,
}) {
  const [questionInput, setQuestionInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [thinkingStage, setThinkingStage] = useState('');
  const [error, setError] = useState('');
  const [history, setHistory] = useState(() => readAskHistory(projectId));
  const [activeId, setActiveId] = useState(() => readAskHistory(projectId)[0]?.id || '');
  const [requestedStep, setRequestedStep] = useState(null);

  useEffect(() => {
    const saved = readAskHistory(projectId);
    setHistory(saved);
    setActiveId(saved[0]?.id || '');
  }, [projectId]);

  const exampleChips = useMemo(() => generateExampleQuestions(graph), [graph]);

  const activeEntry = useMemo(
    () => history.find((item) => item.id === activeId) || null,
    [history, activeId]
  );

  const playableStoryboard = useMemo(() => {
    if (!activeEntry?.storyboard || !graph) return null;
    return buildPlayableFlow(
      {
        id: activeEntry.id,
        ...activeEntry.storyboard,
      },
      graph
    );
  }, [activeEntry, graph]);

  // Cycle realistic live thinking statuses while awaiting /api/projects/:id/ask
  useEffect(() => {
    if (!asking) {
      setThinkingStage('');
      return undefined;
    }

    const stages = [
      'Searching graph for matching nodes and flows',
      'Expanding neighboring routes, controllers, and models',
      'Reading referenced source files',
      'Validating storyboard references',
    ];
    let idx = 0;
    setThinkingStage(stages[0]);

    const timer = setInterval(() => {
      idx = (idx + 1) % stages.length;
      setThinkingStage(stages[idx]);
    }, 1500);

    return () => clearInterval(timer);
  }, [asking]);

  async function submitQuestion(rawQuestion) {
    const trimmed = String(rawQuestion || '').trim();
    if (!trimmed || asking) return;

    setError('');
    setAsking(true);

    try {
      const res = await api.post(
        `/api/projects/${projectId}/ask`,
        { question: trimmed },
        { timeout: 90000, retryOnWakeup: false }
      );

      const entry = {
        id: `ask:${Date.now()}`,
        question: trimmed,
        storyboard: res.data.storyboard,
        toolTrace: res.data.toolTrace || [],
        cached: Boolean(res.data.cached),
        createdAt: new Date().toISOString(),
      };

      const nextHistory = [entry, ...history].slice(0, 15);
      setHistory(nextHistory);
      setActiveId(entry.id);
      saveAskHistory(projectId, nextHistory);
      setQuestionInput('');
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setAsking(false);
    }
  }

  if (loadingGraph) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="qdt-dark-card flex items-center gap-3 rounded-2xl px-6 py-4 text-sm text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-[#67E8F9]" />
          <span>Preparing AI workspace...</span>
        </div>
      </div>
    );
  }

  if (!graph) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="qdt-dark-card w-full max-w-md rounded-2xl p-6 text-center">
          <Sparkles className="mx-auto h-7 w-7 text-[#67E8F9]" />
          <h2 className="mt-3 text-base font-semibold text-white">
            {graphError ? 'Unable to load analysis' : 'Analyze project first'}
          </h2>
          <p className="mt-1.5 text-sm text-zinc-400">
            {graphError ||
              'CodeAtlas needs the analyzed architecture graph before answering questions.'}
          </p>
          <button
            type="button"
            disabled={analyzing}
            onClick={onRunAnalysis}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#101213] transition hover:bg-[#67E8F9] disabled:opacity-60"
          >
            {analyzing && <Loader2 className="h-4 w-4 animate-spin" />}
            Run analysis
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
      <aside className="flex max-h-[42vh] w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#0B0D0F] lg:max-h-none lg:w-96 lg:border-r lg:border-b-0">
        <div className="border-b border-white/[0.08] p-4">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#67E8F9]/30 bg-[#67E8F9]/12 text-[#67E8F9]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Ask CodeAtlas
              </h2>
              <p className="text-[11px] text-zinc-400">
                Grounded walkthroughs played directly on the map
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuestion(questionInput);
            }}
            className="mt-3 flex gap-2"
          >
            <input
              type="text"
              value={questionInput}
              disabled={asking}
              onChange={(e) => setQuestionInput(e.target.value)}
              placeholder="How does login work?"
              aria-label="Ask a question about this codebase"
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0B0D0E] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#67E8F9] focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!questionInput.trim() || asking}
              aria-label="Ask question"
              className="inline-flex shrink-0 items-center justify-center rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#101213] transition hover:bg-[#67E8F9] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {asking ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </form>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {exampleChips.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={asking}
                onClick={() => submitQuestion(chip)}
                className="rounded-lg border border-white/10 bg-white/4 px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-[#67E8F9]/50 hover:bg-[#67E8F9]/12 hover:text-white disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {asking && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass-panel-subtle rounded-xl border border-[#67E8F9]/35 p-3.5"
            >
              <div className="flex items-center gap-2 text-xs font-medium text-white">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#34D399]" />
                <span>Thinking...</span>
              </div>
              <p className="mt-1.5 flex items-center gap-1.5 font-mono text-[11px] text-zinc-300">
                <Wrench className="h-3 w-3 shrink-0 text-[#67E8F9]" />
                <span>{thinkingStage}</span>
              </p>
            </motion.div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {activeEntry && (
            <div className="qdt-dark-card rounded-xl p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`rounded-md border px-2 py-0.5 font-mono text-[10px] uppercase ${
                    activeEntry.storyboard.source === 'ai'
                      ? 'border-[#67E8F9]/45 bg-[#67E8F9]/12 text-[#67E8F9]'
                      : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  {activeEntry.storyboard.source === 'ai'
                    ? 'AI Storyboard'
                    : 'Deterministic Fallback'}
                </span>
                {activeEntry.cached && (
                  <span className="rounded bg-[#34D399]/12 px-1.5 py-0.5 font-mono text-[10px] text-[#34D399]">
                    cached
                  </span>
                )}
              </div>

              <h3 className="mt-2.5 text-sm font-semibold text-white">
                {activeEntry.storyboard.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                {activeEntry.storyboard.summary}
              </p>

              {activeEntry.toolTrace?.length > 0 && (
                <div className="mt-3 border-t border-white/8 pt-2.5">
                  <p className="text-[10px] font-medium tracking-wide text-zinc-500 uppercase">
                    Tools run
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {activeEntry.toolTrace.map((t, idx) => (
                      <span
                        key={`${activeEntry.id}-tool-${idx}`}
                        className="inline-flex items-center gap-1 rounded border border-white/8 bg-white/4 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300"
                      >
                        <CheckCircle2
                          className={`h-2.5 w-2.5 ${
                            t.ok ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        />
                        {t.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-3 border-t border-white/8 pt-2.5">
                <p className="text-[10px] font-medium tracking-wide text-zinc-500 uppercase">
                  Step citations ({activeEntry.storyboard.steps.length})
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {activeEntry.storyboard.steps.map((step, idx) => (
                    <button
                      key={`${activeEntry.id}-cite-${idx}`}
                      type="button"
                      onClick={() =>
                        setRequestedStep({ index: idx, nonce: Date.now() })
                      }
                      title={`Jump to step ${idx + 1}: ${step.title} (${step.file}:${step.startLine}-${step.endLine})`}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] transition ${
                        step.direction === 'response'
                          ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#34D399] hover:bg-[#34D399]/20'
                          : 'border-[#67E8F9]/35 bg-[#67E8F9]/12 text-[#67E8F9] hover:bg-[#67E8F9]/20'
                      }`}
                    >
                      <FileCode2 className="h-2.5 w-2.5" />
                      <span>
                        {idx + 1}. {formatCitation(step)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {history.length > 0 && (
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-zinc-400 uppercase">
                <Clock className="h-3.5 w-3.5" />
                History ({history.length})
              </p>
              <div className="mt-2 space-y-1.5">
                {history.map((item) => {
                  const selected = item.id === activeId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveId(item.id)}
                      className={`flex w-full items-start gap-2 rounded-xl border p-2.5 text-left text-xs transition ${
                        selected
                          ? 'border-[#67E8F9]/55 bg-[#67E8F9]/12 text-white'
                          : 'border-white/6 bg-white/[0.02] text-zinc-300 hover:border-white/15'
                      }`}
                    >
                      <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#67E8F9]" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{item.question}</p>
                        <p className="mt-0.5 truncate font-mono text-[10px] text-zinc-500">
                          {item.storyboard?.steps?.length || 0} steps ·{' '}
                          {item.storyboard?.source || 'ai'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>

      {playableStoryboard ? (
        <FlowPlayer
          graph={graph}
          playableFlow={playableStoryboard}
          autoPlay
          requestedStep={requestedStep}
          fileCache={fileCache}
          loadingPaths={loadingPaths}
          errorPaths={errorPaths}
          onLoadFile={onLoadFile}
          onOpenInFiles={onOpenInFiles}
        />
      ) : (
        <div className="flex flex-1 items-center justify-center p-8 text-center">
          <div className="qdt-dark-card max-w-md rounded-2xl p-6">
            <Sparkles className="mx-auto h-7 w-7 text-[#67E8F9]" />
            <h3 className="mt-3 text-base font-semibold text-white">
              Ask a question to play a walkthrough
            </h3>
            <p className="mt-1.5 text-sm text-zinc-400">
              Pick one of the suggested flow questions or type your own. CodeAtlas
              traces the graph, reads source files, and animates the answer here.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
