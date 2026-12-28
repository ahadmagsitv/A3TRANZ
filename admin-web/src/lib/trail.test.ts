import assert from "node:assert/strict";
import { indexAt, trailStats } from "./trail.ts";

const at = (m: number) => new Date(Date.UTC(2026, 0, 1, 8, m)).toISOString();
const points = [0, 10, 20, 40].map((m, i) => ({ at: at(m), lat: 29 + i * 0.1, lng: -95, speedMph: i * 10 }));
const s = trailStats({
  reason: null, complete: true, points, stages: [],
  stops: [{ from: at(5), to: at(15), lat: 29, lng: -95, label: "Gate" }],
  gaps: [{ from: at(20), to: at(26) }],
});
assert.equal(s.drivingMs, 24 * 60_000);
assert.equal(s.topSpeed, 30);
assert.ok(Math.abs(s.distance - 20.7) < 0.2, String(s.distance));
assert.equal(indexAt(points, Date.parse(at(0)) - 1), 0);
assert.equal(indexAt(points, Date.parse(at(19))), 1);
assert.equal(indexAt(points, Date.parse(at(99))), 3);
console.log("trail ok");
