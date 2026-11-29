import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  FileArchive,
  Folder,
  GitBranch,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { Link, useParams } from 'react-router';
import CodeViewer from '../features/viewer/CodeViewer';
import FileTree from '../features/viewer/FileTree';
import { api, extractApiErrorMessage } from '../lib/api';
import { formatBytes } from '../lib/projectFilter';

const SOURCE_ICON_MAP = {
  folder: Folder,
  zip: FileArchive,
  github: GitBranch,
};

function pickInitialFilePath(files) {
  if (!files || files.length === 0) return '';
  const preferred = [
    'package.json',
    'README.md',
    'readme.md',
    'src/App.jsx',
    'src/index.js',
    'server/src/server.js',
  ];
  for (const candidate of preferred) {
    const match = files.find((f) => f.path === candidate);
    if (match) return match.path;
  }
  const codeFile = files.find((f) =>
    ['javascript', 'typescript'].includes(f.language)
  );
  return (codeFile || files[0]).path;
}

/**
 * Project file explorer and tabbed Monaco code viewer (/app/projects/:id).
 */
export default function ProjectPage() {
  const { id } = useParams();

  const [project, setProject] = useState(null);
  const [treeData, setTreeData] = useState({ files: [], tree: [] });
  const [loadingProject, setLoadingProject] = useState(true);
  const [projectError, setProjectError] = useState('');

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [openTabs, setOpenTabs] = useState([]);
  const [activePath, setActivePath] = useState('');
  const [fileCache, setFileCache] = useState({});
  const [loadingPaths, setLoadingPaths] = useState({});
  const [errorPaths, setErrorPaths] = useState({});

  const loadFile = useCallback(
    async (filePath) => {
      if (!filePath || fileCache[filePath]) return;

      setLoadingPaths((prev) => ({ ...prev, [filePath]: true }));
      setErrorPaths((prev) => ({ ...prev, [filePath]: '' }));

      try {
        const res = await api.get(`/api/projects/${id}/file`, {
          params: { path: filePath },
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
    [id, fileCache]
  );

  const handleOpenFile = useCallback(
    (filePath) => {
      setOpenTabs((prev) => (prev.includes(filePath) ? prev : [...prev, filePath]));
      setActivePath(filePath);
      loadFile(filePath);
    },
    [loadFile]
  );

  function handleCloseTab(targetPath) {
    setOpenTabs((prev) => {
      const idx = prev.indexOf(targetPath);
      const nextTabs = prev.filter((p) => p !== targetPath);
      if (activePath === targetPath) {
        const nextActive = nextTabs[idx] || nextTabs[idx - 1] || '';
        setActivePath(nextActive);
      }
      return nextTabs;
    });
  }

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadProjectAndTree() {
      setLoadingProject(true);
      setProjectError('');
      setOpenTabs([]);
      setActivePath('');
      setFileCache({});

      try {
        const [projectRes, treeRes] = await Promise.all([
          api.get(`/api/projects/${id}`, { signal: controller.signal }),
          api.get(`/api/projects/${id}/tree`, { signal: controller.signal }),
        ]);

        if (!active) return;

        const loadedProject = projectRes.data.project;
        const files = treeRes.data.files || [];
        const tree = treeRes.data.tree || [];

        setProject(loadedProject);
        setTreeData({ files, tree });

        const initialPath = pickInitialFilePath(files);
        if (initialPath) {
          setOpenTabs([initialPath]);
          setActivePath(initialPath);
          setLoadingPaths({ [initialPath]: true });
          api
            .get(`/api/projects/${id}/file`, {
              params: { path: initialPath },
              signal: controller.signal,
            })
            .then((fileRes) => {
              if (!active) return;
              setFileCache({ [initialPath]: fileRes.data.file });
              setLoadingPaths({ [initialPath]: false });
            })
            .catch((err) => {
              if (!active || err?.code === 'ERR_CANCELED') return;
              setErrorPaths({ [initialPath]: extractApiErrorMessage(err) });
              setLoadingPaths({ [initialPath]: false });
            });
        }
      } catch (err) {
        if (!active || err?.code === 'ERR_CANCELED') return;
        setProjectError(extractApiErrorMessage(err));
      } finally {
        if (active) {
          setLoadingProject(false);
        }
      }
    }

    loadProjectAndTree();

    return () => {
      active = false;
      controller.abort();
    };
  }, [id]);

  if (loadingProject) {
    return (
      <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4">
        <div className="glass-panel flex items-center gap-3 rounded-2xl px-6 py-4 text-sm text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-[#7C5CFF]" />
          <span>Loading project explorer...</span>
        </div>
      </main>
    );
  }

  if (projectError || !project) {
    return (
      <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4">
        <div className="glass-panel w-full max-w-md rounded-2xl p-6 text-center">
          <AlertCircle className="mx-auto h-7 w-7 text-red-400" />
          <h1 className="mt-3 text-lg font-semibold text-white">
            Unable to open project
          </h1>
          <p className="mt-2 text-sm text-red-300/90">
            {projectError || 'Project could not be found.'}
          </p>
          <Link
            to="/app"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#6D4AFF]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to projects
          </Link>
        </div>
      </main>
    );
  }

  const SourceIcon = SOURCE_ICON_MAP[project.sourceType] || Folder;

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col bg-[#090A0F]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#0E1017]/90 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/app"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/4 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Projects
          </Link>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={sidebarOpen ? 'Collapse file tree' : 'Expand file tree'}
            className="rounded-lg border border-white/10 bg-white/4 p-1.5 text-zinc-300 transition hover:border-[#7C5CFF]/50 hover:text-white"
          >
            {sidebarOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#7C5CFF]/15 text-[#7C5CFF]">
              <SourceIcon className="h-4 w-4" />
            </span>
            <h1 className="truncate text-sm font-semibold text-white">
              {project.name}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs text-zinc-400">
          <span>{project.stats?.fileCount || 0} files</span>
          <span className="text-zinc-600">|</span>
          <span>{project.stats?.totalLines || 0} lines</span>
          <span className="hidden text-zinc-600 sm:inline">|</span>
          <span className="hidden sm:inline">
            {formatBytes(project.stats?.totalSize || 0)}
          </span>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {sidebarOpen && (
          <aside className="w-72 shrink-0 border-r border-white/8 bg-[#0C0E14]">
            <FileTree
              key={id}
              tree={treeData.tree}
              files={treeData.files}
              activePath={activePath}
              onSelectFile={handleOpenFile}
            />
          </aside>
        )}

        <section className="min-w-0 flex-1">
          <CodeViewer
            openTabs={openTabs}
            activePath={activePath}
            fileCache={fileCache}
            loadingPaths={loadingPaths}
            errorPaths={errorPaths}
            onSelectTab={setActivePath}
            onCloseTab={handleCloseTab}
            onRetryFile={loadFile}
          />
        </section>
      </div>
    </div>
  );
}
