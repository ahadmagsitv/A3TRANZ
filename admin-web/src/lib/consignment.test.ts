import assert from "node:assert/strict";
import { legTotal, consignmentStatus, countBuckets } from "./consignment.ts";

type Row = Parameters<typeof countBuckets>[0]["containers"][number];
const row = (status: Row["status"], driverId: string | null = "D", live = false): Row => ({ status, driverId, live });
const now = Date.parse("2026-12-28T12:00:00Z");
const status = (dueAt: string, ...containers: Row[]) => consignmentStatus({ dueAt, containers }, now);
const later = "2026-12-30T00:00:00Z";
const past = "2026-12-27T00:00:00Z";

assert.equal(status(later, row("pending", null), row("pending")), "pending");
assert.equal(status(later, row("done"), row("pending", null)), "in_progress");
assert.equal(status(later, row("done"), row("awaiting_approval")), "awaiting_approval");
assert.equal(status(past, row("done"), row("awaiting_approval")), "overdue");
assert.equal(status(past, row("done"), row("done")), "done");
assert.equal(status(later), "pending");
assert.deepEqual(
  countBuckets({ dueAt: later, containers: [row("overdue", "D", true), row("overdue"), row("blocked"), row("pending", null)] }),
  { done: 0, review: 0, progress: 1, pending: 2, open: 1 },
);
console.log("consignment ok");

assert.equal(legTotal({ pickup: 0.1, loading: 0.2, delivery: 0 }), 0.3);
assert.equal(legTotal({ pickup: 33.33, loading: 33.33, delivery: 33.34 }), 100);
