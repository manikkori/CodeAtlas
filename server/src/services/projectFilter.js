import { AppError } from '../utils/AppError.js';

export const MAX_PROJECTS_PER_USER = 5;
export const MAX_ZIP_BYTES = 30 * 1024 * 1024; // 30 MB
export const MAX_FILE_BYTES = 400 * 1024; // 400 KB
export const MAX_FILES = 3000;
export const MAX_TOTAL_UNCOMPRESSED_BYTES = 80 * 1024 * 1024; // 80 MB RAM guard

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
  // Images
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
  // Fonts
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.eot',
  // Archives & packages
  '.zip',
  '.tar',
  '.gz',
  '.tgz',
  '.bz2',
  '.xz',
  '.7z',
  '.rar',
  // Documents & media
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
  // Binaries, executables, databases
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

const EXTENSION_LANGUAGE_MAP = {
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.jsx': 'javascript',
  '.ts': 'typescript',
  '.tsx': 'typescript',
  '.json': 'json',
  '.jsonc': 'json',
  '.css': 'css',
  '.scss': 'scss',
  '.less': 'less',
  '.html': 'html',
  '.htm': 'html',
  '.md': 'markdown',
  '.mdx': 'markdown',
  '.yml': 'yaml',
  '.yaml': 'yaml',
  '.xml': 'xml',
  '.sql': 'sql',
  '.sh': 'shell',
  '.bash': 'shell',
  '.zsh': 'shell',
  '.py': 'python',
  '.graphql': 'graphql',
  '.gql': 'graphql',
  '.txt': 'plaintext',
};

/**
 * Validates and normalizes an archive entry path, blocking zip-slip and absolute paths.
 */
export function assertSafeArchivePath(rawPath) {
  if (typeof rawPath !== 'string' || rawPath.includes('\0')) {
    throw new AppError(400, 'UNSAFE_ARCHIVE', 'Archive contains an invalid path.');
  }

  const normalizedSlashes = rawPath.replace(/\\/g, '/');

  if (
    normalizedSlashes.startsWith('/') ||
    /^[A-Za-z]:/.test(normalizedSlashes) ||
    normalizedSlashes.startsWith('//')
  ) {
    throw new AppError(
      400,
      'UNSAFE_ARCHIVE',
      `Archive contains an unsafe absolute path: ${rawPath}`
    );
  }

  const parts = normalizedSlashes.split('/').filter((seg) => seg !== '' && seg !== '.');

  for (const seg of parts) {
    if (seg === '..') {
      throw new AppError(
        400,
        'UNSAFE_ARCHIVE',
        `Archive contains path traversal segment: ${rawPath}`
      );
    }
  }

  return parts.join('/');
}

/**
 * Checks whether a normalized relative path should be excluded by ignore rules.
 */
export function shouldIgnorePath(relativePath) {
  if (!relativePath) {
    return true;
  }

  const segments = relativePath.split('/').filter(Boolean);
  if (segments.length === 0) {
    return true;
  }

  for (let i = 0; i < segments.length - 1; i += 1) {
    if (IGNORED_DIRS.has(segments[i].toLowerCase())) {
      return true;
    }
  }

  const fileName = segments[segments.length - 1];
  const lowerFileName = fileName.toLowerCase();

  if (IGNORED_DIRS.has(lowerFileName)) {
    return true;
  }
  if (IGNORED_LOCKFILES.has(lowerFileName)) {
    return true;
  }
  if (IGNORED_JUNK_FILES.has(lowerFileName)) {
    return true;
  }
  if (lowerFileName.startsWith('.env')) {
    return true;
  }

  const dotIndex = lowerFileName.lastIndexOf('.');
  if (dotIndex > 0) {
    const ext = lowerFileName.slice(dotIndex);
    if (IGNORED_BINARY_EXTENSIONS.has(ext)) {
      return true;
    }
  }

  return false;
}

/**
 * Maps a file path to a Monaco Editor language identifier.
 */
export function detectLanguage(filePath) {
  const lower = String(filePath || '').toLowerCase();
  const baseName = lower.split('/').pop() || '';

  if (baseName === 'dockerfile') return 'dockerfile';
  if (baseName === 'makefile') return 'makefile';

  const dotIndex = baseName.lastIndexOf('.');
  if (dotIndex <= 0) {
    return 'plaintext';
  }

  const ext = baseName.slice(dotIndex);
  return EXTENSION_LANGUAGE_MAP[ext] || 'plaintext';
}

/**
 * Counts lines in text content consistently.
 */
export function countLines(content) {
  if (!content) {
    return 0;
  }
  return content.split(/\r\n|\r|\n/).length;
}

/**
 * Returns true if buffer appears to contain binary NUL bytes.
 */
export function isBinaryBuffer(buffer) {
  const sampleLength = Math.min(buffer.length, 8192);
  for (let i = 0; i < sampleLength; i += 1) {
    if (buffer[i] === 0) {
      return true;
    }
  }
  return false;
}
