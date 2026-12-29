import type { Consignment, ConsignmentsRepo } from "@/data/contracts/consignments";
import { api, maybe } from "./api";

type One = { consignment: Consignment };
const at = (id: string) => `/consignments/${encodeURIComponent(id)}`;

export const consignmentsRepo: ConsignmentsRepo = {
  list: async () => (await api<{ consignments: Consignment[] }>("/consignments")).consignments,
  get: async (id) => (await maybe(api<One>(at(id))))?.consignment ?? null,
  create: async (body) => (await api<One>("/consignments", { method: "POST", body })).consignment,
  update: async (id, body) => (await api<One>(at(id), { method: "PATCH", body })).consignment,
  async assignJob(id, jobId, body) {
    await api(`/jobs/${encodeURIComponent(jobId)}`, { method: "PATCH", body });
    return (await api<One>(at(id))).consignment;
  },
  addJob: async (id, body) => (await api<One>(`${at(id)}/jobs`, { method: "POST", body })).consignment,
};
