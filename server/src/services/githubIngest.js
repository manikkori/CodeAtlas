import { AppError } from '../utils/AppError.js';
import { MAX_ZIP_BYTES } from './projectFilter.js';
import { extractFilesFromZipBuffer } from './zipIngest.js';

const GITHUB_API_BASE = 'https://api.github.com';
const VALID_NAME_RE = /^[A-Za-z0-9_.-]+$/;
const MAX_GITHUB_REPO_KB = 120000; // ~120 MB preflight cap

/**
 * Parses a public GitHub repository URL into owner, repo, and optional branch.
 */
export function parseGitHubUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    throw new AppError(400, 'INVALID_GITHUB_URL', 'GitHub URL is required.');
  }

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new AppError(400, 'INVALID_GITHUB_URL', 'Invalid GitHub repository URL.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (hostname !== 'github.com' && hostname !== 'www.github.com') {
    throw new AppError(
      400,
      'INVALID_GITHUB_URL',
      'URL must point to a public repository on github.com.'
    );
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length < 2) {
    throw new AppError(
      400,
      'INVALID_GITHUB_URL',
      'Expected a GitHub URL like https://github.com/owner/repo.'
    );
  }

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, '');

  if (
    !VALID_NAME_RE.test(owner) ||
    !VALID_NAME_RE.test(repo) ||
    owner === '.' ||
    owner === '..' ||
    repo === '.' ||
    repo === '..'
  ) {
    throw new AppError(
      400,
      'INVALID_GITHUB_URL',
      'GitHub owner or repository name contains invalid characters.'
    );
  }

  let branch = null;
  if (segments.length > 2) {
    if (segments[2] !== 'tree' || segments.length < 4) {
      throw new AppError(
        400,
        'INVALID_GITHUB_URL',
        'Use https://github.com/owner/repo or https://github.com/owner/repo/tree/branch.'
      );
    }

    branch = decodeURIComponent(segments.slice(3).join('/')).replace(/\/+$/, '');
    if (!branch || branch.includes('..') || branch.includes('\0')) {
      throw new AppError(
        400,
        'INVALID_GITHUB_URL',
        'Invalid branch reference in GitHub URL.'
      );
    }
  }

  const canonicalUrl = branch
    ? `https://github.com/${owner}/${repo}/tree/${branch}`
    : `https://github.com/${owner}/${repo}`;

  return { owner, repo, branch, canonicalUrl };
}

function isRateLimitedResponse(response, bodyText = '') {
  if (response.status === 429) {
    return true;
  }
  if (response.status === 403) {
    const remaining = response.headers?.get?.('x-ratelimit-remaining');
    if (remaining === '0' || bodyText.toLowerCase().includes('rate limit')) {
      return true;
    }
  }
  return false;
}

function buildRateLimitMessage(response) {
  const resetHeader = response.headers?.get?.('x-ratelimit-reset');
  if (resetHeader) {
    const resetMs = Number(resetHeader) * 1000;
    if (Number.isFinite(resetMs) && resetMs > Date.now()) {
      const waitMins = Math.max(1, Math.ceil((resetMs - Date.now()) / 60000));
      return `GitHub unauthenticated API rate limit reached. Try again in about ${waitMins} minute(s).`;
    }
  }
  return 'GitHub unauthenticated API rate limit reached. Please try again later.';
}

async function readStreamWithLimit(response, maxBytes) {
  const contentLength = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new AppError(
      413,
      'ZIP_TOO_LARGE',
      'GitHub repository archive exceeds the 30 MB limit.'
    );
  }

  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new AppError(
          413,
          'ZIP_TOO_LARGE',
          'GitHub repository archive exceeds the 30 MB limit.'
        );
      }
      chunks.push(Buffer.from(value));
    }

    return Buffer.concat(chunks);
  }

  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength > maxBytes) {
    throw new AppError(
      413,
      'ZIP_TOO_LARGE',
      'GitHub repository archive exceeds the 30 MB limit.'
    );
  }
  return Buffer.from(arrayBuffer);
}

