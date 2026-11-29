import JSZip from 'jszip';
import {
  isIgnoredDirectoryName,
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_ZIP_BYTES,
  shouldIgnoreClientPath,
} from './projectFilter';

function readAllDirectoryEntries(directoryReader) {
  return new Promise((resolve, reject) => {
    const entries = [];

    function readBatch() {
      directoryReader.readEntries(
        (batch) => {
          if (!batch.length) {
            resolve(entries);
            return;
          }
          entries.push(...batch);
          readBatch();
        },
        (err) => reject(err)
      );
    }

    readBatch();
  });
}

function readEntryFile(fileEntry) {
  return new Promise((resolve, reject) => {
    fileEntry.file(resolve, reject);
  });
}

/**
 * Collects filtered File objects from an <input type="file" webkitdirectory> FileList.
 */
export function collectFilesFromFileList(fileList, onProgress) {
  const rawFiles = Array.from(fileList || []);
  if (rawFiles.length === 0) {
    throw new Error('Select a folder that contains files.');
  }

  const firstRel = rawFiles[0].webkitRelativePath || rawFiles[0].name;
  const firstSlash = firstRel.indexOf('/');
  const rootFolderName = firstSlash > 0 ? firstRel.slice(0, firstSlash) : '';

  const kept = [];
  let scannedCount = 0;
  let skippedCount = 0;
  let keptBytes = 0;

  for (const file of rawFiles) {
    scannedCount += 1;
    const rawRel = (file.webkitRelativePath || file.name).replace(/\\/g, '/');
    const relPath =
      rootFolderName && rawRel.startsWith(`${rootFolderName}/`)
        ? rawRel.slice(rootFolderName.length + 1)
        : rawRel;

    if (!relPath || shouldIgnoreClientPath(relPath) || file.size > MAX_FILE_BYTES) {
      skippedCount += 1;
      continue;
    }

    if (kept.length >= MAX_FILES) {
      throw new Error(
        `Folder exceeds the ${MAX_FILES} filtered file limit.`
      );
    }

    kept.push({ path: relPath, file });
    keptBytes += file.size;

    if (scannedCount % 40 === 0) {
      onProgress?.({
        phase: 'scanning',
        scannedCount,
        keptCount: kept.length,
        skippedCount,
        keptBytes,
        zipPercent: 0,
      });
    }
  }

  onProgress?.({
    phase: 'scanning',
    scannedCount,
    keptCount: kept.length,
    skippedCount,
    keptBytes,
    zipPercent: 0,
  });

  return {
    suggestedName: rootFolderName || 'Uploaded Folder',
    entries: kept,
    scannedCount,
    skippedCount,
    keptBytes,
  };
}

/**
 * Collects filtered File objects from dropped DataTransferItem entries via webkitGetAsEntry.
 */
export async function collectFilesFromDropItems(dataTransferItems, onProgress) {
  const topEntries = Array.from(dataTransferItems || [])
    .map((item) =>
      typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null
    )
    .filter(Boolean);

  if (topEntries.length === 0) {
    throw new Error('Drop a project folder or files to upload.');
  }

  const singleRootDir =
    topEntries.length === 1 && topEntries[0].isDirectory ? topEntries[0] : null;
  const suggestedName = singleRootDir ? singleRootDir.name : 'Uploaded Folder';

  const kept = [];
  let scannedCount = 0;
  let skippedCount = 0;
  let keptBytes = 0;

  async function walk(entry, prefix) {
    if (entry.isDirectory) {
      if (isIgnoredDirectoryName(entry.name)) {
        skippedCount += 1;
        return;
      }

      const reader = entry.createReader();
      const children = await readAllDirectoryEntries(reader);
      const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
      for (const child of children) {
        await walk(child, nextPrefix);
      }
      return;
    }

    if (!entry.isFile) {
      return;
    }

    scannedCount += 1;
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;

    if (shouldIgnoreClientPath(relPath)) {
      skippedCount += 1;
      return;
    }

    const file = await readEntryFile(entry);
    if (file.size > MAX_FILE_BYTES) {
      skippedCount += 1;
      return;
    }

    if (kept.length >= MAX_FILES) {
      throw new Error(
        `Folder exceeds the ${MAX_FILES} filtered file limit.`
      );
    }

    kept.push({ path: relPath, file });
    keptBytes += file.size;

    if (scannedCount % 25 === 0) {
      onProgress?.({
        phase: 'scanning',
        scannedCount,
        keptCount: kept.length,
        skippedCount,
        keptBytes,
        zipPercent: 0,
      });
    }
  }

  if (singleRootDir) {
    const reader = singleRootDir.createReader();
    const rootChildren = await readAllDirectoryEntries(reader);
    for (const child of rootChildren) {
      await walk(child, '');
    }
  } else {
    for (const entry of topEntries) {
      await walk(entry, '');
    }
  }

  onProgress?.({
    phase: 'scanning',
    scannedCount,
    keptCount: kept.length,
    skippedCount,
    keptBytes,
    zipPercent: 0,
  });

  return {
    suggestedName,
    entries: kept,
    scannedCount,
    skippedCount,
    keptBytes,
  };
}

/**
 * Zips filtered browser files in-memory with JSZip and checks the 30 MB cap.
 */
export async function buildFilteredZipBlob(
  { entries, keptCount, skippedCount, keptBytes, scannedCount },
  onProgress
) {
  if (!entries || entries.length === 0) {
    throw new Error(
      'No readable source files found after filtering node_modules, build outputs, binaries, and .env files.'
    );
  }

  const zip = new JSZip();

  for (let i = 0; i < entries.length; i += 1) {
    const { path, file } = entries[i];
    const buffer = await file.arrayBuffer();
    zip.file(path, buffer);
  }

  const blob = await zip.generateAsync(
    {
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    },
    (metadata) => {
      onProgress?.({
        phase: 'zipping',
        scannedCount,
        keptCount,
        skippedCount,
        keptBytes,
        zipPercent: Math.round(metadata.percent),
      });
    }
  );

  if (blob.size > MAX_ZIP_BYTES) {
    throw new Error(
      'Compressed folder archive exceeds the 30 MB upload limit.'
    );
  }

  return blob;
}
