import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  Code2,
  Compass,
  Database,
  FileCode2,
  GitMerge,
  LayoutGrid,
  Loader2,
  Lock,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Radar,
  Route,
} from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router';
import ArchitectureView from '../features/architecture/ArchitectureView';
import FlowsView from '../features/flows/FlowsView';
import FlowPlayer from '../features/flows/FlowPlayer';
import { buildPlayableFlow } from '../features/flows/flowNarration';
import ApiMapView from '../features/insights/ApiMapView';
import BlastRadiusView from '../features/insights/BlastRadiusView';
import DataModelView from '../features/insights/DataModelView';
import HealthView from '../features/insights/HealthView';
import OverviewTab from '../features/overview/OverviewTab';
import GuidedTourModal from '../features/tour/GuidedTourModal';
import CodeViewer from '../features/viewer/CodeViewer';
import FileTree from '../features/viewer/FileTree';
import { api, extractApiErrorMessage } from '../lib/api';

const BASE_TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'architecture', label: 'Architecture', icon: Network },
  { id: 'flows', label: 'Flows', icon: GitMerge },
  { id: 'storyboards', label: 'Storyboards', icon: BookOpen },
  { id: 'blast', label: 'Blast radius', icon: Radar },
  { id: 'data-model', label: 'Data model', icon: Database },
  { id: 'api-map', label: 'API map', icon: Route },
  { id: 'health', label: 'Health', icon: Activity },
];

const VALID_SHARED_TABS = new Set([
  'overview',
  'architecture',
  'flows',
  'storyboards',
  'blast',
  'data-model',
  'api-map',
  'health',
  'files',
]);

/**
 * Public unauthenticated read-only explorer for shared projects (/s/:shareId).
 */
