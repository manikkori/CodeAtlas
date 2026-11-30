import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Compass,
  ExternalLink,
  GitMerge,
  Loader2,
  Lock,
  Network,
  Play,
} from 'lucide-react';
import { useParams } from 'react-router';
import ArchitectureView from '../features/architecture/ArchitectureView';
import FlowsView from '../features/flows/FlowsView';
import GuidedTourModal from '../features/tour/GuidedTourModal';
import { api, extractApiErrorMessage } from '../lib/api';

/**
 * Minimal-chrome embed view (/embed/:shareId) permitted inside iframes.
 */
export default function EmbedProjectPage() {
  const { shareId } = useParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('architecture'); // 'architecture' | 'flows'
  const [tourOpen, setTourOpen] = useState(false);

  const [fileCache, setFileCache] = useState({});
  const [loadingPaths, setLoadingPaths] = useState({});
  const [errorPaths, setErrorPaths] = useState({});

  const showCode = Boolean(data?.project?.showCodeInShare);

  const loadShare = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/api/share/${encodeURIComponent(shareId)}`, {
        skipAuth: true,
      });
      setData(res.data);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [shareId]);

  useEffect(() => {
    loadShare();
  }, [loadShare]);

  const loadSharedFile = useCallback(
    async (filePath) => {
      if (!showCode || !filePath || fileCache[filePath]) return;
      setLoadingPaths((prev) => ({ ...prev, [filePath]: true }));
      setErrorPaths((prev) => ({ ...prev, [filePath]: '' }));
      try {
        const res = await api.get(`/api/share/${encodeURIComponent(shareId)}/file`, {
          params: { path: filePath },
          skipAuth: true,
        });
        setFileCache((prev) => ({ ...prev, [filePath]: res.data.file }));
      } catch (err) {
        setErrorPaths((prev) => ({
          ...prev,
          [filePath]: extractApiErrorMessage(err),
        }));
      } finally {
        setLoadingPaths((prev) => ({ ...prev, [filePath]: false }));
      }
    },
    [shareId, showCode, fileCache]
  );

  if (loading) {
    return (
      <main className="flex h-screen w-screen items-center justify-center bg-[#101213] p-4">
        <div className="qdt-dark-card flex items-center gap-3 rounded-xl px-5 py-3 text-xs text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-[#67E8F9]" />
          <span>Loading embedded CodeAtlas map...</span>
        </div>
      </main>
    );
  }

  if (error || !data?.project) {
    return (
      <main className="flex h-screen w-screen items-center justify-center bg-[#101213] p-4">
        <div className="qdt-dark-card max-w-sm rounded-2xl p-6 text-center">
          <AlertCircle className="mx-auto h-6 w-6 text-red-400" />
          <h1 className="mt-2.5 text-sm font-semibold text-white">
            Embedded project unavailable
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            {error || 'This share link has expired or sharing is disabled.'}
          </p>
        </div>
      </main>
    );
  }

  const { project, graph, tour } = data;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#101213]">
      {/* Minimal chrome embed bar */}
      <header className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0B0D0F]/95 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#67E8F9]/35 bg-[#67E8F9]/12 text-[#67E8F9]">
            <Compass className="h-3.5 w-3.5" />
          </span>
          <span className="truncate text-xs font-semibold text-white">
            {project.name}
          </span>
          {!showCode && (
            <span className="hidden items-center gap-1 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 sm:inline-flex">
              <Lock className="h-2.5 w-2.5" />
              Code hidden
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode('architecture')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
              mode === 'architecture'
                ? 'bg-[#67E8F9] text-[#101213]'
                : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
            }`}
          >
            <Network className="h-3.5 w-3.5" />
            Map
          </button>

          <button
            type="button"
            onClick={() => setMode('flows')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
              mode === 'flows'
                ? 'bg-[#67E8F9] text-[#101213]'
                : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
            }`}
          >
            <GitMerge className="h-3.5 w-3.5" />
            Flows
          </button>

          {tour && (
            <button
              type="button"
              onClick={() => setTourOpen(true)}
              className="inline-flex items-center gap-1 rounded-md border border-[#34D399]/35 bg-[#34D399]/12 px-2.5 py-1 text-xs font-medium text-[#34D399] transition hover:bg-[#34D399]/20"
            >
              <Play className="h-3 w-3" />
              Tour
            </button>
          )}

          <a
            href={`/s/${shareId}`}
            target="_blank"
            rel="noreferrer"
            title="Open full CodeAtlas shared explorer"
            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/4 px-2 py-1 text-[11px] text-zinc-300 hover:border-white/25 hover:text-white"
          >
            <ExternalLink className="h-3 w-3" />
            Open
          </a>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {mode === 'architecture' ? (
          <ArchitectureView
            projectId={`embed-${shareId}`}
            graph={graph}
            loadingGraph={false}
            graphError=""
            analyzing={false}
            readOnly
            showCode={showCode}
            fileCache={fileCache}
            loadingPaths={loadingPaths}
            errorPaths={errorPaths}
            onLoadFile={loadSharedFile}
          />
        ) : (
          <FlowsView
            graph={graph}
            loadingGraph={false}
            graphError=""
            analyzing={false}
            showCode={showCode}
            fileCache={fileCache}
            loadingPaths={loadingPaths}
            errorPaths={errorPaths}
            onLoadFile={loadSharedFile}
          />
        )}
      </div>

      <GuidedTourModal
        isOpen={tourOpen}
        onClose={() => setTourOpen(false)}
        projectName={project.name}
        graph={graph}
        tour={tour}
        showCode={showCode}
        fileCache={fileCache}
        loadingPaths={loadingPaths}
        errorPaths={errorPaths}
        onLoadFile={loadSharedFile}
      />
    </div>
  );
}
