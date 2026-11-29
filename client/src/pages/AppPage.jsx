import { useCallback, useEffect, useState } from 'react';
import { useAuth, useUser } from '@clerk/react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  FileArchive,
  Folder,
  FolderPlus,
  GitBranch,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { useToast } from '../components/ToastProvider';
import NewProjectModal from '../features/projects/NewProjectModal';
import { api, extractApiErrorMessage } from '../lib/api';
import { formatBytes, MAX_PROJECTS_PER_USER } from '../lib/projectFilter';

const SOURCE_META = {
  folder: { label: 'Folder', icon: Folder },
  zip: { label: 'ZIP', icon: FileArchive },
  github: { label: 'GitHub', icon: GitBranch },
};

/**
 * Protected workspace dashboard listing the user's ingested projects.
 */
export default function AppPage() {
  const { isLoaded } = useAuth();
  const { user } = useUser();
  const navigate = useNavigate();
  const toast = useToast();

  const [meData, setMeData] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const [actionError, setActionError] = useState('');

  const loadDashboard = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const [meRes, projectsRes] = await Promise.all([
        api.get('/api/me', { signal }),
        api.get('/api/projects', { signal }),
      ]);
      setMeData(meRes.data ?? null);
      setProjects(projectsRes.data?.projects || []);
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
    if (!isLoaded) return undefined;

    const controller = new AbortController();
    loadDashboard(controller.signal);
    return () => controller.abort();
  }, [isLoaded, loadDashboard]);

  async function handleDelete(projectId) {
    setActionError('');
    setDeletingId(projectId);
    try {
      await api.delete(`/api/projects/${projectId}`);
      setProjects((prev) => prev.filter((p) => p._id !== projectId));
      setConfirmDeleteId('');
      toast.info('Project deleted.');
    } catch (err) {
      const msg = extractApiErrorMessage(err);
      setActionError(msg);
      toast.error(msg);
    } finally {
      setDeletingId('');
    }
  }

  function handleCreated(project) {
    setModalOpen(false);
    setProjects((prev) => [project, ...prev]);
    toast.success(`Imported "${project.name}".`);
    navigate(`/app/projects/${project._id}`);
  }

  const atLimit = projects.length >= MAX_PROJECTS_PER_USER;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <ShieldCheck className="h-3.5 w-3.5 text-[#22D3EE]" />
              <span className="font-mono uppercase tracking-wider text-[#7C5CFF]">
                Workspace
              </span>
              {meData?.userId && (
                <span className="hidden font-mono text-zinc-500 sm:inline">
                  ({meData.userId})
                </span>
              )}
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {user?.firstName
                ? `${user.firstName}'s Projects`
                : 'Your Projects'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="glass-panel-subtle rounded-xl px-3 py-2 font-mono text-xs text-zinc-300">
              {projects.length} / {MAX_PROJECTS_PER_USER} projects
            </span>

            <button
              type="button"
              onClick={() => loadDashboard()}
              disabled={loading}
              aria-label="Refresh projects"
              className="glass-panel inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-zinc-200 transition hover:border-white/20 hover:text-white disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 text-[#22D3EE] ${loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => {
                setActionError('');
                setModalOpen(true);
              }}
              disabled={atLimit}
              title={
                atLimit
                  ? `Delete a project first (max ${MAX_PROJECTS_PER_USER})`
                  : 'Create a new project'
              }
              className="inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-4 py-2 text-sm font-medium text-white shadow-lg shadow-[#7C5CFF]/25 transition hover:bg-[#6D4AFF] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              New project
            </button>
          </div>
        </div>

        {atLimit && (
          <div className="glass-panel-subtle rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-xs text-amber-200">
            You have reached the maximum of {MAX_PROJECTS_PER_USER} stored
            projects. Delete an existing project to import a new one.
          </div>
        )}

        {actionError && (
          <div className="flex items-center gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{actionError}</span>
          </div>
        )}

        {loading && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="glass-panel h-48 animate-pulse rounded-2xl p-5"
              >
                <div className="h-5 w-24 rounded bg-white/8" />
                <div className="mt-4 h-6 w-2/3 rounded bg-white/8" />
                <div className="mt-3 h-4 w-1/2 rounded bg-white/6" />
                <div className="mt-10 h-8 w-full rounded bg-white/6" />
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="glass-panel rounded-2xl border border-red-500/30 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                <div>
                  <p className="text-sm font-medium text-red-200">
                    Failed to load projects
                  </p>
                  <p className="mt-1 text-xs text-red-300/90">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => loadDashboard()}
                className="rounded-xl bg-[#7C5CFF] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#6D4AFF]"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {!loading && !error && projects.length === 0 && (
          <section className="glass-panel rounded-2xl p-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#7C5CFF]/35 bg-[#7C5CFF]/15 text-[#7C5CFF]">
              <FolderPlus className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-medium text-white">
              No projects yet
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-400">
              Upload a MERN folder, drop a ZIP archive, or import a public
              GitHub repository to browse files inside CodeAtlas.
            </p>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-5 py-2.5 text-sm font-medium text-white shadow-lg shadow-[#7C5CFF]/25 transition hover:bg-[#6D4AFF]"
            >
              <Plus className="h-4 w-4" />
              New project
            </button>
          </section>
        )}

        {!loading && !error && projects.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project, index) => {
              const sourceInfo = SOURCE_META[project.sourceType] || SOURCE_META.zip;
              const SourceIcon = sourceInfo.icon;
              const isConfirming = confirmDeleteId === project._id;
              const isDeleting = deletingId === project._id;

              return (
                <motion.article
                  key={project._id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: index * 0.04 }}
                  className="glass-panel flex flex-col justify-between rounded-2xl p-5 transition hover:border-[#7C5CFF]/40"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-medium text-zinc-300">
                        <SourceIcon className="h-3.5 w-3.5 text-[#7C5CFF]" />
                        {sourceInfo.label}
                      </span>
                      <span className="rounded-full border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#22D3EE]">
                        {project.status}
                      </span>
                    </div>

                    <h2 className="mt-4 truncate text-base font-semibold text-white">
                      {project.name}
                    </h2>
                    <p
                      title={project.sourceRef}
                      className="mt-1 truncate font-mono text-xs text-zinc-500"
                    >
                      {project.sourceRef || 'Local upload'}
                    </p>

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-white/6 bg-white/2 p-2.5 text-center">
                      <div>
                        <p className="font-mono text-xs font-semibold text-zinc-100">
                          {project.stats?.fileCount || 0}
                        </p>
                        <p className="text-[10px] text-zinc-500">Files</p>
                      </div>
                      <div>
                        <p className="font-mono text-xs font-semibold text-zinc-100">
                          {project.stats?.totalLines || 0}
                        </p>
                        <p className="text-[10px] text-zinc-500">Lines</p>
                      </div>
                      <div>
                        <p className="font-mono text-xs font-semibold text-zinc-100">
                          {formatBytes(project.stats?.totalSize || 0)}
                        </p>
                        <p className="text-[10px] text-zinc-500">Size</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-white/8 pt-4">
                    {isConfirming ? (
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-xs text-red-300">Delete?</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId('')}
                            className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/5"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleDelete(project._id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-500/80 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-500 disabled:opacity-60"
                          >
                            {isDeleting && (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            )}
                            Confirm
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(project._id)}
                          aria-label={`Delete ${project.name}`}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-red-500/10 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>

                        <Link
                          to={`/app/projects/${project._id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C5CFF]/15 px-3 py-1.5 text-xs font-medium text-zinc-100 ring-1 ring-[#7C5CFF]/40 transition hover:bg-[#7C5CFF] hover:text-white"
                        >
                          Open files
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </motion.div>

      <NewProjectModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={handleCreated}
      />
    </main>
  );
}
