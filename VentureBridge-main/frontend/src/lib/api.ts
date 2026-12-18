/** Fetch wrapper for the VentureBridge API (design sections 4 and 12.7). Cookies are httpOnly; no token touches JS. */

const BASE = "/api";
const SAFE = new Set(["GET", "HEAD"]);

/** Auth routes that must never trigger a refresh attempt. */
const NO_REFRESH = [
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
  "/auth/forgot-password",
  "/auth/reset-password",
];

export interface FieldDetail {
  field: string;
  message: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  details: FieldDetail[];
  retryAfter: number | null;

  constructor(status: number, code: string, message: string, details: FieldDetail[] = [], retryAfter: number | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfter = retryAfter;
  }
}

async function toError(res: Response): Promise<ApiError> {
  const retry = res.headers.get("Retry-After");
  const retryAfter = retry && !Number.isNaN(Number(retry)) ? Number(retry) : null;
  try {
    const body = await res.json();
    const e = body?.error;
    if (e) return new ApiError(res.status, e.code ?? "ERROR", e.message ?? "Request failed", e.details ?? [], retryAfter);
  } catch {
    /* not JSON */
  }
  return new ApiError(res.status, res.status >= 500 ? "INTERNAL" : "ERROR", `Request failed (${res.status})`, [], retryAfter);
}

function raw(path: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("X-Requested-With", "VentureBridge");
  if (!SAFE.has(method) && init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return fetch(`${BASE}${path}`, { ...init, method, headers, credentials: "include" });
}

let refreshing: Promise<boolean> | null = null;

function clearSessionHint() {
  document.cookie = "vb_session=; Max-Age=0; Path=/";
}

async function doRefresh(): Promise<boolean> {
  const run = async (): Promise<boolean> => {
    // Another tab may already have refreshed: probe with a raw call that bypasses this wrapper.
    try {
      const probe = await raw("/auth/me");
      if (probe.ok) return true;
    } catch {
      return false;
    }
    try {
      const res = await raw("/auth/refresh", { method: "POST" });
      return res.ok;
    } catch {
      return false;
    }
  };
  if (typeof navigator !== "undefined" && "locks" in navigator) {
    return navigator.locks.request("vb-refresh", run);
  }
  return run();
}

function refresh(): Promise<boolean> {
  if (!refreshing) {
    refreshing = doRefresh().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

function sessionExpired() {
  if (typeof window === "undefined") return;
  clearSessionHint();
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.assign(`/login?next=${next}&reason=expired`);
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  let res = await raw(path, init);
  const excluded = NO_REFRESH.some((p) => path.startsWith(p));
  if (res.status === 401 && !excluded) {
    const err = await toError(res.clone());
    if (err.code === "TOKEN_EXPIRED" || err.code === "NOT_AUTHENTICATED") {
      const ok = await refresh();
      if (ok) {
        res = await raw(path, init);
      } else {
        sessionExpired();
        throw err;
      }
    }
  }
  if (!res.ok) throw await toError(res);
  return res;
}

async function json<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await request(path, init);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

function filenameFrom(res: Response, fallback: string): string {
  const cd = res.headers.get("Content-Disposition") ?? "";
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd);
  return m?.[1] ? decodeURIComponent(m[1]) : fallback;
}

export const api = {
  get: <T>(path: string) => json<T>(path),
  post: <T>(path: string, body?: unknown) =>
    json<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }),
  put: <T>(path: string, body?: unknown) => json<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  patch: <T>(path: string, body?: unknown) => json<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  del: <T = void>(path: string) => json<T>(path, { method: "DELETE" }),
  /** Fetches a file through the same refresh wrapper and saves it via an object URL. */
  async download(path: string, fallbackName = "report.pdf"): Promise<void> {
    const res = await request(path);
    const blob = await res.blob();
    const name = filenameFrom(res, fallbackName);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};

export function errorMessage(e: unknown, fallback = "Something went wrong. Please try again."): string {
  if (e instanceof ApiError) return e.message;
  return fallback;
}
