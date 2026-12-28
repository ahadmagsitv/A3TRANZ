import type { LivePosition, TrackingRepo, Trail } from "@/data/contracts/tracking";
import { api } from "./api";

export const trackingRepo: TrackingRepo = {
  live: async () => (await api<{ positions: LivePosition[] }>("/tracking/live")).positions,
  trail: async (jobId) => (await api<{ trail: Trail }>(`/jobs/${encodeURIComponent(jobId)}/trail`)).trail,
};
