import type { Consignment, ConsignmentContainer, LegAmounts } from "@/data/contracts/consignments";
import type { JobStatus } from "@/data/contracts/jobs";

type Bucket = "done" | "review" | "progress" | "pending" | "open";
type Progress = Pick<Consignment, "dueAt"> & {
  containers: Pick<ConsignmentContainer, "status" | "driverId" | "live">[];
};

export const BUCKETS: { key: Bucket; label: string }[] = [
  { key: "done", label: "Done" },
  { key: "review", label: "Awaiting approval" },
  { key: "progress", label: "In progress" },
  { key: "pending", label: "Pending" },
  { key: "open", label: "Unassigned" },
];

const bucketOf = (c: Progress["containers"][number]): Bucket => {
  if (c.status === "done") return "done";
  if (c.status === "awaiting_approval") return "review";
  if (c.status === "in_progress" || c.live) return "progress";
  return c.driverId ? "pending" : "open";
};

export function countBuckets(c: Progress): Record<Bucket, number> {
  const n: Record<Bucket, number> = { done: 0, review: 0, progress: 0, pending: 0, open: 0 };
  for (const x of c.containers) n[bucketOf(x)]++;
  return n;
}

/** A consignment's status is always worked out from its jobs, never set. */
export function consignmentStatus(c: Progress, now = Date.now()): JobStatus {
  const n = countBuckets(c);
  const total = c.containers.length;
  if (total > 0 && n.done === total) return "done";
  if (Date.parse(c.dueAt) < now) return "overdue";
  if (total > 0 && n.done + n.review === total) return "awaiting_approval";
  return n.done + n.review + n.progress > 0 ? "in_progress" : "pending";
}

/** Added up in cents, so 33.33 + 33.33 + 33.34 is exactly 100. */
export const legTotal = (l: LegAmounts): number =>
  [l.pickup, l.loading, l.delivery].reduce((sum, x) => sum + Math.round(x * 100), 0) / 100;

export const consignmentValue = (c: Pick<Consignment, "containers">): number =>
  c.containers.reduce((sum, x) => sum + x.price, 0);
