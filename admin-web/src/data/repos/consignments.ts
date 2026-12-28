import type { Consignment, ConsignmentsRepo } from "@/data/contracts/consignments";
import { api, maybe } from "./api";

type One = { consignment: Consignment };
const at = (id: string) => `/consignments/${encodeURIComponent(id)}`;

export const consignmentsRepo: ConsignmentsRepo = {
  list: async () => (await api<{ consignments: Consignment[] }>("/consignments")).consignments,
  get: async (id) => (await maybe(api<One>(at(id))))?.consignment ?? null,
  create: async (body) => (await api<One>("/consignments", { method: "POST", body })).consignment,
  update: async (id, body) => (await api<One>(at(id), { method: "PATCH", body })).consignment,
  addContainers: async (id, containers) =>
    (await api<One>(`${at(id)}/containers`, { method: "POST", body: { containers } })).consignment,
  assign: async (id, assignments) =>
    (await api<One>(`${at(id)}/assign`, { method: "POST", body: { assignments } })).consignment,
};
