import type { LatLng } from "@/data/contracts/tracking";

const TILE = 256;

const world = ({ lat, lng }: LatLng) => {
  const s = Math.min(0.9999, Math.max(-0.9999, Math.sin((lat * Math.PI) / 180)));
  return { x: (lng + 180) / 360, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) };
};

export interface MapView {
  center: LatLng;
  zoom: number;
}

/** Largest whole zoom that keeps every point inside the padded box. */
export function fitView(points: LatLng[], width: number, height: number, pad = 90): MapView {
  const pts = points.map(world);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const room = (px: number) => Math.max(40, px - pad * 2) / TILE;
  const zoom = Math.floor(
    Math.log2(Math.min(room(width) / Math.max(x1 - x0, 1e-9), room(height) / Math.max(y1 - y0, 1e-9))),
  );
  const y = (y0 + y1) / 2;
  return {
    center: { lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI, lng: ((x0 + x1) / 2) * 360 - 180 },
    zoom: Math.min(14, Math.max(3, zoom)),
  };
}

export function project(p: LatLng, view: MapView, width: number, height: number) {
  const scale = TILE * 2 ** view.zoom;
  const a = world(p);
  const c = world(view.center);
  return { left: width / 2 + (a.x - c.x) * scale, top: height / 2 + (a.y - c.y) * scale };
}

export function miles(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
