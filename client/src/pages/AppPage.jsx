import { useCallback, useEffect, useState } from 'react';
import { useAuth, useUser } from '@clerk/react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  FolderGit2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { api, extractApiErrorMessage } from '../lib/api';

/**
 * Protected workspace page verifying authenticated /api/me communication.
 */
export default function AppPage() {
  const { isLoaded } = useAuth();
  const { user } = useUser();

  const [meData, setMeData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchMe = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/api/me', { signal });
      setMeData(response.data ?? null);
    } catch (err) {
      if (err?.code === 'ERR_CANCELED') {
        return;
      }
      setError(extractApiErrorMessage(err));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isLoaded) {
      return undefined;
    }

    const controller = new AbortController();
    fetchMe(controller.signal);

    return () => controller.abort();
  }, [isLoaded, fetchMe]);

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-wider text-[#7C5CFF]">
              Protected Workspace
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {user?.firstName
                ? `Welcome, ${user.firstName}`
                : 'CodeAtlas Workspace'}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => fetchMe()}
            disabled={loading}
            className="glass-panel inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-zinc-200 transition hover:border-[#7C5CFF]/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 text-[#22D3EE] ${loading ? 'animate-spin' : ''}`}
            />
            Verify API session
          </button>
        </div>

        <section className="glass-panel rounded-2xl p-6">
          <div className="flex items-center gap-3 border-b border-white/8 pb-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7C5CFF]/15 text-[#7C5CFF]">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-medium text-white">
                API Authentication Status
              </h2>
              <p className="text-xs text-zinc-400">
                Verified via <code className="font-mono text-zinc-300">GET /api/me</code>{' '}
                with Clerk Bearer token
              </p>
            </div>
          </div>

          {loading && (
            <div className="flex items-center gap-3 py-8 text-sm text-zinc-300">
              <Loader2 className="h-4 w-4 animate-spin text-[#7C5CFF]" />
              <span>Fetching verified user profile from backend...</span>
            </div>
          )}

          {!loading && error && (
            <div className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-red-200">
                    Failed to reach /api/me
                  </p>
                  <p className="mt-1 text-xs text-red-300/90">{error}</p>
                </div>
                <button
                  type="button"
                  onClick={() => fetchMe()}
                  className="rounded-lg border border-red-400/30 bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-100 transition hover:bg-red-500/30"
                >
                  Retry
                </button>
              </div>
            </div>
          )}

          {!loading && !error && !meData?.userId && (
            <div className="mt-5 rounded-xl border border-white/8 bg-white/3 p-6 text-center text-sm text-zinc-400">
              No user record returned by the server yet. Click &ldquo;Verify API
              session&rdquo; to retry.
            </div>
          )}

          {!loading && !error && meData?.userId && (
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="glass-panel-subtle rounded-xl p-4">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <UserCheck className="h-4 w-4 text-[#22D3EE]" />
                  <span>Verified Clerk User ID</span>
                </div>
                <p className="mt-2 break-all font-mono text-sm font-medium text-white">
                  {meData.userId}
                </p>
              </div>

              <div className="glass-panel-subtle rounded-xl p-4">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>MongoDB User Sync</span>
                </div>
                <p className="mt-2 font-mono text-sm text-zinc-200">
                  {meData.createdAt
                    ? new Date(meData.createdAt).toLocaleString()
                    : 'Synced'}
                </p>
              </div>
            </div>
          )}
        </section>

        <section className="glass-panel-subtle rounded-2xl p-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[#7C5CFF]">
            <FolderGit2 className="h-5 w-5" />
          </div>
          <h3 className="mt-4 text-base font-medium text-white">
            No projects yet
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-400">
            Foundation auth and API connectivity are active. Project ingestion
            (folder, ZIP, and public GitHub URL) arrives in Phase 1.
          </p>
        </section>
      </motion.div>
    </main>
  );
}
