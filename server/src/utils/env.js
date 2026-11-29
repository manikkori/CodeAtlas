/**
 * Normalizes an origin URL by trimming whitespace and stripping trailing slashes.
 */
export function normalizeOrigin(origin) {
  return String(origin || '')
    .trim()
    .replace(/\/+$/, '');
}

/**
 * Parses comma-separated CLIENT_URL origins into a unique array.
 */
export function parseAllowedOrigins(rawClientUrl, nodeEnv = process.env.NODE_ENV) {
  const raw = (rawClientUrl ?? '').trim();
  if (!raw) {
    return nodeEnv === 'production' ? [] : ['http://localhost:5173'];
  }

  const origins = raw
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);

  return [...new Set(origins)];
}
