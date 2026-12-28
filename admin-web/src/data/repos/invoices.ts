import type { Invoice, InvoicesRepo } from "@/data/contracts/invoices";
import { api, maybe } from "./api";

type One = { invoice: Invoice };
const at = (id: string) => `/invoices/${encodeURIComponent(id)}`;
const post = async (path: string, body?: unknown) => (await api<One>(path, { method: "POST", body })).invoice;

export const invoicesRepo: InvoicesRepo = {
  list: async () => (await api<{ invoices: Invoice[] }>("/invoices")).invoices,
  get: async (id) => (await maybe(api<One>(at(id))))?.invoice ?? null,
  update: async (id, body) => (await api<One>(at(id), { method: "PATCH", body })).invoice,
  markSent: (id) => post(`${at(id)}/mark-sent`),
  markPaid: (id, payment) => post(`${at(id)}/mark-paid`, payment),
  void: (id, reason) => post(`${at(id)}/void`, { reason }),
};
