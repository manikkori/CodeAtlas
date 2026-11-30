import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Compass,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { buildPlayableFlow } from '../flows/flowNarration';
import FlowPlayer from '../flows/FlowPlayer';

/**
 * Fullscreen auto-play Guided Tour trailer overlay reusing FlowPlayer.
 */
export default function GuidedTourModal({
  isOpen,
  onClose,
  projectName = 'Project',
  graph,
  tour,
  loading = false,
  error = '',
  canRefresh = false,
  onRefreshTour,
  showCode = true,
  fileCache = {},
  loadingPaths = {},
  errorPaths = {},
  onLoadFile,
  onOpenInFiles,
}) {
  const reducedMotion = useReducedMotion();
  const rootRef = useRef(null);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);

  // Close with Escape key (unless fullscreen exits first)
  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    function handleFsChange() {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement && rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if browser blocks programmatic fullscreen
    }
  }

  const playableTour = useMemo(() => {
    if (!tour || !graph) return null;
    const storyboardFlow = {
      id: `tour:${graph.version || 1}:${tour.title || 'trailer'}`,
      title: tour.title || `${projectName} Guided Tour`,
      summary: tour.summary || '',
      steps: tour.steps || [],
    };
    return buildPlayableFlow(storyboardFlow, graph);
  }, [tour, graph, projectName]);

  if (!isOpen) return null;

  return (
    <motion.div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Guided project tour"
      initial={reducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reducedMotion ? undefined : { opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex flex-col bg-[#0B0D0E]/98 backdrop-blur-xl"
    >
      {/* Top Cinema Chrome */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0D1012]/95 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#67E8F9]/35 bg-[#67E8F9]/12 text-[#67E8F9]">
            <Compass className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-[#34D399]/35 bg-[#34D399]/10 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[#34D399] uppercase">
                Guided Tour
              </span>
              {tour?.source && (
                <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                  <Sparkles className="h-2.5 w-2.5 text-[#67E8F9]" />
                  {tour.source === 'ai' ? 'AI Trailer' : 'Auto Trailer'}
                </span>
              )}
              {tour?.steps?.length ? (
                <span className="font-mono text-[11px] text-zinc-400">
                  {tour.steps.length} stops
                </span>
              ) : null}
            </div>
            <h2 className="mt-0.5 truncate text-sm font-semibold text-white sm:text-base">
              {tour?.title || `${projectName} Architectural Trailer`}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canRefresh && onRefreshTour && (
            <button
              type="button"
              disabled={loading}
              onClick={onRefreshTour}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-[#67E8F9]/50 hover:text-white disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#67E8F9]" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-[#67E8F9]" />
              )}
              Regenerate
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isNativeFullscreen ? 'Exit browser fullscreen' : 'Enter browser fullscreen'}
            className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-200 transition hover:border-white/25 hover:text-white sm:inline-flex"
          >
            {isNativeFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close guided tour"
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" />
            Exit
          </button>
        </div>
      </header>

      {tour?.summary && !loading && !error && (
        <div className="border-b border-white/[0.08] bg-[#67E8F9]/[0.05] px-4 py-2 text-xs text-zinc-300 sm:px-6">
          {tour.summary}
        </div>
      )}

      {/* Body */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {loading && (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <div className="qdt-dark-card max-w-md rounded-2xl p-6">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#67E8F9]" />
              <h3 className="mt-3 text-base font-semibold text-white">
                Directing your codebase tour...
              </h3>
              <p className="mt-1.5 text-xs text-zinc-400">
                Assembling an overview -&gt; auth -&gt; core workflow -&gt; data model walkthrough grounded in the analyzed graph.
              </p>
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="flex flex-1 items-center justify-center p-6">
            <div className="qdt-dark-card max-w-md rounded-2xl p-6 text-center">
              <AlertCircle className="mx-auto h-7 w-7 text-red-400" />
              <h3 className="mt-3 text-base font-semibold text-white">
                Unable to load guided tour
              </h3>
              <p className="mt-1.5 text-xs text-red-300">{error}</p>
              {canRefresh && onRefreshTour && (
                <button
                  type="button"
                  onClick={onRefreshTour}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#101213] hover:bg-[#67E8F9]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try again
                </button>
              )}
            </div>
          </div>
        )}

        {!loading && !error && playableTour && (
          <div className="flex min-h-0 flex-1">
            <FlowPlayer
              graph={graph}
              playableFlow={playableTour}
              autoPlay={true}
              showCode={showCode}
              fileCache={fileCache}
              loadingPaths={loadingPaths}
              errorPaths={errorPaths}
              onLoadFile={onLoadFile}
              onOpenInFiles={
                showCode && onOpenInFiles
                  ? (filePath) => {
                      onClose();
                      onOpenInFiles(filePath);
                    }
                  : undefined
              }
            />
          </div>
        )}
      </div>
    </motion.div>
  );
}
