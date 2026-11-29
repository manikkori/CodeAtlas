import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { MAX_ZIP_BYTES } from '../src/services/projectFilter.js';
import {
  ingestPublicGitHubRepo,
  parseGitHubUrl,
} from '../src/services/githubIngest.js';

describe('githubIngest URL parsing and download pipeline', () => {
  it('parses owner/repo and optional /tree/branch URLs', () => {
    expect(parseGitHubUrl('https://github.com/vercel/next.js')).toEqual({
      owner: 'vercel',
      repo: 'next.js',
      branch: null,
      canonicalUrl: 'https://github.com/vercel/next.js',
    });

    expect(
      parseGitHubUrl('https://github.com/acme/mern-app/tree/feat/auth-flow/')
    ).toEqual({
      owner: 'acme',
      repo: 'mern-app',
      branch: 'feat/auth-flow',
      canonicalUrl: 'https://github.com/acme/mern-app/tree/feat/auth-flow',
    });
  });

  it('rejects non-GitHub URLs and invalid paths', () => {
    expect(() => parseGitHubUrl('https://gitlab.com/a/b')).toThrowError(
      /github\.com/i
    );
    expect(() =>
      parseGitHubUrl('https://github.com/acme/repo/blob/main/index.js')
    ).toThrowError(/tree\/branch/i);
  });

  it('downloads public zipball, strips top-level folder, and filters files', async () => {
    const zip = new JSZip();
    zip.file('acme-demo-abc1234/package.json', '{"name":"demo"}');
    zip.file('acme-demo-abc1234/src/server.js', 'console.log(1);');
    zip.file('acme-demo-abc1234/.env', 'SECRET=nope');
    const zipBuf = await zip.generateAsync({ type: 'nodebuffer' });

    const fetchMock = async (url) => {
      if (url.endsWith('/repos/acme/demo')) {
        return new Response(
          JSON.stringify({ private: false, size: 120, default_branch: 'main' }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('/repos/acme/demo/zipball/main')) {
        return new Response(zipBuf, { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const result = await ingestPublicGitHubRepo('https://github.com/acme/demo', {
      fetchImpl: fetchMock,
    });

    expect(result.defaultName).toBe('acme/demo');
    expect(result.files.map((f) => f.path)).toEqual([
      'package.json',
      'src/server.js',
    ]);
  });

  it('returns clear error for missing/private repo and rate limit', async () => {
    await expect(
      ingestPublicGitHubRepo('https://github.com/acme/private-repo', {
        fetchImpl: async () => new Response('Not Found', { status: 404 }),
      })
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'GITHUB_REPO_NOT_FOUND',
    });

    await expect(
      ingestPublicGitHubRepo('https://github.com/acme/rate-limited', {
        fetchImpl: async () =>
          new Response('API rate limit exceeded', {
            status: 403,
            headers: { 'x-ratelimit-remaining': '0' },
          }),
      })
    ).rejects.toMatchObject({
      statusCode: 429,
      code: 'GITHUB_RATE_LIMIT',
    });
  });

  it('rejects GitHub zipballs exceeding 30 MB during streaming', async () => {
    const fetchMock = async (url) => {
      if (url.endsWith('/repos/acme/big')) {
        return new Response(
          JSON.stringify({ private: false, size: 5000, default_branch: 'main' }),
          { status: 200 }
        );
      }
      return new Response(null, {
        status: 200,
        headers: { 'content-length': String(MAX_ZIP_BYTES + 1024) },
      });
    };

    await expect(
      ingestPublicGitHubRepo('https://github.com/acme/big', {
        fetchImpl: fetchMock,
      })
    ).rejects.toMatchObject({
      statusCode: 413,
      code: 'ZIP_TOO_LARGE',
    });
  });
});
