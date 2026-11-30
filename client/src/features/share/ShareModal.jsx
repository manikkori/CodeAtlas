import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useToast } from '../../components/ToastProvider';
import { api, extractApiErrorMessage } from '../../lib/api';

/**
 * Owner sharing & iframe embed configuration modal.
 */
export default function ShareModal({ isOpen, onClose, project, onProjectUpdated }) {
  const reducedMotion = useReducedMotion();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [copiedField, setCopiedField] = useState('');

  if (!isOpen || !project) return null;

  const isPublic = Boolean(project.isPublic);
  const showCodeInShare = Boolean(project.showCodeInShare);
  const shareId = project.shareId || '';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const shareUrl = shareId ? `${origin}/s/${shareId}` : '';
  const embedUrl = shareId ? `${origin}/embed/${shareId}` : '';
  const iframeSnippet = embedUrl
    ? `<iframe src="${embedUrl}" width="100%" height="640" style="border:0;border-radius:12px;" loading="lazy" title="${String(
        project.name || 'CodeAtlas Map'
      ).replace(/"/g, '&quot;')}"></iframe>`
    : '';

  async function patchShare(payload) {
    setSaving(true);
    setError('');
    try {
      const res = await api.patch(`/api/projects/${project._id}/share`, payload);
      if (res.data?.project && onProjectUpdated) {
        onProjectUpdated(res.data.project);
      }
      if (payload.isPublic === true) toast.success('Public share link enabled.');
      else if (payload.isPublic === false) toast.info('Public share link disabled (returns 404).');
      else if (payload.regenerateShareId) toast.success('Share link rotated.');
      else if (typeof payload.showCodeInShare === 'boolean') {
        toast.info(payload.showCodeInShare ? 'Source code visible in shared view.' : 'Source code hidden in shared view.');
      }
    } catch (err) {
      const msg = extractApiErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function copyText(text, key) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(key);
      toast.success(key === 'iframe' ? 'Iframe embed snippet copied.' : 'Share URL copied.');
      setTimeout(() => setCopiedField(''), 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share project"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16 }}
        className="qdt-dark-card w-full max-w-lg rounded-2xl border border-white/12 bg-[#0D1012]/98 p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#67E8F9]/35 bg-[#67E8F9]/12 text-[#67E8F9]">
              <Share2 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-white">
                Share &amp; Embed Architecture
              </h2>
              <p className="text-xs text-zinc-400">
                Projects are private by default unless public sharing is enabled.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/8 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          {/* Toggle 1: Public Sharing */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-medium text-white">
                {isPublic ? (
                  <Globe className="h-4 w-4 text-[#34D399]" />
                ) : (
                  <Lock className="h-4 w-4 text-zinc-400" />
                )}
                Public read-only link
              </div>
              <p className="mt-0.5 text-xs text-zinc-400">
                Anyone with the unguessable share URL can view map, flows, saved storyboards, and the guided tour.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isPublic}
              disabled={saving}
              onClick={() => patchShare({ isPublic: !isPublic })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                isPublic ? 'bg-[#67E8F9]' : 'bg-zinc-700'
              } disabled:opacity-60`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition ${
                  isPublic ? 'translate-x-6 bg-[#101213]' : 'translate-x-1 bg-white'
                }`}
              />
            </button>
          </div>

          {/* Toggle 2: Show Code */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-medium text-white">
                <Code2 className="h-4 w-4 text-[#34D399]" />
                Show source code in shared view
              </div>
              <p className="mt-0.5 text-xs text-zinc-400">
                When off, visitors only see diagrams, narrations, and line-number references.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={showCodeInShare}
              disabled={saving}
              onClick={() => patchShare({ showCodeInShare: !showCodeInShare })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                showCodeInShare ? 'bg-[#34D399]' : 'bg-zinc-700'
              } disabled:opacity-60`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition ${
                  showCodeInShare ? 'translate-x-6 bg-[#101213]' : 'translate-x-1 bg-white'
                }`}
              />
            </button>
          </div>
        </div>

        {saving && (
          <div className="mt-3 flex items-center gap-2 text-xs text-zinc-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#67E8F9]" />
            Updating sharing settings...
          </div>
        )}

        {error && (
          <p className="mt-3 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}

        {isPublic && shareId ? (
          <div className="mt-5 space-y-4 border-t border-white/8 pt-4">
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-300">
                  Public Share URL
                </label>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => patchShare({ regenerateShareId: true })}
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-[#67E8F9] disabled:opacity-50"
                >
                  <RefreshCw className="h-3 w-3" />
                  Rotate link
                </button>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  aria-label="Public share URL"
                  className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0B0D0E] px-3 py-2 font-mono text-xs text-zinc-200 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => copyText(shareUrl, 'shareUrl')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 hover:border-[#67E8F9]/50 hover:text-white"
                >
                  {copiedField === 'shareUrl' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#34D399]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
                <a
                  href={`/s/${shareId}`}
                  target="_blank"
                  rel="noreferrer"
                  title="Open shared page in new tab"
                  className="inline-flex shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-200 hover:border-[#67E8F9]/50 hover:text-[#67E8F9]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-300">
                  Embed Iframe Snippet
                </label>
                <a
                  href={`/embed/${shareId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[11px] text-[#67E8F9] hover:underline"
                >
                  Preview embed
                </a>
              </div>
              <textarea
                readOnly
                rows={3}
                value={iframeSnippet}
                aria-label="Embed iframe HTML snippet"
                className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0B0D0E] px-3 py-2 font-mono text-[11px] text-zinc-300 focus:outline-none"
              />
              <div className="mt-1.5 flex justify-end">
                <button
                  type="button"
                  onClick={() => copyText(iframeSnippet, 'iframe')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#67E8F9]/50 hover:text-white"
                >
                  {copiedField === 'iframe' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Iframe copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy iframe snippet
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-white/8 bg-white/[0.02] px-4 py-3 text-xs text-zinc-400">
            Turn on &ldquo;Public read-only link&rdquo; to generate a shareable URL and iframe embed snippet. Turning sharing off immediately returns 404 on public links.
          </div>
        )}
      </motion.div>
    </div>
  );
}