export default function SharedProjectPage() {
  const { shareId } = useParams();
  const [searchParams] = useSearchParams();
  const initialTabParam = searchParams.get('tab');
  const initialTourParam = searchParams.get('tour') === '1';

  const [sharePayload, setSharePayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState(
    initialTabParam && VALID_SHARED_TABS.has(initialTabParam) ? initialTabParam : 'architecture'
  );
  const [requestedFlowId, setRequestedFlowId] = useState('');
  const [selectedBoardIndex, setSelectedBoardIndex] = useState(0);
  const [tourOpen, setTourOpen] = useState(initialTourParam);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [openTabs, setOpenTabs] = useState([]);
  const [activePath, setActivePath] = useState('');
  const [fileCache, setFileCache] = useState({});
  const [loadingPaths, setLoadingPaths] = useState({});
  const [errorPaths, setErrorPaths] = useState({});

  const showCode = Boolean(sharePayload?.project?.showCodeInShare);

  const loadShareData = useCallback(async () => {
    setLoading(true);
    setError('');
    setFileCache({});
    setOpenTabs([]);
    setActivePath('');
    try {
      const res = await api.get(`/api/share/${encodeURIComponent(shareId)}`, {
        skipAuth: true,
      });
      setSharePayload(res.data);
      const files = res.data?.files || [];
      if (res.data?.project?.showCodeInShare && files.length > 0) {
        const firstPath = files[0].path;
        setOpenTabs([firstPath]);
        setActivePath(firstPath);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [shareId]);

  useEffect(() => {
    loadShareData();
  }, [loadShareData]);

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

  const handleOpenFile = useCallback(
    (filePath) => {
      if (!showCode || !filePath) return;
      setOpenTabs((prev) => (prev.includes(filePath) ? prev : [...prev, filePath]));
      setActivePath(filePath);
      loadSharedFile(filePath);
    },
    [showCode, loadSharedFile]
  );

  const handleOpenFileInCode = useCallback(
    (filePath) => {
      if (!showCode || !filePath) return;
      setActiveTab('files');
      handleOpenFile(filePath);
    },
    [showCode, handleOpenFile]
  );

  function handleCloseTab(targetPath) {
    setOpenTabs((prev) => {
      const idx = prev.indexOf(targetPath);
      const next = prev.filter((p) => p !== targetPath);
      if (activePath === targetPath) {
        setActivePath(next[idx] || next[idx - 1] || '');
      }
      return next;
    });
  }

  const tabs = useMemo(() => {
    if (!showCode) return BASE_TABS;
    return [...BASE_TABS, { id: 'files', label: 'Files', icon: Code2 }];
  }, [showCode]);

  const storyboardCatalog = useMemo(() => {
    const items = [];
    if (sharePayload?.tour) {
      items.push({
        id: 'tour',
        badge: 'Guided Tour',
        question: 'Project Trailer Walkthrough',
        storyboard: sharePayload.tour,
      });
    }
    for (const [idx, entry] of (sharePayload?.storyboards || []).entries()) {
      if (!entry?.storyboard) continue;
      items.push({
        id: `ask-${idx}`,
        badge: entry.storyboard.source === 'ai' ? 'Saved AI Storyboard' : 'Saved Storyboard',
        question: entry.question,
        storyboard: entry.storyboard,
      });
    }
    return items;
  }, [sharePayload]);

  const activeStoryboardItem = storyboardCatalog[selectedBoardIndex] || storyboardCatalog[0] || null;

  const playableStoryboard = useMemo(() => {
    if (!activeStoryboardItem?.storyboard || !sharePayload?.graph) return null;
    const sb = activeStoryboardItem.storyboard;
    return buildPlayableFlow(
      {
        id: `shared-${activeStoryboardItem.id}:${sb.title}`,
        title: sb.title,
        steps: sb.steps || [],
      },
      sharePayload.graph
    );
  }, [activeStoryboardItem, sharePayload?.graph]);

  if (loading) {
    return (
      <main
        aria-busy="true"
        aria-label="Loading shared architecture"
        className="flex h-[calc(100vh-4rem)] flex-col bg-[#090A0F]"
      >
        <div className="flex items-center justify-between border-b border-white/8 bg-[#0E1017]/90 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="h-7 w-7 animate-pulse rounded-lg bg-white/10" />
            <div className="h-5 w-44 animate-pulse rounded bg-white/10" />
          </div>
          <div className="h-8 w-36 animate-pulse rounded-lg bg-[#7C5CFF]/25" />
        </div>
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="glass-panel flex items-center gap-3 rounded-2xl px-6 py-4 text-sm text-zinc-200">
            <Loader2 className="h-4 w-4 animate-spin text-[#7C5CFF]" />
            <span>Loading shared architecture...</span>
          </div>
        </div>
      </main>
    );
  }

  if (error || !sharePayload?.project) {
    return (
      <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4">
        <div className="glass-panel w-full max-w-md rounded-2xl p-6 text-center">
          <AlertCircle className="mx-auto h-7 w-7 text-red-400" />
          <h1 className="mt-3 text-lg font-semibold text-white">
            Shared project unavailable
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            {error || 'This shared link is invalid or the owner disabled public sharing.'}
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#6D4AFF]"
          >
            Back to CodeAtlas
          </Link>
        </div>
      </main>
    );
  }

  const { project, graph, tour, files = [], tree = [] } = sharePayload;

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col bg-[#090A0F]">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#0E1017]/90 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          {showCode && activeTab === 'files' && (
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
          )}

          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#7C5CFF]/15 text-[#7C5CFF]">
              <Compass className="h-4 w-4" />
            </span>
            <h1 className="truncate text-sm font-semibold text-white">
              {project.name}
            </h1>
            <span className="hidden rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300 sm:inline">
              Shared Read-Only
            </span>
            {!showCode && (
              <span className="hidden items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-zinc-400 md:inline-flex">
                <Lock className="h-2.5 w-2.5" />
                Code hidden
              </span>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Shared project view switcher"
            className="ml-1 flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-white/10 bg-white/3 p-0.5"
          >
            {tabs.map((tab) => {
              const TabIcon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    selected
                      ? 'bg-[#7C5CFF] text-white shadow-sm'
                      : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <TabIcon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {tour && (
            <button
              type="button"
              onClick={() => setTourOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C5CFF] px-3 py-1.5 text-xs font-medium text-white shadow-sm shadow-[#7C5CFF]/25 transition hover:bg-[#6D4AFF]"
            >
              <Play className="h-3.5 w-3.5" />
              Play Guided Tour
            </button>
          )}
        </div>
      </div>

      {activeTab === 'overview' && (
        <OverviewTab
          project={project}
          graph={graph}
          loadingGraph={false}
          graphError=""
          analyzing={false}
          readOnly
          onOpenFileInCode={showCode ? handleOpenFileInCode : undefined}
          onPlayFlow={(flowId) => {
            setRequestedFlowId(flowId);
            setActiveTab('flows');
          }}
        />
      )}

      {activeTab === 'architecture' && (
        <ArchitectureView
          projectId={`share-${shareId}`}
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
          onOpenInFiles={showCode ? handleOpenFileInCode : undefined}
        />
      )}

      {activeTab === 'flows' && (
        <FlowsView
          graph={graph}
          loadingGraph={false}
          graphError=""
          analyzing={false}
          initialFlowId={requestedFlowId}
          showCode={showCode}
          fileCache={fileCache}
          loadingPaths={loadingPaths}
          errorPaths={errorPaths}
          onLoadFile={loadSharedFile}
          onOpenInFiles={showCode ? handleOpenFileInCode : undefined}
        />
      )}

      {activeTab === 'storyboards' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
          <aside className="flex w-full shrink-0 flex-col border-b border-white/8 bg-[#0C0E14] md:w-80 md:border-r md:border-b-0">
            <div className="border-b border-white/8 p-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <BookOpen className="h-4 w-4 text-[#7C5CFF]" />
                Saved Storyboards
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                Play the project tour or Q&amp;A walkthroughs generated for this graph.
              </p>
            </div>

            <div className="max-h-52 flex-1 space-y-2 overflow-y-auto p-3 md:max-h-none">
              {storyboardCatalog.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  No saved storyboards for this graph yet.
                </p>
              ) : (
                storyboardCatalog.map((item, idx) => {
                  const selected = idx === selectedBoardIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedBoardIndex(idx)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        selected
                          ? 'border-[#7C5CFF]/60 bg-[#7C5CFF]/15 text-white'
                          : 'border-white/8 bg-white/[0.02] text-zinc-300 hover:border-white/20'
                      }`}
                    >
                      <span className="inline-block rounded border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#22D3EE]">
                        {item.badge}
                      </span>
                      <p className="mt-1.5 text-xs font-semibold text-white">
                        {item.storyboard.title}
                      </p>
                      {item.question && (
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-400">
                          {item.question}
                        </p>
                      )}
                      <p className="mt-1 font-mono text-[10px] text-zinc-500">
                        {item.storyboard.steps?.length || 0} steps
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <div className="flex min-h-0 flex-1">
            {playableStoryboard ? (
              <FlowPlayer
                graph={graph}
                playableFlow={playableStoryboard}
                autoPlay={false}
                showCode={showCode}
                fileCache={fileCache}
                loadingPaths={loadingPaths}
                errorPaths={errorPaths}
                onLoadFile={loadSharedFile}
                onOpenInFiles={showCode ? handleOpenFileInCode : undefined}
              />
            ) : (
              <div className="flex flex-1 items-center justify-center p-6 text-xs text-zinc-400">
                <FileCode2 className="mr-2 h-4 w-4 text-zinc-500" />
                Select a storyboard to replay it.
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'blast' && (
        <BlastRadiusView
          graph={graph}
          loadingGraph={false}
          graphError=""
          analyzing={false}
          onOpenInFiles={showCode ? handleOpenFileInCode : undefined}
        />
      )}

      {activeTab === 'data-model' && (
        <DataModelView
          graph={graph}
          loadingGraph={false}
          graphError=""
          analyzing={false}
          onOpenInFiles={showCode ? handleOpenFileInCode : undefined}
        />
      )}

      {activeTab === 'api-map' && (
        <ApiMapView
          graph={graph}
          loadingGraph={false}
          graphError=""
          analyzing={false}
          onOpenInFiles={showCode ? handleOpenFileInCode : undefined}
        />
      )}

      {activeTab === 'health' && (
        <HealthView
          graph={graph}
          loadingGraph={false}
          graphError=""
          analyzing={false}
          onOpenInFiles={showCode ? handleOpenFileInCode : undefined}
        />
      )}

      {showCode && activeTab === 'files' && (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {sidebarOpen && (
            <aside className="w-72 shrink-0 border-r border-white/8 bg-[#0C0E14]">
              <FileTree
                key={`share-tree-${shareId}`}
                tree={tree}
                files={files}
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
              onRetryFile={loadSharedFile}
            />
          </section>
        </div>
      )}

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
        onOpenInFiles={showCode ? handleOpenFileInCode : undefined}
      />
    </div>
  );
}
