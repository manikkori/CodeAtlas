import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Code2,
  Compass,
  Database,
  Download,
  FileArchive,
  Folder,
  GitBranch,
  GitMerge,
  GraduationCap,
  LayoutGrid,
  Loader2,
  MessageSquareText,
  Network,
  Radar,
  Route,
  Share2,
} from 'lucide-react';
import { Link, useParams } from 'react-router';
import ExplorerWorkspaceShell from '../components/ExplorerWorkspaceShell';
import { useToast } from '../components/ToastProvider';
import ArchitectureView from '../features/architecture/ArchitectureView';
import AskView from '../features/ask/AskView';
import ExportModal from '../features/export/ExportModal';
import FlowsView from '../features/flows/FlowsView';
import ApiMapView from '../features/insights/ApiMapView';
import BlastRadiusView from '../features/insights/BlastRadiusView';
import DataModelView from '../features/insights/DataModelView';
import HealthView from '../features/insights/HealthView';
import InterviewView from '../features/interview/InterviewView';
import OverviewTab from '../features/overview/OverviewTab';
import ShareModal from '../features/share/ShareModal';
import GuidedTourModal from '../features/tour/GuidedTourModal';
import CodeViewer from '../features/viewer/CodeViewer';
import FileTree from '../features/viewer/FileTree';
import { api, extractApiErrorMessage } from '../lib/api';
import { formatBytes } from '../lib/projectFilter';

const WORKSPACE_GROUPS = [
  {
    title: 'Explore',
    items: [
      { id: 'overview', label: 'Overview', hint: 'Stats & flows', icon: LayoutGrid },
      { id: 'architecture', label: 'Architecture', hint: 'Lane map', icon: Network },
      { id: 'flows', label: 'Flows', hint: 'Animated traces', icon: GitMerge },
    ],
  },
  {
    title: 'AI & Prep',
    items: [
      { id: 'ask', label: 'Ask AI', hint: 'Q&A storyboards', icon: MessageSquareText },
      { id: 'interview', label: 'Interview', hint: '10 Q&As + pitch', icon: GraduationCap },
    ],
  },
  {
    title: 'Diagnostics',
    items: [
      { id: 'blast', label: 'Blast radius', hint: 'Impact trace', icon: Radar },
      { id: 'data-model', label: 'Data model', hint: 'Schema ER', icon: Database },
      { id: 'api-map', label: 'API map', hint: 'Auth & routes', icon: Route },
      { id: 'health', label: 'Health', hint: 'Cycles & LOC', icon: Activity },
      { id: 'files', label: 'Files', hint: 'Source viewer', icon: Code2 },
    ],
  },
];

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
 * Project explorer page with Overview tab (stats + flows) and Files Monaco viewer (/app/projects/:id).
 */