/**
 * Downloads and safely extracts a public GitHub repository archive.
 */
export async function ingestPublicGitHubRepo(
  rawUrl,
  { fetchImpl = globalThis.fetch } = {}
) {
  const { owner, repo, branch, canonicalUrl } = parseGitHubUrl(rawUrl);

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'CodeAtlas-Server/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  let metaResponse;
  try {
    metaResponse = await fetchImpl(
      `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
      { headers, signal: AbortSignal.timeout(15000) }
    );
  } catch (err) {
    if (err?.name === 'TimeoutError') {
      throw new AppError(
        504,
        'GITHUB_TIMEOUT',
        'Timed out contacting GitHub. Please try again.'
      );
    }
    throw new AppError(
      502,
      'GITHUB_UNREACHABLE',
      'Unable to reach GitHub API right now.'
    );
  }

  if (metaResponse.status === 404) {
    throw new AppError(
      404,
      'GITHUB_REPO_NOT_FOUND',
      'Repository not found or is private. Only public GitHub repositories are supported.'
    );
  }

  if (!metaResponse.ok) {
    const errText = await metaResponse.text().catch(() => '');
    if (isRateLimitedResponse(metaResponse, errText)) {
      throw new AppError(
        429,
        'GITHUB_RATE_LIMIT',
        buildRateLimitMessage(metaResponse)
      );
    }
    if (metaResponse.status === 403) {
      throw new AppError(
        403,
        'GITHUB_ACCESS_DENIED',
        'GitHub denied access to this repository.'
      );
    }
    throw new AppError(
      502,
      'GITHUB_API_ERROR',
      `GitHub API returned unexpected status ${metaResponse.status}.`
    );
  }

  const repoMeta = await metaResponse.json();
  if (repoMeta?.private) {
    throw new AppError(
      404,
      'GITHUB_REPO_NOT_FOUND',
      'Repository not found or is private. Only public GitHub repositories are supported.'
    );
  }

  if (
    typeof repoMeta?.size === 'number' &&
    repoMeta.size > MAX_GITHUB_REPO_KB
  ) {
    throw new AppError(
      413,
      'ZIP_TOO_LARGE',
      'GitHub repository is too large for the 30 MB archive cap.'
    );
  }

  const targetRef = branch || repoMeta?.default_branch || '';
  const encodedRef = targetRef
    ? `/${targetRef.split('/').map(encodeURIComponent).join('/')}`
    : '';

  const zipballUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/zipball${encodedRef}`;

  let zipResponse;
  try {
    zipResponse = await fetchImpl(zipballUrl, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(30000),
    });
  } catch (err) {
    if (err?.name === 'TimeoutError') {
      throw new AppError(
        504,
        'GITHUB_TIMEOUT',
        'Timed out downloading repository archive from GitHub.'
      );
    }
    throw new AppError(
      502,
      'GITHUB_UNREACHABLE',
      'Failed to download repository archive from GitHub.'
    );
  }

  if (zipResponse.status === 404) {
    throw new AppError(
      404,
      'GITHUB_BRANCH_NOT_FOUND',
      branch
        ? `Branch "${branch}" was not found in ${owner}/${repo}.`
        : 'Repository archive could not be found on GitHub.'
    );
  }

  if (!zipResponse.ok) {
    const errText = await zipResponse.text().catch(() => '');
    if (isRateLimitedResponse(zipResponse, errText)) {
      throw new AppError(
        429,
        'GITHUB_RATE_LIMIT',
        buildRateLimitMessage(zipResponse)
      );
    }
    throw new AppError(
      502,
      'GITHUB_DOWNLOAD_FAILED',
      `Failed to download repository archive (HTTP ${zipResponse.status}).`
    );
  }

  const zipBuffer = await readStreamWithLimit(zipResponse, MAX_ZIP_BYTES);
  const extracted = await extractFilesFromZipBuffer(zipBuffer, {
    stripTopLevelDir: true,
  });

  return {
    owner,
    repo,
    branch: targetRef || null,
    canonicalUrl,
    defaultName: `${owner}/${repo}`,
    ...extracted,
  };
}
