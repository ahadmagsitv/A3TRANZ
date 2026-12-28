import type { Trail, TrailPoint } from "@/data/contracts/tracking";
import { miles } from "./geo.ts";

export interface TrailStats {
  start: number;
  end: number;
  distance: number;
  stoppedMs: number;
  drivingMs: number;
  gapMs: number;
  topSpeed: number;
  /** Miles covered by the time each point was recorded. */
  covered: number[];
}

const span = (rows: { from: string; to: string }[]) =>
  rows.reduce((sum, r) => sum + Date.parse(r.to) - Date.parse(r.from), 0);

export function trailStats({ points, stops, gaps }: Trail): TrailStats {
  const covered: number[] = [];
  points.forEach((p, i) => covered.push(i ? covered[i - 1]! + miles(points[i - 1]!, p) : 0));
  const start = Date.parse(points[0]!.at);
  const end = Date.parse(points.at(-1)!.at);
  const stoppedMs = span(stops);
  const gapMs = span(gaps);
  return {
    start,
    end,
    distance: covered.at(-1)!,
    stoppedMs,
    gapMs,
    drivingMs: Math.max(0, end - start - stoppedMs - gapMs),
    topSpeed: Math.max(...points.map((p) => p.speedMph)),
    covered,
  };
}

/** Index of the last position recorded at or before `time`. */
export function indexAt(points: TrailPoint[], time: number): number {
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (Date.parse(points[mid]!.at) <= time) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