export default function ProjectPage() {
  const { id } = useParams();
  const toast = useToast();

  const [project, setProject] = useState(null);
  const [treeData, setTreeData] = useState({ files: [], tree: [] });
  const [loadingProject, setLoadingProject] = useState(true);
  const [projectError, setProjectError] = useState('');

  const [activeTab, setActiveTab] = useState('architecture');
  const [requestedFlowId, setRequestedFlowId] = useState('');
  const [requestedNodeTarget, setRequestedNodeTarget] = useState(null);
  const [graph, setGraph] = useState(null);
  const [loadingGraph, setLoadingGraph] = useState(true);
  const [graphError, setGraphError] = useState('');
  const [analyzing, setAnalyzing] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [openTabs, setOpenTabs] = useState([]);
  const [activePath, setActivePath] = useState('');
  const [fileCache, setFileCache] = useState({});
  const [loadingPaths, setLoadingPaths] = useState({});
  const [errorPaths, setErrorPaths] = useState({});

  const [tourOpen, setTourOpen] = useState(false);
  const [tourData, setTourData] = useState(null);
  const [loadingTour, setLoadingTour] = useState(false);
  const [tourError, setTourError] = useState('');
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);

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

  const handleOpenFileInCode = useCallback(
    (filePath) => {
      setActiveTab('files');
      handleOpenFile(filePath);
    },
    [handleOpenFile]
  );

  const handlePlayFlowFromOverview = useCallback((flowId) => {
    setRequestedFlowId(flowId);
    setActiveTab('flows');
  }, []);

  const handleShowNodeInMapAndCode = useCallback((nodeId) => {
    if (!nodeId) return;
    setRequestedNodeTarget({ nodeId, seq: Date.now() });
    setActiveTab('architecture');
  }, []);

  const handleRunAnalysis = useCallback(async () => {
    setAnalyzing(true);
    setGraphError('');
    try {
      const res = await api.post(`/api/projects/${id}/analyze`, null, {
        timeout: 60000,
      });
      if (res.data.project) {
        setProject(res.data.project);
      }
      setGraph(res.data.graph || null);
      setTourData(null);
      toast.success('Static analysis complete.');
    } catch (err) {
      const msg = extractApiErrorMessage(err);
      setGraphError(msg);
      toast.error(msg);
    } finally {
      setAnalyzing(false);
    }
  }, [id, toast]);

  const handleOpenTour = useCallback(
    async (refresh = false) => {
      setTourOpen(true);
      if (!refresh && tourData) return;
      setLoadingTour(true);
      setTourError('');
      try {
        const res = await api.post(
          `/api/projects/${id}/tour`,
          { refresh },
          { timeout: 60000 }
        );
        setTourData(res.data?.storyboard || null);
      } catch (err) {
        setTourError(extractApiErrorMessage(err));
      } finally {
        setLoadingTour(false);
      }
    },
    [id, tourData]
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
      setLoadingGraph(true);
      setProjectError('');
      setGraphError('');
      setGraph(null);
      setTourData(null);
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

        api
          .get(`/api/projects/${id}/graph`, { signal: controller.signal })
          .then((graphRes) => {
            if (!active) return;
            setGraph(graphRes.data.graph || null);
            setLoadingGraph(false);
          })
          .catch((err) => {
            if (!active || err?.code === 'ERR_CANCELED') return;
            if (err?.response?.status !== 404) {
              setGraphError(extractApiErrorMessage(err));
            }
            setLoadingGraph(false);
          });
      } catch (err) {
        if (!active || err?.code === 'ERR_CANCELED') return;
        setProjectError(extractApiErrorMessage(err));
        setLoadingGraph(false);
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
      <main
        aria-busy="true"
        aria-label="Loading project explorer"
        className="flex h-[calc(100vh-4rem)] flex-col bg-[#101213]"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0D1012]/90 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="h-8 w-20 animate-pulse rounded-lg bg-white/8" />
            <div className="h-7 w-7 animate-pulse rounded-lg bg-[#67E8F9]/20" />
            <div className="h-5 w-40 animate-pulse rounded bg-white/10" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-24 animate-pulse rounded-lg bg-[#67E8F9]/20" />
            <div className="h-8 w-18 animate-pulse rounded-lg bg-white/8" />
          </div>
        </div>
        <div className="flex flex-1 gap-4 p-4">
          <div className="hidden w-64 animate-pulse rounded-2xl border border-white/[0.08] bg-[#0C0F11]/70 md:block" />
          <div className="flex flex-1 items-center justify-center rounded-2xl border border-white/[0.08] bg-[#0C0F11]/50">
            <div className="qdt-dark-card flex items-center gap-3 rounded-2xl px-6 py-4 text-sm text-zinc-200">
              <Loader2 className="h-4 w-4 animate-spin text-[#67E8F9]" />
              <span>Loading project explorer...</span>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (projectError || !project) {
    return (
      <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4">
        <div className="qdt-dark-card w-full max-w-md rounded-2xl p-6 text-center">
          <AlertCircle className="mx-auto h-7 w-7 text-red-400" />
          <h1 className="mt-3 text-lg font-semibold text-white">
            Unable to open project
          </h1>
          <p className="mt-2 text-sm text-red-300/90">
            {projectError || 'Project could not be found.'}
          </p>
          <Link
            to="/app"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#101213] transition hover:bg-[#67E8F9]"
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
    <>
      <ExplorerWorkspaceShell
        title={project.name}
        subtitle={`${project.stats?.fileCount || 0} files · ${project.stats?.totalLines || 0} lines · ${formatBytes(
          project.stats?.totalSize || 0
        )}`}
        titleBadge={
          <span className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#67E8F9]/12 text-[#67E8F9] sm:inline-flex">
            <SourceIcon className="h-3.5 w-3.5" />
          </span>
        }
        leftAction={
          <Link
            to="/app"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-[#67E8F9]/50 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Projects</span>
          </Link>
        }
        groups={WORKSPACE_GROUPS}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        headerActions={
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => handleOpenTour(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-[#101213] shadow-sm transition hover:bg-[#67E8F9]"
            >
              <Compass className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Guided tour</span>
              <span className="sm:hidden">Tour</span>
            </button>

            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              aria-label="Share project"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                project.isPublic
                  ? 'border-[#34D399]/40 bg-[#34D399]/12 text-[#34D399] hover:bg-[#34D399]/20'
                  : 'border-white/10 bg-white/[0.04] text-zinc-200 hover:border-white/25 hover:text-white'
              }`}
            >
              <Share2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {project.isPublic ? 'Shared' : 'Share'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              aria-label="Export project diagrams or documentation"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-[#67E8F9]/50 hover:text-white"
            >
              <Download className="h-3.5 w-3.5 text-[#67E8F9]" />
              <span className="hidden sm:inline">Export</span>
            </button>
          </div>
        }
      >

      {activeTab === 'overview' && (
        <OverviewTab
          project={project}
          graph={graph}
          loadingGraph={loadingGraph}
          graphError={graphError}
          analyzing={analyzing}
          onRunAnalysis={handleRunAnalysis}
          onOpenFileInCode={handleOpenFileInCode}
          onPlayFlow={handlePlayFlowFromOverview}
        />
      )}

      {activeTab === 'architecture' && (
        <ArchitectureView
          projectId={id}
          graph={graph}
          loadingGraph={loadingGraph}
          graphError={graphError}
          analyzing={analyzing}
          onRunAnalysis={handleRunAnalysis}
          requestedNodeTarget={requestedNodeTarget}
          fileCache={fileCache}
          loadingPaths={loadingPaths}
          errorPaths={errorPaths}
          onLoadFile={loadFile}
          onOpenInFiles={handleOpenFileInCode}
        />
      )}

      {activeTab === 'flows' && (
        <FlowsView
          graph={graph}
          loadingGraph={loadingGraph}
          graphError={graphError}
          analyzing={analyzing}
          onRunAnalysis={handleRunAnalysis}
          initialFlowId={requestedFlowId}
          fileCache={fileCache}
          loadingPaths={loadingPaths}
          errorPaths={errorPaths}
          onLoadFile={loadFile}
          onOpenInFiles={handleOpenFileInCode}
        />
      )}

      {activeTab === 'ask' && (
        <AskView
          projectId={id}
          graph={graph}
          loadingGraph={loadingGraph}
          graphError={graphError}
          analyzing={analyzing}
          onRunAnalysis={handleRunAnalysis}
          fileCache={fileCache}
          loadingPaths={loadingPaths}
          errorPaths={errorPaths}
          onLoadFile={loadFile}
          onOpenInFiles={handleOpenFileInCode}
        />
      )}

      {activeTab === 'interview' && (
        <InterviewView
          projectId={id}
          graph={graph}
          loadingGraph={loadingGraph}
          graphError={graphError}
          analyzing={analyzing}
          onRunAnalysis={handleRunAnalysis}
          onShowInCode={handleShowNodeInMapAndCode}
          onOpenInFiles={handleOpenFileInCode}
        />
      )}

      {activeTab === 'blast' && (
        <BlastRadiusView
          graph={graph}
          loadingGraph={loadingGraph}
          graphError={graphError}
          analyzing={analyzing}
          onRunAnalysis={handleRunAnalysis}
          onOpenInFiles={handleOpenFileInCode}
        />
      )}

      {activeTab === 'data-model' && (
        <DataModelView
          graph={graph}
          loadingGraph={loadingGraph}
          graphError={graphError}
          analyzing={analyzing}
          onRunAnalysis={handleRunAnalysis}
          onOpenInFiles={handleOpenFileInCode}
        />
      )}

      {activeTab === 'api-map' && (
        <ApiMapView
          graph={graph}
          loadingGraph={loadingGraph}
          graphError={graphError}
          analyzing={analyzing}
          onRunAnalysis={handleRunAnalysis}
          onOpenInFiles={handleOpenFileInCode}
        />
      )}

      {activeTab === 'health' && (
        <HealthView
          graph={graph}
          loadingGraph={loadingGraph}
          graphError={graphError}
          analyzing={analyzing}
          onRunAnalysis={handleRunAnalysis}
          onOpenInFiles={handleOpenFileInCode}
        />
      )}

      {activeTab === 'files' && (
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
          <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0D1012] px-3 py-1.5 md:hidden">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-medium text-zinc-200"
            >
              <Folder className="h-3.5 w-3.5 text-[#67E8F9]" />
              {sidebarOpen ? 'Hide file tree' : 'Browse files'}
            </button>
            {activePath && (
              <span className="truncate pl-2 font-mono text-[11px] text-zinc-400">
                {activePath}
              </span>
            )}
          </div>

          {sidebarOpen && (
            <aside className="max-h-64 shrink-0 overflow-y-auto border-b border-white/[0.08] bg-[#0B0D0F] md:max-h-none md:w-68 md:border-r md:border-b-0">
              <FileTree
                key={id}
                tree={treeData.tree}
                files={treeData.files}
                activePath={activePath}
                onSelectFile={handleOpenFile}
              />
            </aside>
          )}

          <section className="min-h-0 min-w-0 flex-1">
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
      )}
      </ExplorerWorkspaceShell>

      <GuidedTourModal
        isOpen={tourOpen}
        onClose={() => setTourOpen(false)}
        projectName={project.name}
        graph={graph}
        tour={tourData}
        loading={loadingTour}
        error={tourError}
        canRefresh
        onRefreshTour={() => handleOpenTour(true)}
        showCode
        fileCache={fileCache}
        loadingPaths={loadingPaths}
        errorPaths={errorPaths}
        onLoadFile={loadFile}
        onOpenInFiles={handleOpenFileInCode}
      />

      <ShareModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        project={project}
        onProjectUpdated={(updated) => setProject(updated)}
      />

      <ExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        project={project}
        activeTab={activeTab}
        onSwitchToArchitecture={() => setActiveTab('architecture')}
      />
    </>
  );
}
