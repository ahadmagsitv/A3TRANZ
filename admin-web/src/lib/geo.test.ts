import assert from "node:assert/strict";
import { fitView, miles, project } from "./geo.ts";

const pts = [{ lat: 29.68, lng: -95.0 }, { lat: 29.78, lng: -95.35 }];
const [w, h] = [900, 600];
const view = fitView(pts, w, h, 90);
for (const p of pts) {
  const { left, top } = project(p, view, w, h);
  assert.ok(left >= 90 && left <= w - 90 && top >= 90 && top <= h - 90, `${left},${top}`);
}
const c = project(view.center, view, w, h);
assert.deepEqual([Math.round(c.left), Math.round(c.top)], [450, 300]);
assert.equal(fitView([pts[0]!], w, h).zoom, 14);
assert.ok(Math.abs(miles(pts[0]!, pts[1]!) - 22.1) < 0.5, String(miles(pts[0]!, pts[1]!)));
console.log("geo ok");
