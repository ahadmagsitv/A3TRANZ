import { AuthError, type AuthErrorCode } from "@a3/domain";

export const BASE = process.env.NEXT_PUBLIC_API_URL ?? "https://backend.a3tranz.appcrops.com";

const tokenStore = (TOKEN_KEY: string) => ({
  get: (): string | null =>
    typeof window === "undefined"
      ? null
      : window.localStorage.getItem(TOKEN_KEY) ?? window.sessionStorage.getItem(TOKEN_KEY),
  set: (t: string | null, remember = true): void => {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(TOKEN_KEY);
    window.sessionStorage.removeItem(TOKEN_KEY);
    if (t) (remember ? window.localStorage : window.sessionStorage).setItem(TOKEN_KEY, t);
  },
});

export const token = tokenStore("a3.token");
/** The customer portal's own login. Never sent to an office endpoint, and the office token never to the portal's. */
export const portalToken = tokenStore("a3.portal-token");

interface ApiErrorBody {
  code?: string;
  message?: string;
  field?: "email" | "password";
  attemptsLeft?: number;
  lockedUntil?: string;
}

type SessionEndedHandler = (reason: string) => void;
const sessionEndedHandlers = new Set<SessionEndedHandler>();

export function onSessionEnded(fn: SessionEndedHandler): () => void {
  sessionEndedHandlers.add(fn);
  return () => sessionEndedHandlers.delete(fn);
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly body: ApiErrorBody;
  constructor(status: number, code: string, message: string, body: ApiErrorBody = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

const AUTH_CODES = new Set<string>([
  "invalid_credentials",
  "password_too_short",
  "unknown_email",
  "inactive_account",
  "network",
]);

export interface ApiInit {
  method?: string;
  body?: unknown;
  /** Sign the request with the customer portal's token. */
  portal?: boolean;
}

/** V2 screens without a V2 backend: NEXT_PUBLIC_V2_DEMO=1 answers the CR-02 endpoints in the browser. */
export async function api<T>(path: string, init: ApiInit = {}): Promise<T> {
  if (process.env.NEXT_PUBLIC_V2_DEMO === "1") {
    const { demoApi } = await import("@/data/demo/demoApi");
    return demoApi<T>(path, init, request);
  }
  return request<T>(path, init);
}

async function request<T>(path: string, init: ApiInit = {}): Promise<T> {
  const t = (init.portal ? portalToken : token).get();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: init.method ?? "GET",
      headers: {
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
        ...(t ? { authorization: `Bearer ${t}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new AuthError("network", "Cannot reach the server. Check your connection.");
  }

  if (res.status === 204) return undefined as T;

  const body: unknown = await res.json().catch(() => ({}));

  if (!res.ok) {
    const e = body as ApiErrorBody;
    const code = e.code ?? "error";
    const message = e.message ?? `Request failed (${res.status}).`;

    if (init.portal) throw new ApiError(res.status, code, message, e);

    if (res.status === 401 || code === "inactive_account") {
      if (!path.startsWith("/auth/login")) {
        token.set(null);
        sessionEndedHandlers.forEach((fn) => fn(message));
      }
    }
    if (AUTH_CODES.has(code)) {
      throw new AuthError(code as AuthErrorCode, message, e.field);
    }
    throw new ApiError(res.status, code, message);
  }

  return body as T;
}

export async function maybe<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export async function uploadFile(
  file: File,
  meta:
    | { jobId: string; purpose: "attachment" | "job_photo" }
    | { threadId: string; purpose: "message" }
    | { groupId: string; purpose: "message" },
): Promise<{ key: string; name: string; sizeBytes: number; kind: "document" | "photo" }> {
  const { key, url, fields } = await api<{
    key: string;
    url: string;
    fields: Record<string, string>;
  }>("/uploads/presign", {
    method: "POST",
    body: {
      ...meta,
      contentType: file.type,
      contentLength: file.size,
    },
  });

  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append("file", file);

  const res = await fetch(url, { method: "POST", body: form });
  if (!res.ok) {
    const why = await res
      .json()
      .then((b: { error?: { message?: string } }) => b.error?.message)
      .catch(() => undefined);
    throw new ApiError(res.status, "upload_failed", `Could not upload ${file.name}${why ? `: ${why}` : "."}`);
  }

  return {
    key,
    name: file.name,
    sizeBytes: file.size,
    kind: file.type.startsWith("image/") ? "photo" : "document",
  };
}
