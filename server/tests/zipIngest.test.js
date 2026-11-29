import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { MAX_FILE_BYTES, MAX_FILES } from '../src/services/projectFilter.js';
import { extractFilesFromZipBuffer } from '../src/services/zipIngest.js';

describe('zipIngest safe unzip and filtering', () => {
  it('extracts valid source files while ignoring node_modules, .git, dist, lockfiles, binaries, and .env*', async () => {
    const zip = new JSZip();
    zip.file('src/App.jsx', 'export default function App() {\n  return <div />;\n}\n');
    zip.file('server/index.js', 'console.log("hi");');
    zip.file('node_modules/express/index.js', 'module.exports = {};');
    zip.file('.git/HEAD', 'ref: refs/heads/main');
    zip.file('dist/bundle.js', '/* built */');
    zip.file('build/main.js', '/* built */');
    zip.file('.next/cache/data.json', '{}');
    zip.file('coverage/lcov.info', 'TN:');
    zip.file('package-lock.json', '{}');
    zip.file('yarn.lock', '# yarn');
    zip.file('.env', 'SECRET=123');
    zip.file('.env.local', 'SECRET=456');
    zip.file('assets/logo.png', Buffer.from([137, 80, 78, 71]));
    zip.file('assets/font.woff2', Buffer.from([1, 2, 3, 4]));
    zip.file('src/binary.dat', Buffer.from([0, 1, 2, 0, 3]));
    zip.file('src/huge.js', 'a'.repeat(MAX_FILE_BYTES + 10));

    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    const result = await extractFilesFromZipBuffer(buffer);

    expect(result.files.map((f) => f.path)).toEqual([
      'src/App.jsx',
      'server/index.js',
    ]);
    expect(result.files[0]).toMatchObject({
      path: 'src/App.jsx',
      language: 'javascript',
      lineCount: 4,
    });
    expect(result.stats.fileCount).toBe(2);
    expect(result.stats.skippedCount).toBe(14);
  });

  it('blocks zip-slip traversal paths', async () => {
    const zip = new JSZip();
    zip.file('../../etc/passwd', 'root:x:0:0');
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });

    await expect(extractFilesFromZipBuffer(buffer)).rejects.toMatchObject({
      statusCode: 400,
      code: 'UNSAFE_ARCHIVE',
    });
  });

  it('blocks absolute paths', async () => {
    const zip = new JSZip();
    zip.file('/etc/shadow', 'secret');
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });

    await expect(extractFilesFromZipBuffer(buffer)).rejects.toMatchObject({
      statusCode: 400,
      code: 'UNSAFE_ARCHIVE',
    });
  });

  it('blocks symlinks inside archives', async () => {
    const zip = new JSZip();
    zip.file('src/link.js', '/etc/passwd', { unixPermissions: 0o120777 });
    const buffer = await zip.generateAsync({ type: 'nodebuffer', platform: 'UNIX' });

    await expect(extractFilesFromZipBuffer(buffer)).rejects.toMatchObject({
      statusCode: 400,
      code: 'UNSAFE_ARCHIVE',
    });
  });

  it('strips top-level directory when stripTopLevelDir is true', async () => {
    const zip = new JSZip();
    zip.file('owner-repo-sha123/package.json', '{"name":"demo"}');
    zip.file('owner-repo-sha123/src/index.js', 'export const ok = true;');
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });

    const result = await extractFilesFromZipBuffer(buffer, {
      stripTopLevelDir: true,
    });

    expect(result.files.map((f) => f.path)).toEqual([
      'package.json',
      'src/index.js',
    ]);
  });

  it('rejects archives exceeding 3000 files after filtering', async () => {
    const zip = new JSZip();
    for (let i = 0; i <= MAX_FILES; i += 1) {
      zip.file(`src/file-${i}.js`, 'export default 1;');
    }
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });

    await expect(extractFilesFromZipBuffer(buffer)).rejects.toMatchObject({
      statusCode: 400,
      code: 'TOO_MANY_FILES',
    });
  });
});
