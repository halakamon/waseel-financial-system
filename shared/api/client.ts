import type { ApiResponse, TokenPair } from '../types';

export class WaseelApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly path?: string;
  readonly rawMessage: string | string[];

  constructor(params: {
    statusCode: number;
    code: string;
    message: string | string[];
    path?: string;
  }) {
    const joined = Array.isArray(params.message) ? params.message.join(' • ') : params.message;
    super(joined);
    this.name = 'WaseelApiError';
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.path = params.path;
    this.rawMessage = params.message;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
  getAccessToken: () => string | null;
  getRefreshToken: () => string | null;
  onTokensRefreshed: (tokens: TokenPair) => void;
  onSessionExpired: () => void;
  timeoutMs?: number;
  fetchCache?: 'default' | 'no-store' | 'reload' | 'no-cache' | 'force-cache' | 'only-if-cached';
}

export type QueryValue = string | number | boolean | null | undefined;
export type QueryParams = Record<string, QueryValue>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: QueryParams;
  auth?: boolean;
  headers?: Record<string, string>;
}

const SKIP_REFRESH_PATHS = new Set(['/auth/login', '/auth/refresh', '/auth/logout']);

function buildUrl(baseUrl: string, path: string, query?: QueryParams): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  let url = `${cleanBase}${cleanPath}`;

  if (query) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue;
      params.append(key, String(value));
    }
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }

  return url;
}

export function createHttpClient(config: ApiClientConfig) {
  const timeoutMs = config.timeoutMs ?? 20_000;
  // Single-flight mutex so parallel 401s share ONE refresh request
  let refreshPromise: Promise<TokenPair | null> | null = null;

  async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer: ReturnType<typeof setTimeout> = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, ...(config.fetchCache ? { cache: config.fetchCache } : {}), signal: controller.signal });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new WaseelApiError({
          statusCode: 408,
          code: 'REQUEST_TIMEOUT',
          message: 'انتهت مهلة الاتصال بالخادم',
        });
      }
      throw new WaseelApiError({
        statusCode: 0,
        code: 'NETWORK_ERROR',
        message: 'تعذر الاتصال بالخادم، تحقق من الشبكة',
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async function parseEnvelope<T>(response: Response): Promise<T> {
    let json: ApiResponse<T> | null = null;
    try {
      json = (await response.json()) as ApiResponse<T>;
    } catch {
      if (!response.ok) {
        throw new WaseelApiError({
          statusCode: response.status,
          code: 'HTTP_ERROR',
          message: response.statusText || 'خطأ غير متوقع من الخادم',
        });
      }
      return undefined as T;
    }

    if (!response.ok || (json && json.success === false)) {
      const err = json && json.success === false ? json.error : null;
      throw new WaseelApiError({
        statusCode: err?.statusCode ?? response.status,
        code: err?.code ?? 'HTTP_ERROR',
        message: err?.message ?? 'حدث خطأ أثناء تنفيذ الطلب',
        path: err?.path,
      });
    }

    return (json as { success: true; data: T }).data;
  }

  async function refreshTokensSingleFlight(): Promise<TokenPair | null> {
    if (refreshPromise) return refreshPromise;

    const currentRefresh = config.getRefreshToken();
    if (!currentRefresh) {
      config.onSessionExpired();
      return null;
    }

    refreshPromise = (async () => {
      try {
        const res = await fetchWithTimeout(buildUrl(config.baseUrl, '/auth/refresh'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: currentRefresh }),
        });

        if (!res.ok) {
          config.onSessionExpired();
          return null;
        }

        const tokens = await parseEnvelope<TokenPair>(res);
        if (!tokens?.accessToken || !tokens?.refreshToken) {
          config.onSessionExpired();
          return null;
        }

        config.onTokensRefreshed(tokens);
        return tokens;
      } catch {
        config.onSessionExpired();
        return null;
      } finally {
        refreshPromise = null;
      }
    })();

    return refreshPromise;
  }

  async function request<T>(
    path: string,
    options: RequestOptions = {},
    hasRetried = false,
  ): Promise<T> {
    const method = options.method ?? 'GET';
    const useAuth = options.auth !== false;
    const headers: Record<string, string> = { ...(options.headers ?? {}) };

    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (useAuth) {
      const token = config.getAccessToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    const url = buildUrl(config.baseUrl, path, options.query);
    const response = await fetchWithTimeout(url, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    if (
      response.status === 401 &&
      useAuth &&
      !hasRetried &&
      !SKIP_REFRESH_PATHS.has(path)
    ) {
      const refreshed = await refreshTokensSingleFlight();
      if (refreshed) {
        return request<T>(path, options, true);
      }
    }

    return parseEnvelope<T>(response);
  }

  return { request, refreshTokensSingleFlight };
}