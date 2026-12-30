type LogContext = Record<string, unknown>;

function safeText(value: unknown): string {
  if (typeof value !== 'string') return String(value ?? '');

  return value
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
    .replace(/(password|token|authorization|secret)\s*[:=]\s*[^,\s;]+/gi, '$1=[REDACTED]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL]');
}

function safeContext(context?: LogContext) {
  if (!context) return {};

  return Object.fromEntries(
    Object.entries(context).map(([key, value]) => [
      key,
      typeof value === 'string' ? safeText(value) : value,
    ]),
  );
}

export function logInfo(event: string, context?: LogContext) {
  console.info(`[WASEEL][INFO][${event}]`, safeContext(context));
}

export function logWarn(event: string, context?: LogContext) {
  console.warn(`[WASEEL][WARN][${event}]`, safeContext(context));
}

export function logError(
  event: string,
  error: unknown,
  context?: LogContext,
) {
  const err =
    error && typeof error === 'object'
      ? (error as Record<string, unknown>)
      : {};

  console.error(`[WASEEL][ERROR][${event}]`, {
    ...safeContext(context),
    errorName: safeText(err.name ?? 'UnknownError'),
    errorMessage: safeText(
      error instanceof Error ? error.message : String(error),
    ),
    status: err.status ?? err.statusCode ?? null,
    code: safeText(err.code ?? ''),
    path: safeText(err.path ?? ''),
  });
}
