export const MAX_PROJECTS_PER_USER = 5;
export const MAX_ZIP_BYTES = 30 * 1024 * 1024; // 30 MB
export const MAX_FILE_BYTES = 400 * 1024; // 400 KB
export const MAX_FILES = 3000;

export const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  'coverage',
  '__macosx',
]);

export const IGNORED_LOCKFILES = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lockb',
  'bun.lock',
  'npm-shrinkwrap.json',
  'composer.lock',
  'poetry.lock',
  'cargo.lock',
  'gemfile.lock',
]);

export const IGNORED_JUNK_FILES = new Set(['.ds_store', 'thumbs.db', 'desktop.ini']);

export const IGNORED_BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.svg',
  '.bmp',
  '.tiff',
  '.tif',
  '.avif',
  '.heic',
  '.psd',
  '.raw',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.eot',
  '.zip',
  '.tar',
  '.gz',
  '.tgz',
  '.bz2',
  '.xz',
  '.7z',
  '.rar',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.mp3',
  '.mp4',
  '.wav',
  '.ogg',
  '.flac',
  '.avi',
  '.mov',
  '.mkv',
  '.webm',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.bin',
  '.dat',
  '.wasm',
  '.node',
  '.class',
  '.jar',
  '.pyc',
  '.pyo',
  '.o',
  '.a',
  '.lib',
  '.sqlite',
  '.sqlite3',
  '.db',
]);

/**
 * Checks whether a single directory name should be skipped during traversal.
 */
export function isIgnoredDirectoryName(dirName) {
  return IGNORED_DIRS.has(String(dirName || '').toLowerCase());
}

/**
 * Checks whether a relative file path matches client-side ignore rules.
 */
export function shouldIgnoreClientPath(relativePath) {
  if (!relativePath) {
    return true;
  }

  const segments = String(relativePath)
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean);

  if (segments.length === 0) {
    return true;
  }

  for (let i = 0; i < segments.length - 1; i += 1) {
    if (IGNORED_DIRS.has(segments[i].toLowerCase())) {
      return true;
    }
  }

  const fileName = segments[segments.length - 1].toLowerCase();
  if (IGNORED_DIRS.has(fileName)) return true;
  if (IGNORED_LOCKFILES.has(fileName)) return true;
  if (IGNORED_JUNK_FILES.has(fileName)) return true;
  if (fileName.startsWith('.env')) return true;

  const dotIdx = fileName.lastIndexOf('.');
  if (dotIdx > 0 && IGNORED_BINARY_EXTENSIONS.has(fileName.slice(dotIdx))) {
    return true;
  }

  return false;
}

/**
 * Formats byte counts cleanly for display.
 */
export function formatBytes(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}
