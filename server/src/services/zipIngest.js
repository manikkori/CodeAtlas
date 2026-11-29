import JSZip from 'jszip';
import { AppError } from '../utils/AppError.js';
import {
  assertSafeArchivePath,
  countLines,
  detectLanguage,
  isBinaryBuffer,
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_TOTAL_UNCOMPRESSED_BYTES,
  MAX_ZIP_BYTES,
  shouldIgnorePath,
} from './projectFilter.js';

const SYMLINK_MODE_MASK = 0o170000;
const SYMLINK_MODE = 0o120000;

/**
 * Checks if a JSZip entry represents a POSIX symbolic link.
 */
function isSymlinkEntry(entry) {
  if (typeof entry.unixPermissions !== 'number') {
    return false;
  }
  return (entry.unixPermissions & SYMLINK_MODE_MASK) === SYMLINK_MODE;
}

/**
 * Strips the single shared top-level root folder when requested (e.g., GitHub zipballs).
 */
function stripFirstPathSegment(relativePath) {
  const idx = relativePath.indexOf('/');
  if (idx === -1) {
    return '';
  }
  return relativePath.slice(idx + 1);
}

/**
 * Safely extracts filtered text files from an in-memory ZIP buffer.
 */
export async function extractFilesFromZipBuffer(
  buffer,
  { stripTopLevelDir = false } = {}
) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError(400, 'EMPTY_ZIP', 'Uploaded ZIP archive is empty.');
  }

  if (buffer.length > MAX_ZIP_BYTES) {
    throw new AppError(
      413,
      'ZIP_TOO_LARGE',
      'ZIP archive exceeds the 30 MB limit.'
    );
  }

  let zip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new AppError(
      400,
      'INVALID_ZIP',
      'Could not read archive. Ensure the file is a valid ZIP.'
    );
  }

  const entries = Object.values(zip.files);
  const safeEntries = [];

  for (const entry of entries) {
    const safePath = assertSafeArchivePath(entry.name);

    if (isSymlinkEntry(entry)) {
      throw new AppError(
        400,
        'UNSAFE_ARCHIVE',
        `Archive contains a symbolic link, which is not allowed: ${entry.name}`
      );
    }

    if (entry.dir || !safePath) {
      continue;
    }

    const finalPath = stripTopLevelDir
      ? stripFirstPathSegment(safePath)
      : safePath;

    if (!finalPath) {
      continue;
    }

    safeEntries.push({ entry, path: finalPath });
  }

  const files = [];
  const seenPaths = new Set();
  const languageCounts = {};
  let totalSize = 0;
  let totalLines = 0;
  let totalUncompressedBytes = 0;
  let skippedCount = 0;

  for (const { entry, path } of safeEntries) {
    if (shouldIgnorePath(path)) {
      skippedCount += 1;
      continue;
    }

    const declaredSize = entry._data?.uncompressedSize;
    if (typeof declaredSize === 'number' && declaredSize > MAX_FILE_BYTES) {
      skippedCount += 1;
      continue;
    }

    const fileBuffer = await entry.async('nodebuffer');
    totalUncompressedBytes += fileBuffer.length;

    if (totalUncompressedBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new AppError(
        413,
        'ARCHIVE_TOO_LARGE',
        'Uncompressed archive size exceeds the 80 MB safety limit.'
      );
    }

    if (fileBuffer.length > MAX_FILE_BYTES || isBinaryBuffer(fileBuffer)) {
      skippedCount += 1;
      continue;
    }

    if (seenPaths.has(path)) {
      continue;
    }
    seenPaths.add(path);

    if (files.length >= MAX_FILES) {
      throw new AppError(
        400,
        'TOO_MANY_FILES',
        `Project exceeds the limit of ${MAX_FILES} files after filtering.`
      );
    }

    const content = fileBuffer.toString('utf8');
    const language = detectLanguage(path);
    const lineCount = countLines(content);
    const size = fileBuffer.length;

    files.push({
      path,
      language,
      size,
      lineCount,
      content,
    });

    totalSize += size;
    totalLines += lineCount;
    languageCounts[language] = (languageCounts[language] || 0) + 1;
  }

  if (files.length === 0) {
    throw new AppError(
      400,
      'NO_VALID_FILES',
      'No readable source files remained after filtering ignored folders and binaries.'
    );
  }

  return {
    files,
    stats: {
      fileCount: files.length,
      totalSize,
      totalLines,
      skippedCount,
      languages: languageCounts,
    },
  };
}
