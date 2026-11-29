import axios from 'axios';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(
  /\/+$/,
  ''
);

const MAX_WAKEUP_RETRIES = 4;
const RETRY_DELAYS_MS = [2000, 3500, 5000, 7000];
const IDEMPOTENT_METHODS = new Set(['get', 'head', 'options']);

let authTokenGetter = null;
let serverStatus = {
  isWakingUp: false,
  attempt: 0,
  maxRetries: MAX_WAKEUP_RETRIES,
};
const listeners = new Set();

function notifyListeners() {
  for (const listener of listeners) {
    listener(serverStatus);
  }
}

function setWakeupStatus(nextStatus) {
  serverStatus = { ...serverStatus, ...nextStatus };
  notifyListeners();
}

/**
 * Registers Clerk's getToken() callback for outgoing API requests.
 */
export function setAuthTokenGetter(getter) {
  authTokenGetter = typeof getter === 'function' ? getter : null;
}

/**
 * Subscribes a UI listener to Render cold-start wake-up status updates.
 */
export function subscribeServerStatus(listener) {
  listeners.add(listener);
  listener(serverStatus);
  return () => listeners.delete(listener);
}

/**
 * Returns the current server wake-up status snapshot.
 */
export function getServerStatus() {
  return serverStatus;
}

function isWakeupError(error) {
  if (!error || axios.isCancel(error) || error.code === 'ERR_CANCELED') {
    return false;
  }

  const isTimeout =
    error.code === 'ECONNABORTED' ||
    error.code === 'ETIMEDOUT' ||
    Boolean(error.message && error.message.toLowerCase().includes('timeout'));

  const status = error.response?.status;
  const isColdStartGateway = status === 502 || status === 503 || status === 504;
  const isUnreachable = !error.response && Boolean(error.request);

  return isTimeout || isColdStartGateway || isUnreachable;
}

function waitWithSignal(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new axios.CanceledError('Request canceled'));
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      reject(new axios.CanceledError('Request canceled'));
    }

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: {
    Accept: 'application/json',
  },
});

api.interceptors.request.use(async (config) => {
  if (authTokenGetter && !config.skipAuth) {
    try {
      const token = await authTokenGetter();
      if (token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Public routes continue without an auth token if session retrieval fails.
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    if (serverStatus.isWakingUp) {
      setWakeupStatus({ isWakingUp: false, attempt: 0 });
    }
    return response;
  },
  async (error) => {
    const config = error.config;
    const method = (config?.method || 'get').toLowerCase();
    const canRetry =
      Boolean(config) &&
      (IDEMPOTENT_METHODS.has(method) || config.retryOnWakeup === true) &&
      !config.signal?.aborted &&
      isWakeupError(error);

    if (canRetry) {
      const retryCount = config.__wakeupRetryCount || 0;
      if (retryCount < MAX_WAKEUP_RETRIES) {
        const nextAttempt = retryCount + 1;
        config.__wakeupRetryCount = nextAttempt;
        setWakeupStatus({
          isWakingUp: true,
          attempt: nextAttempt,
          maxRetries: MAX_WAKEUP_RETRIES,
        });

        const delayMs = RETRY_DELAYS_MS[retryCount] || 5000;
        await waitWithSignal(delayMs, config.signal);
        return api.request(config);
      }
    }

    if (serverStatus.isWakingUp) {
      setWakeupStatus({ isWakingUp: false, attempt: 0 });
    }
    return Promise.reject(error);
  }
);

/**
 * Extracts a clean user-facing message from API JSON errors or Axios failures.
 */
export function extractApiErrorMessage(err) {
  const apiMessage = err?.response?.data?.error?.message;
  if (apiMessage) {
    return apiMessage;
  }
  if (err?.code === 'ECONNABORTED' || err?.code === 'ETIMEDOUT') {
    return 'The API server timed out while starting up. Please try again.';
  }
  if (!err?.response && err?.request) {
    return 'Unable to reach the API server. Verify it is running and CORS is configured.';
  }
  return err?.message || 'Unexpected request failure.';
}
