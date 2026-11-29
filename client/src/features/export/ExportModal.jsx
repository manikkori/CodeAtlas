import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { useToast } from '../../components/ToastProvider';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { api, extractApiErrorMessage } from '../../lib/api';
import { exportReactFlowAsImage, triggerDownload } from '../../lib/exportUtils';

const MAP_TABS = new Set(['architecture', 'flows', 'blast', 'data-model', 'api-map', 'health']);

/**
 * Export modal for PNG/SVG map captures and downloadable ARCHITECTURE.md.
 */
export default function ExportModal({
  isOpen,
  onClose,
  project,
  activeTab,
  onSwitchToArchitecture,
}) {
  const reducedMotion = useReducedMotion();
  const toast = useToast();
  const [includeAiSummary, setIncludeAiSummary] = useState(false);
  const [downloadingMd, setDownloadingMd] = useState(false);
  const [exportingImg, setExportingImg] = useState('');
  const [markdownPreview, setMarkdownPreview] = useState('');
  const [copiedMd, setCopiedMd] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen || !project) return null;

  const hasVisibleCanvas = MAP_TABS.has(activeTab);

  async function handleExportMarkdown() {
    setDownloadingMd(true);
    setError('');
    try {
      const res = await api.post(
        `/api/projects/${project._id}/export/architecture`,
        { includeAiSummary },
        { timeout: 30000 }
      );
      const md = res.data?.markdown || '';
      setMarkdownPreview(md);
      triggerDownload(md, 'ARCHITECTURE.md', 'text/markdown;charset=utf-8');
      toast.success('ARCHITECTURE.md downloaded.');
    } catch (err) {
      const msg = extractApiErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setDownloadingMd(false);
    }
  }

  async function handleCopyMarkdown() {
    if (!markdownPreview) return;
    try {
      await navigator.clipboard.writeText(markdownPreview);
      setCopiedMd(true);
      toast.success('ARCHITECTURE.md copied to clipboard.');
      setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  }

  async function handleExportImage(format) {
    setExportingImg(format);
    setError('');
    try {
      await exportReactFlowAsImage({
        format,
        filenameBase: `${project.name || 'codeatlas'}-${activeTab}`,
      });
      toast.success(`Exported ${format.toUpperCase()} map image.`);
    } catch (err) {
      const msg = err?.message || 'Unable to export current map view.';
      setError(msg);
      toast.error(msg);
    } finally {
      setExportingImg('');
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export architecture"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16 }}
        className="glass-panel w-full max-w-lg rounded-2xl border border-white/12 bg-[#0D1017]/95 p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#22D3EE]/40 bg-[#22D3EE]/12 text-[#22D3EE]">
              <Download className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-white">
                Export Architecture
              </h2>
              <p className="text-xs text-zinc-400">
                Save diagram snapshots or GitHub-ready technical documentation.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/8 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {/* Card 1: ARCHITECTURE.md */}
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <FileText className="h-4 w-4 text-[#7C5CFF]" />
                  ARCHITECTURE.md
                </h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Includes project stats table, Mermaid ER diagram, API endpoints table, and traced request/response flows.
                </p>
              </div>
            </div>

            <label className="mt-3 flex cursor-pointer items-center gap-2.5 rounded-lg border border-white/8 bg-black/25 px-3 py-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={includeAiSummary}
                onChange={(e) => setIncludeAiSummary(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#7C5CFF]"
              />
              <Sparkles className="h-3.5 w-3.5 text-[#7C5CFF]" />
              <span>Include optional Groq AI executive summary</span>
            </label>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={downloadingMd}
                onClick={handleExportMarkdown}
                className="inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-4 py-2 text-xs font-medium text-white shadow-lg shadow-[#7C5CFF]/25 transition hover:bg-[#6D4AFF] disabled:opacity-60"
              >
                {downloadingMd ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                Download ARCHITECTURE.md
              </button>

              {markdownPreview && (
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-zinc-200 hover:border-white/25"
                >
                  {copiedMd ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Markdown
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Card 2: PNG / SVG Diagram */}
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <ImageIcon className="h-4 w-4 text-[#22D3EE]" />
              Diagram Image (PNG / SVG)
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Captures the currently active graph canvas at crisp high resolution via html-to-image.
            </p>

            {hasVisibleCanvas ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(exportingImg)}
                  onClick={() => handleExportImage('png')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#7C5CFF]/40 bg-[#7C5CFF]/15 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#7C5CFF]/25 disabled:opacity-60"
                >
                  {exportingImg === 'png' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5 text-[#7C5CFF]" />
                  )}
                  Export PNG
                </button>

                <button
                  type="button"
                  disabled={Boolean(exportingImg)}
                  onClick={() => handleExportImage('svg')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#22D3EE]/40 bg-[#22D3EE]/12 px-3.5 py-2 text-xs font-medium text-[#22D3EE] transition hover:bg-[#22D3EE]/20 disabled:opacity-60"
                >
                  {exportingImg === 'svg' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Export SVG
                </button>
              </div>
            ) : (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-black/25 px-3 py-2 text-xs text-zinc-400">
                <span>Switch to a diagram tab to capture an image.</span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSwitchToArchitecture?.();
                  }}
                  className="shrink-0 font-medium text-[#22D3EE] hover:underline"
                >
                  Open Map
                </button>
              </div>
            )}
          </div>
        </div>

        {error && (
          <p className="mt-3 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}
      </motion.div>
    </div>
  );
}
