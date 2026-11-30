import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  FileArchive,
  FolderUp,
  GitBranch,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { api, extractApiErrorMessage } from '../../lib/api';
import {
  buildFilteredZipBlob,
  collectFilesFromDropItems,
  collectFilesFromFileList,
} from '../../lib/folderIngest';
import { formatBytes, MAX_ZIP_BYTES } from '../../lib/projectFilter';

const TABS = [
  { id: 'folder', label: 'Upload folder', icon: FolderUp },
  { id: 'zip', label: 'Upload ZIP', icon: FileArchive },
  { id: 'github', label: 'GitHub URL', icon: GitBranch },
];

/**
 * 3-tab modal for creating a project from a local folder, ZIP file, or public GitHub URL.
 */
export default function NewProjectModal({ open, onClose, onCreated }) {
  const [activeTab, setActiveTab] = useState('folder');
  const [projectName, setProjectName] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [selectedZipFile, setSelectedZipFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [error, setError] = useState('');

  const folderInputRef = useRef(null);
  const zipInputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !busy) {
        resetState();
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  function resetState() {
    setProjectName('');
    setGithubUrl('');
    setSelectedZipFile(null);
    setIsDragging(false);
    setBusy(false);
    setProgress(null);
    setUploadPercent(0);
    setError('');
  }

  function handleClose() {
    if (busy) return;
    resetState();
    onClose();
  }

  async function uploadZipBlob(blob, filename, sourceType, customName) {
    const formData = new FormData();
    formData.append('zip', blob, filename);
    formData.append('sourceType', sourceType);
    if (customName.trim()) {
      formData.append('name', customName.trim());
    }

    setUploadPercent(0);
    const response = await api.post('/api/projects', formData, {
      timeout: 120000,
      retryOnWakeup: false,
      onUploadProgress: (evt) => {
        if (evt.total) {
          setUploadPercent(Math.round((evt.loaded * 100) / evt.total));
        }
      },
    });

    return response.data.project;
  }

  async function processScannedFolder(scanResult) {
    const chosenName = projectName.trim() || scanResult.suggestedName;
    if (!projectName.trim()) {
      setProjectName(chosenName);
    }

    const zipBlob = await buildFilteredZipBlob(scanResult, setProgress);
    setProgress((prev) => ({
      ...prev,
      phase: 'uploading',
      zipSize: zipBlob.size,
      zipPercent: 100,
    }));

    const project = await uploadZipBlob(
      zipBlob,
      `${chosenName}.zip`,
      'folder',
      chosenName
    );

    resetState();
    onCreated(project);
  }

  async function handleFolderSelect(event) {
    const files = event.target.files;
    event.target.value = '';
    if (!files || files.length === 0) return;

    setError('');
    setBusy(true);
    setProgress({
      phase: 'scanning',
      scannedCount: 0,
      keptCount: 0,
      skippedCount: 0,
      keptBytes: 0,
      zipPercent: 0,
    });

    try {
      const scanResult = collectFilesFromFileList(files, setProgress);
      await processScannedFolder(scanResult);
    } catch (err) {
      setError(extractApiErrorMessage(err));
      setProgress(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleFolderDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    if (busy) return;

    const items = event.dataTransfer?.items;
    if (!items || items.length === 0) return;

    setError('');
    setBusy(true);
    setProgress({
      phase: 'scanning',
      scannedCount: 0,
      keptCount: 0,
      skippedCount: 0,
      keptBytes: 0,
      zipPercent: 0,
    });

    try {
      const scanResult = await collectFilesFromDropItems(items, setProgress);
      await processScannedFolder(scanResult);
    } catch (err) {
      setError(extractApiErrorMessage(err));
      setProgress(null);
    } finally {
      setBusy(false);
    }
  }

  function handleZipFilePicked(file) {
    if (!file) return;
    setError('');
    if (!file.name.toLowerCase().endsWith('.zip')) {
      setError('Select a .zip archive file.');
      return;
    }
    if (file.size > MAX_ZIP_BYTES) {
      setError('ZIP archive exceeds the 30 MB limit.');
      return;
    }
    setSelectedZipFile(file);
    if (!projectName.trim()) {
      setProjectName(file.name.replace(/\.zip$/i, ''));
    }
  }

  async function handleZipSubmit(event) {
    event.preventDefault();
    if (!selectedZipFile || busy) return;

    setError('');
    setBusy(true);
    setProgress({ phase: 'uploading', zipSize: selectedZipFile.size });

    try {
      const project = await uploadZipBlob(
        selectedZipFile,
        selectedZipFile.name,
        'zip',
        projectName
      );
      resetState();
      onCreated(project);
    } catch (err) {
      setError(extractApiErrorMessage(err));
      setProgress(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleGithubSubmit(event) {
    event.preventDefault();
    if (!githubUrl.trim() || busy) return;

    setError('');
    setBusy(true);
    setProgress({ phase: 'github' });

    try {
      const payload = { githubUrl: githubUrl.trim() };
      if (projectName.trim()) {
        payload.name = projectName.trim();
      }
      const response = await api.post('/api/projects', payload, {
        timeout: 60000,
        retryOnWakeup: false,
      });
      resetState();
      onCreated(response.data.project);
    } catch (err) {
      setError(extractApiErrorMessage(err));
      setProgress(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={handleClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-project-title"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="qdt-dark-card w-full max-w-xl rounded-2xl p-6 shadow-2xl shadow-black/80"
          >
            <div className="flex items-center justify-between border-b border-white/8 pb-4">
              <div>
                <h2
                  id="new-project-title"
                  className="text-lg font-semibold text-white"
                >
                  New project
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Import a JavaScript or MERN codebase (max 30 MB ZIP, 3,000 files).
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                disabled={busy}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/8 hover:text-white disabled:opacity-40"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-white/8 bg-white/3 p-1">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setError('');
                    }}
                    className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition sm:text-sm ${
                      active
                        ? 'bg-white text-[#101213] font-semibold shadow-sm'
                        : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
                    } disabled:opacity-60`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5">
              <label
                htmlFor="project-name-input"
                className="block text-xs font-medium text-zinc-300"
              >
                Project name (optional)
              </label>
              <input
                id="project-name-input"
                type="text"
                value={projectName}
                disabled={busy}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Auto-detected from folder, ZIP, or repo"
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#0B0D0E] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-[#67E8F9] focus:outline-none"
              />
            </div>

            {activeTab === 'folder' && (
              <div className="mt-5">
                <input
                  ref={(el) => {
                    folderInputRef.current = el;
                    if (el) {
                      el.webkitdirectory = true;
                      el.directory = true;
                    }
                  }}
                  type="file"
                  multiple
                  onChange={handleFolderSelect}
                  className="hidden"
                />
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!busy) setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleFolderDrop}
                  className={`flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-9 text-center transition ${
                    isDragging
                      ? 'border-[#67E8F9] bg-[#67E8F9]/10'
                      : 'border-white/15 bg-white/2 hover:border-white/25'
                  }`}
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#67E8F9]/30 bg-[#67E8F9]/12 text-[#67E8F9]">
                    <FolderUp className="h-6 w-6" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-zinc-100">
                    Drag and drop a project folder here
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-zinc-400">
                    Filtered in your browser before zipping:{' '}
                    <span className="font-mono text-zinc-300">node_modules</span>,{' '}
                    <span className="font-mono text-zinc-300">.git</span>,{' '}
                    <span className="font-mono text-zinc-300">.env*</span>, lockfiles,
                    and binaries are never uploaded.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => folderInputRef.current?.click()}
                    className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#101213] shadow-sm transition hover:bg-[#67E8F9] disabled:opacity-50"
                  >
                    <Upload className="h-4 w-4" />
                    Choose folder
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'zip' && (
              <form onSubmit={handleZipSubmit} className="mt-5 space-y-4">
                <input
                  ref={zipInputRef}
                  type="file"
                  accept=".zip,application/zip"
                  onChange={(e) => {
                    handleZipFilePicked(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!busy) setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    if (!busy) handleZipFilePicked(e.dataTransfer?.files?.[0]);
                  }}
                  onClick={() => !busy && zipInputRef.current?.click()}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-8 text-center transition ${
                    isDragging
                      ? 'border-[#67E8F9] bg-[#67E8F9]/10'
                      : 'border-white/15 bg-white/2 hover:border-white/25'
                  }`}
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#67E8F9]/30 bg-[#67E8F9]/12 text-[#67E8F9]">
                    <FileArchive className="h-5 w-5" />
                  </div>
                  {selectedZipFile ? (
                    <>
                      <p className="mt-3 font-mono text-sm font-medium text-white">
                        {selectedZipFile.name}
                      </p>
                      <p className="mt-1 text-xs text-[#67E8F9]">
                        {formatBytes(selectedZipFile.size)} ready to upload
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="mt-3 text-sm font-medium text-zinc-100">
                        Drop a .zip file here or click to browse
                      </p>
                      <p className="mt-1 text-xs text-zinc-400">
                        Maximum 30 MB archive, validated safely in memory.
                      </p>
                    </>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!selectedZipFile || busy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#101213] transition hover:bg-[#67E8F9] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" />
                  Upload ZIP archive
                </button>
              </form>
            )}

            {activeTab === 'github' && (
              <form onSubmit={handleGithubSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="github-url-input"
                    className="block text-xs font-medium text-zinc-300"
                  >
                    Public GitHub repository URL
                  </label>
                  <input
                    id="github-url-input"
                    type="url"
                    required
                    disabled={busy}
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    placeholder="https://github.com/owner/repo or .../tree/branch"
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#0B0D0E] px-3.5 py-2.5 font-mono text-sm text-zinc-100 placeholder-zinc-500 focus:border-[#67E8F9] focus:outline-none"
                  />
                  <p className="mt-1.5 text-xs text-zinc-500">
                    Public repositories only. Top-level archive directory is stripped
                    automatically.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={!githubUrl.trim() || busy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#101213] transition hover:bg-[#67E8F9] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <GitBranch className="h-4 w-4" />
                  Import from GitHub
                </button>
              </form>
            )}

            {progress && (
              <div className="glass-panel-subtle mt-5 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 font-medium text-zinc-200">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#67E8F9]" />
                    {progress.phase === 'scanning' && 'Scanning and filtering folder...'}
                    {progress.phase === 'zipping' &&
                      `Compressing archive (${progress.zipPercent || 0}%)...`}
                    {progress.phase === 'uploading' &&
                      `Uploading to CodeAtlas (${uploadPercent}%)...`}
                    {progress.phase === 'github' &&
                      'Downloading and filtering public repository...'}
                  </span>
                  {progress.keptCount > 0 && (
                    <span className="font-mono text-zinc-400">
                      {progress.keptCount} files ({formatBytes(progress.keptBytes)})
                    </span>
                  )}
                </div>

                {(progress.phase === 'zipping' || progress.phase === 'uploading') && (
                  <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/8">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#5DA7B6] via-[#67E8F9] to-[#34D399] transition-all duration-150"
                      style={{
                        width: `${
                          progress.phase === 'zipping'
                            ? progress.zipPercent || 0
                            : uploadPercent || 15
                        }%`,
                      }}
                    />
                  </div>
                )}

                {progress.skippedCount > 0 && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    Skipped {progress.skippedCount} ignored entries locally
                  </p>
                )}
              </div>
            )}

            {error && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
