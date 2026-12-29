import assert from "node:assert/strict";
import { cluster, consignmentState, countJobs, isStale, nextToArrive, passwordRules, safeNext } from "./portal.ts";

const job = (id: string, status: string, position: object | null = null) => ({ id, status, position }) as never;
const now = Date.parse("2026-12-01T12:00:00Z");
const at = (min: number) => new Date(now - min * 60_000).toISOString();

assert.deepEqual(countJobs([job("a", "delivered"), job("b", "loading"), job("c", "in_transit"), job("d", "scheduled")]), { delivered: 1, moving: 2, scheduled: 1 });
assert.equal(consignmentState([job("a", "delivered")]).label, "Delivered");
assert.equal(consignmentState([job("a", "delivered"), job("b", "scheduled")]).label, "In progress");
assert.equal(consignmentState([]).label, "Scheduled");

assert.equal(isStale({ at: at(4), stale: false }, now), false);
assert.equal(isStale({ at: at(6), stale: false }, now), true);
assert.equal(
  nextToArrive([
    job("late", "in_transit", { at: at(0), stale: false, etaAt: "2026-12-01T14:00:00Z" }),
    job("soon", "in_transit", { at: at(0), stale: false, etaAt: "2026-12-01T13:00:00Z" }),
    job("lost", "in_transit", { at: at(30), stale: true, etaAt: "2026-12-01T12:10:00Z" }),
  ], now),
  "soon",
);
assert.deepEqual(cluster([{ left: 0, top: 0 }, { left: 10, top: 10 }, { left: 200, top: 0 }]).map((g) => g.length), [2, 1]);

assert.deepEqual(passwordRules("short1", "short1").map((r) => r.ok), [false, true, true]);
assert.deepEqual(passwordRules("", "").map((r) => r.ok), [false, false, false]);

assert.equal(safeNext("/portal/jobs/A3-0421/"), "/portal/jobs/A3-0421/");
for (const bad of [null, "//evil.example", "https://evil.example", "/jobs", "/portalevil", "/portal/login/", "/portal/\\evil"]) assert.equal(safeNext(bad), "/portal");
