import Groq from 'groq-sdk';
import { AppError } from '../utils/AppError.js';

export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';

export function getGroqModel() {
  return process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL;
}

export function createGroqClient(apiKey = process.env.GROQ_API_KEY) {
  if (!apiKey) {
    return null;
  }
  return new Groq({ apiKey });
}

function getHttpStatus(err) {
  return Number(err?.status ?? err?.statusCode ?? err?.response?.status) || 0;
}

function isRetryableGroqError(err) {
  const status = getHttpStatus(err);
  if (status === 429 || (status >= 500 && status < 600)) {
    return true;
  }
  const code = String(err?.code || '').toUpperCase();
  return code === 'ETIMEDOUT' || code === 'ECONNRESET' || code === 'EAI_AGAIN';
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Calls Groq chat.completions.create with exponential backoff on 429 and 5xx errors.
 */
export async function callGroqWithBackoff({
  client,
  params,
  maxRetries = 3,
  baseDelayMs = 600,
  sleepFn = sleep,
}) {
  let attempt = 0;

  while (true) {
    try {
      return await client.chat.completions.create(params);
    } catch (err) {
      const status = getHttpStatus(err);
      const retryable = isRetryableGroqError(err);

      if (retryable && attempt < maxRetries) {
        const retryAfterSec = Number(err?.headers?.get?.('retry-after') ?? err?.headers?.['retry-after']);
        const backoffMs =
          Number.isFinite(retryAfterSec) && retryAfterSec > 0 && retryAfterSec <= 10
            ? retryAfterSec * 1000
            : baseDelayMs * 2 ** attempt + Math.floor(Math.random() * 150);

        attempt += 1;
        await sleepFn(backoffMs);
        continue;
      }

      if (status === 429) {
        throw new AppError(
          429,
          'AI_RATE_LIMIT',
          'AI service is temporarily rate-limited by Groq. Please retry shortly.'
        );
      }

      if (status >= 500 && status < 600) {
        throw new AppError(
          503,
          'AI_UPSTREAM_ERROR',
          'AI service is temporarily unavailable. Please try again shortly.'
        );
      }

      throw new AppError(
        502,
        'AI_REQUEST_FAILED',
        err?.message || 'Failed to generate AI storyboard.'
      );
    }
  }
}
