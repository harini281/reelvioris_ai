/**
 * HTTP client for the REELFORGE API.
 * - Cookies carry the session (httpOnly, set by the server). JavaScript never sees it.
 * - Unsafe methods send the double-submit CSRF token from the rf_csrf cookie as X-CSRF-Token.
 * - Errors are thrown as ApiError with the server's { code, message } detail.
 */
export const CSRF_COOKIE = "rf_csrf";

export class ApiError extends Error {
  status: number;
  code: string;
  extra: Record<string, unknown>;
  constructor(status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export function readCookie(name: string): string | null {
  const m = document.cookie.split("; ").find((c) => c.startsWith(name + "="));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
}

type Listener = () => void;
const unauthorizedListeners = new Set<Listener>();
/** Called when a signed-in request comes back 401 (session expired or revoked elsewhere). */
export function onUnauthorized(fn: Listener) {
  unauthorizedListeners.add(fn);
  return () => {
    unauthorizedListeners.delete(fn);
  };
}

async function ensureCsrf(): Promise<string> {
  let tok = readCookie(CSRF_COOKIE);
  if (!tok) {
    await fetch("/api/v1/auth/csrf", { credentials: "same-origin" });
    tok = readCookie(CSRF_COOKIE);
  }
  if (!tok) throw new ApiError(0, "csrf_unavailable", "Could not start a secure session. Allow cookies for this site and reload.");
  return tok;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = opts.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") headers["X-CSRF-Token"] = await ensureCsrf();

  const ctrl = new AbortController();
  const timer = opts.timeoutMs ? setTimeout(() => ctrl.abort(), opts.timeoutMs) : undefined;
  opts.signal?.addEventListener("abort", () => ctrl.abort());

  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      credentials: "same-origin",
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: ctrl.signal,
    });
  } catch {
    throw new ApiError(0, "network", "Could not reach the REELFORGE server. Check that it is running and try again.");
  } finally {
    if (timer) clearTimeout(timer);
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = (json && json.detail) || {};
    const detail = typeof d === "object" ? d : { message: String(d) };
    const { code = "error", message = "Something went wrong. Try again.", ...extra } = detail as Record<string, unknown>;
    if (res.status === 401 && !path.startsWith("/api/v1/auth/")) unauthorizedListeners.forEach((fn) => fn());
    throw new ApiError(res.status, String(code), String(message), extra);
  }
  return json as T;
}
