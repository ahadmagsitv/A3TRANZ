import type { PortalInvoice, PortalJob, PortalJobStatus, PortalPosition } from "@/data/contracts/portal";

const STALE_MS = 5 * 60_000;

export const PORTAL_STATUS: Record<PortalJobStatus, { label: string; tone: string }> = {
  scheduled: { label: "Scheduled", tone: "sp-pending" },
  at_pickup: { label: "At pickup", tone: "sp-progress live" },
  loading: { label: "Loading", tone: "sp-progress live" },
  in_transit: { label: "In transit", tone: "sp-progress live" },
  delivered: { label: "Delivered", tone: "sp-done" },
};

export type PortalBucket = "delivered" | "moving" | "scheduled";
export const bucketOf = (j: Pick<PortalJob, "status">): PortalBucket =>
  j.status === "delivered" || j.status === "scheduled" ? j.status : "moving";

export function countJobs(jobs: Pick<PortalJob, "status">[]): Record<PortalBucket, number> {
  const n = { delivered: 0, moving: 0, scheduled: 0 };
  for (const j of jobs) n[bucketOf(j)]++;
  return n;
}

export function consignmentState(jobs: Pick<PortalJob, "status">[]): { label: string; tone: string } {
  const n = countJobs(jobs);
  if (jobs.length > 0 && n.delivered === jobs.length) return PORTAL_STATUS.delivered;
  return n.delivered + n.moving > 0 ? { label: "In progress", tone: "sp-progress live" } : PORTAL_STATUS.scheduled;
}

/** Also true when this page has stopped getting updates, whatever the server last said. */
export const isStale = (p: Pick<PortalPosition, "at" | "stale">, now: number): boolean => p.stale || now - Date.parse(p.at) > STALE_MS;

/** The moving truck with the earliest arrival. */
export function nextToArrive(jobs: PortalJob[], now: number): string | null {
  const due = jobs.filter((j) => j.position?.etaAt && !isStale(j.position, now));
  return due.sort((a, b) => a.position!.etaAt!.localeCompare(b.position!.etaAt!))[0]?.id ?? null;
}

/** Groups markers that would sit on top of each other. */
export function cluster<T extends { left: number; top: number }>(items: T[], px = 40): T[][] {
  const groups: T[][] = [];
  for (const item of items) {
    const near = groups.find((g) => Math.hypot(g[0]!.left - item.left, g[0]!.top - item.top) < px);
    if (near) near.push(item);
    else groups.push([item]);
  }
  return groups;
}

export const portalInvoiceLabel = (state: "sent" | "paid" | "overdue" | PortalInvoice["status"]): string =>
  state === "sent" ? "Unpaid" : state === "overdue" ? "Overdue" : "Paid";

export const MIN_PASSWORD = 10;
export const passwordRules = (next: string, again: string) => [
  { label: `At least ${MIN_PASSWORD} characters`, ok: next.length >= MIN_PASSWORD },
  { label: "Includes a number", ok: /\d/.test(next) },
  { label: "Both new passwords match", ok: next !== "" && next === again },
];

/** Where to go after sign-in. Only ever a page of this portal. */
export const safeNext = (next: string | null): string => (next && /^\/portal(\/(?!login)[^\\]*)?$/.test(next) ? next : "/portal");
