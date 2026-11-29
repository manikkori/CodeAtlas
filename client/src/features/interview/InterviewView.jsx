import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Copy,
  FileCode2,
  GraduationCap,
  Loader2,
  MapPin,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { api, extractApiErrorMessage } from '../../lib/api';

const CATEGORY_META = {
  auth: { label: 'Auth', tone: 'border-violet-400/35 bg-violet-500/12 text-violet-200' },
  security: { label: 'Security', tone: 'border-rose-400/35 bg-rose-500/12 text-rose-200' },
  data_modeling: { label: 'Data modeling', tone: 'border-cyan-400/35 bg-cyan-500/12 text-cyan-200' },
  error_handling: { label: 'Error handling', tone: 'border-amber-400/35 bg-amber-500/12 text-amber-200' },
  scalability: { label: 'Scalability', tone: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200' },
};

const DIFFICULTY_META = {
  easy: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300',
  medium: 'border-amber-400/35 bg-amber-500/12 text-amber-300',
  hard: 'border-rose-400/35 bg-rose-500/12 text-rose-300',
};

function readPracticedSet(projectId) {
  try {
    const raw = sessionStorage.getItem(`codeatlas:interview-practiced:${projectId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function savePracticedSet(projectId, set) {
  try {
    sessionStorage.setItem(
      `codeatlas:interview-practiced:${projectId}`,
      JSON.stringify(Array.from(set))
    );
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Phase 8 Interview Mode: 60-second pitch script and grounded practice question cards.
 */
export default function InterviewView({
  projectId,
  graph,
  loadingGraph,
  graphError,
  analyzing,
  onRunAnalysis,
  onShowInCode,
  onOpenInFiles,
}) {
  const reducedMotion = useReducedMotion();
  const [interview, setInterview] = useState(null);
  const [loadingCached, setLoadingCached] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const [categoryFilter, setCategoryFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [revealedIds, setRevealedIds] = useState(() => new Set());
  const [practicedIds, setPracticedIds] = useState(() => readPracticedSet(projectId));
  const [copiedPitch, setCopiedPitch] = useState(false);

  useEffect(() => {
    setPracticedIds(readPracticedSet(projectId));
  }, [projectId]);

  // Check if an interview pack is already cached for this project's graph version
  useEffect(() => {
    let active = true;
    if (!projectId || !graph) {
      setInterview(null);
      return undefined;
    }

    async function fetchCached() {
      setLoadingCached(true);
      setError('');
      try {
        const res = await api.get(`/api/projects/${projectId}/interview`);
        if (!active) return;
        setInterview(res.data?.interview?.interview || null);
      } catch (err) {
        if (!active) return;
        setError(extractApiErrorMessage(err));
      } finally {
        if (active) setLoadingCached(false);
      }
    }

    fetchCached();
    return () => {
      active = false;
    };
  }, [projectId, graph]);

  const handleGenerate = useCallback(
    async (refresh = false) => {
      setGenerating(true);
      setError('');
      try {
        const res = await api.post(
          `/api/projects/${projectId}/interview`,
          { refresh },
          { timeout: 60000 }
        );
        setInterview(res.data?.interview || null);
      } catch (err) {
        setError(extractApiErrorMessage(err));
      } finally {
        setGenerating(false);
      }
    },
    [projectId]
  );

  function toggleReveal(id) {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function togglePracticed(id) {
    setPracticedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      savePracticedSet(projectId, next);
      return next;
    });
  }

  async function handleCopyPitch() {
    if (!interview?.pitch60s) return;
    try {
      await navigator.clipboard.writeText(interview.pitch60s);
      setCopiedPitch(true);
      setTimeout(() => setCopiedPitch(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  }

  const questions = interview?.questions || [];
  const filteredQuestions = useMemo(
    () =>
      questions.filter((q) => {
        if (categoryFilter !== 'all' && q.category !== categoryFilter) return false;
        if (difficultyFilter !== 'all' && q.difficulty !== difficultyFilter) return false;
        return true;
      }),
    [questions, categoryFilter, difficultyFilter]
  );

  const pitchWordCount = useMemo(() => {
    const words = String(interview?.pitch60s || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    return words.length;
  }, [interview?.pitch60s]);

  const estimatedSeconds = Math.max(15, Math.round((pitchWordCount / 145) * 60));

  if (loadingGraph || loadingCached) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="glass-panel flex items-center gap-3 rounded-2xl px-6 py-4 text-sm text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-[#7C5CFF]" />
          <span>Loading interview practice workspace...</span>
        </div>
      </div>
    );
  }

  if (!graph) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="glass-panel w-full max-w-md rounded-2xl p-6 text-center">
          <Sparkles className="mx-auto h-7 w-7 text-[#7C5CFF]" />
          <h2 className="mt-3 text-base font-semibold text-white">
            {graphError ? 'Unable to load project graph' : 'Analyze project first'}
          </h2>
          <p className="mt-1.5 text-sm text-zinc-300">
            {graphError ||
              'Run static analysis before generating code-grounded interview practice.'}
          </p>
          <button
            type="button"
            disabled={analyzing}
            onClick={onRunAnalysis}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#6D4AFF] disabled:opacity-60"
          >
            {analyzing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Run analysis
          </button>
        </div>
      </div>
    );
  }

  if (!interview) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="glass-panel w-full max-w-lg rounded-2xl p-7 text-center"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#7C5CFF]/40 bg-[#7C5CFF]/15 text-[#7C5CFF]">
            <GraduationCap className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-white">
            Interview Prep &amp; 60-Second Pitch
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-300">
            Generate 10 technical interview questions grounded in your actual routes, auth guards, schemas, and error handlers, plus a 60-second project walkthrough script.
          </p>

          {error && (
            <div className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={generating}
            onClick={() => handleGenerate(false)}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-5 py-2.5 text-sm font-medium text-white shadow-lg shadow-[#7C5CFF]/25 transition hover:bg-[#6D4AFF] disabled:opacity-60"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Inspecting code &amp; generating questions...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Generate Interview Pack
              </>
            )}
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {/* 60-Second Project Pitch Card */}
        <section
          aria-labelledby="pitch-heading"
          className="glass-panel rounded-2xl border border-[#7C5CFF]/30 bg-gradient-to-br from-[#7C5CFF]/[0.1] via-[#0E1017]/90 to-[#22D3EE]/[0.06] p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md border border-[#22D3EE]/35 bg-[#22D3EE]/12 px-2 py-0.5 font-mono text-[11px] font-medium text-[#22D3EE]">
                  <Clock className="h-3 w-3" />
                  ~{estimatedSeconds}s read ({pitchWordCount} words)
                </span>
                <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                  {interview.source === 'ai' ? 'AI Verified' : 'Deterministic Fallback'}
                </span>
              </div>
              <h2 id="pitch-heading" className="mt-2 text-lg font-semibold text-white">
                Explain This Project in 60 Seconds
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyPitch}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/25 hover:text-white"
              >
                {copiedPitch ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy script
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={generating}
                onClick={() => handleGenerate(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-[#7C5CFF]/50 hover:text-white disabled:opacity-60"
              >
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#7C5CFF]" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5 text-[#7C5CFF]" />
                )}
                Regenerate
              </button>
            </div>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-zinc-200 sm:text-[15px]">
            {interview.pitch60s}
          </p>
        </section>

        {/* Controls & Progress */}
        <section aria-label="Interview question filters" className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'All topics' },
              ...Object.entries(CATEGORY_META).map(([id, cfg]) => ({
                id,
                label: cfg.label,
              })),
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  categoryFilter === cat.id
                    ? 'bg-[#7C5CFF] text-white'
                    : 'border border-white/10 bg-white/4 text-zinc-300 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter questions by difficulty"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#0E1017] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-[#7C5CFF] focus:outline-none"
            >
              <option value="all">All difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>

            <span className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 font-mono text-xs text-emerald-200">
              {questions.filter((q) => practicedIds.has(q.id)).length} / {questions.length} practiced
            </span>
          </div>
        </section>

        {/* Question Cards */}
        <section aria-label="Practice questions" className="space-y-4">
          {filteredQuestions.length === 0 ? (
            <div className="glass-panel rounded-2xl p-8 text-center text-sm text-zinc-300">
              No questions match the selected category and difficulty filters.
            </div>
          ) : (
            filteredQuestions.map((q, idx) => {
              const cat = CATEGORY_META[q.category] || {
                label: q.category,
                tone: 'border-white/15 bg-white/5 text-zinc-300',
              };
              const diffTone = DIFFICULTY_META[q.difficulty] || DIFFICULTY_META.medium;
              const isRevealed = revealedIds.has(q.id);
              const isPracticed = practicedIds.has(q.id);

              return (
                <motion.article
                  key={q.id}
                  initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, delay: Math.min(idx * 0.03, 0.2) }}
                  className={`glass-panel rounded-2xl p-5 transition ${
                    isPracticed ? 'border-emerald-500/35' : 'border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-zinc-400">
                        Q{String(idx + 1).padStart(2, '0')}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${cat.tone}`}
                      >
                        {cat.label}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${diffTone}`}
                      >
                        {q.difficulty}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => togglePracticed(q.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        isPracticed
                          ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                          : 'border-white/10 bg-white/4 text-zinc-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {isPracticed ? 'Practiced' : 'Mark practiced'}
                    </button>
                  </div>

                  <h3 className="mt-3 text-base font-medium leading-snug text-white">
                    {q.question}
                  </h3>

                  {/* Code References + Show in code jump */}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {(q.codeRefs || []).map((ref, refIdx) => {
                      const refText = `${ref.file}:${ref.startLine}${
                        ref.endLine !== ref.startLine ? `-${ref.endLine}` : ''
                      }`;
                      return (
                        <div
                          key={`${q.id}-ref-${refIdx}`}
                          className="inline-flex items-center overflow-hidden rounded-lg border border-white/10 bg-[#090A0F]"
                        >
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-[11px] text-[#22D3EE]">
                            <FileCode2 className="h-3 w-3 shrink-0" />
                            <span>{refText}</span>
                          </span>
                          {onShowInCode && (
                            <button
                              type="button"
                              onClick={() => onShowInCode(ref.nodeId, ref.file, ref.startLine)}
                              className="inline-flex items-center gap-1 border-l border-white/10 bg-[#7C5CFF]/15 px-2.5 py-1 text-[11px] font-medium text-[#C4B5FD] transition hover:bg-[#7C5CFF] hover:text-white"
                            >
                              <MapPin className="h-3 w-3" />
                              Show in code
                            </button>
                          )}
                          {onOpenInFiles && (
                            <button
                              type="button"
                              onClick={() => onOpenInFiles(ref.file)}
                              aria-label={`Open ${ref.file} in Files tab`}
                              title="Open full file"
                              className="border-l border-white/10 px-2 py-1 text-zinc-300 transition hover:bg-white/10 hover:text-white"
                            >
                              <Code2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Answer Hint Toggle */}
                  <div className="mt-4 border-t border-white/8 pt-3">
                    <button
                      type="button"
                      aria-expanded={isRevealed}
                      onClick={() => toggleReveal(q.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#22D3EE] hover:underline"
                    >
                      {isRevealed ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          Hide answer hint
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          Reveal answer hint
                        </>
                      )}
                    </button>

                    {isRevealed && (
                      <p className="mt-2 rounded-xl border border-white/8 bg-white/[0.03] px-3.5 py-2.5 text-sm leading-relaxed text-zinc-200">
                        {q.answerHint}
                      </p>
                    )}
                  </div>
                </motion.article>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}
