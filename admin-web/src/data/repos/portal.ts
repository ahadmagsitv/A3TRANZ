import type { PortalAccount, PortalConsignment, PortalInvoice, PortalJob, PortalJobDetail, PortalRepo } from "@/data/contracts/portal";
import { api, ApiError, maybe, portalToken, type ApiInit } from "./api";

const VIEW_AS = "a3.portal-view-as";

export interface ViewAs {
  customerId: string;
  /** The office page to go back to. */
  from: string;
}

/** Set while someone in the office looks at the portal as one customer. Lives in this tab only. */
export const viewAs = {
  get: (): ViewAs | null => {
    const raw = typeof window === "undefined" ? null : window.sessionStorage.getItem(VIEW_AS);
    return raw ? (JSON.parse(raw) as ViewAs) : null;
  },
  set: (customerId: string) =>
    window.sessionStorage.setItem(VIEW_AS, JSON.stringify({ customerId, from: window.location.pathname + window.location.search } satisfies ViewAs)),
  clear: () => window.sessionStorage.removeItem(VIEW_AS),
};

async function call<T>(path: string, init: ApiInit = {}): Promise<T> {
  const as = viewAs.get();
  if (as) {
    if (init.method && init.method !== "GET") throw new ApiError(403, "read_only", "You are viewing as the customer. Nothing can be changed here.");
    return api<T>(`/customers/${encodeURIComponent(as.customerId)}/portal/view-as${path}`);
  }
  try {
    return await api<T>(`/portal${path}`, { ...init, portal: true });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401 && !path.startsWith("/auth/")) {
      portalToken.set(null);
      window.location.assign(`/portal/login/?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }
    throw e;
  }
}

const post = (body?: unknown): ApiInit => ({ method: "POST", body });
const account = async (p: Promise<{ account: PortalAccount }>) => (await p).account;
const seg = encodeURIComponent;

export const portalRepo: PortalRepo = {
  async login(email, password) {
    viewAs.clear();
    const { token } = await call<{ token: string }>("/auth/login", post({ email, password }));
    portalToken.set(token);
  },
  async logout() {
    try {
      await call("/auth/logout", post());
    } finally {
      portalToken.set(null);
    }
  },
  forgot: async (email) => void (await call("/auth/forgot", post({ email }))),
  reset: async (token, password) => void (await call("/auth/reset", post({ token, password }))),
  setPassword: (password) => account(call("/auth/set-password", post({ password }))),
  changePassword: (current, next) => account(call("/settings/password", post({ current, next }))),
  account: () => account(call("/settings")),
  setEmails: (body) => account(call("/settings", { method: "PATCH", body })),
  jobs: async () => (await call<{ jobs: PortalJob[] }>("/jobs")).jobs,
  job: async (id) => (await maybe(call<{ job: PortalJobDetail }>(`/jobs/${seg(id)}`)))?.job ?? null,
  consignments: async () => (await call<{ consignments: PortalConsignment[] }>("/consignments")).consignments,
  consignment: async (id) => (await maybe(call<{ consignment: PortalConsignment }>(`/consignments/${seg(id)}`)))?.consignment ?? null,
  invoices: async () => (await call<{ invoices: PortalInvoice[] }>("/invoices")).invoices,
  invoice: async (id) => (await maybe(call<{ invoice: PortalInvoice }>(`/invoices/${seg(id)}`)))?.invoice ?? null,
};
