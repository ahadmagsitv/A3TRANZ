"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { fitView, project, type MapView } from "@/lib/geo";
import type { LatLng } from "@/data/contracts/tracking";

const HOUSTON: LatLng = { lat: 29.7539, lng: -95.1753 };

export type Place = (p: LatLng) => { left: number; top: number };

/**
 * Our own markers drawn over a key-free Google embed. The view only refits when `fitKey` changes,
 * so incoming pings move markers without reloading the map.
 * ponytail: no panning — the embed can't report a drag. Swap in the Maps JS API once the client's key exists.
 */
export function TrackMap({
  title,
  points,
  fitKey,
  zoomable = true,
  pad,
  style,
  overlay,
  children,
}: {
  title: string;
  points: LatLng[];
  fitKey: string;
  zoomable?: boolean;
  pad?: number;
  style?: CSSProperties;
  overlay?: (place: Place) => ReactNode;
  children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [fitted, setFitted] = useState<{ key: string; view: MapView } | null>(null);
  const [zoom, setZoom] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setSize({ w: Math.round(width), h: Math.round(height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const key = size && `${fitKey}|${size.w}x${size.h}|${points.length > 0}`;
  if (size && key && fitted?.key !== key) {
    setFitted({
      key,
      view: points.length ? fitView(points, size.w, size.h, pad) : { center: HOUSTON, zoom: 11 },
    });
    setZoom(0);
  }

  const view = fitted && { ...fitted.view, zoom: Math.min(18, Math.max(3, fitted.view.zoom + zoom)) };
  const { lat, lng } = view?.center ?? HOUSTON;

  return (
    <div className="tmap" ref={box} style={style}>
      {view && size && (
        <>
          <iframe
            src={`https://maps.google.com/maps?ll=${lat.toFixed(6)},${lng.toFixed(6)}&z=${view.zoom}&output=embed`}
            referrerPolicy="no-referrer-when-downgrade"
            title={title}
            tabIndex={-1}
          />
          <div className="ovl">{overlay?.((p) => project(p, view, size.w, size.h))}</div>
        </>
      )}
      {zoomable && view && (
        <div className="mapzoom">
          <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => z + 1)}>
            <Plus />
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => z - 1)}>
            <Minus />
          </button>
        </div>
      )}
      {children}
    </div>
  );
}

export function RouteLine({
  points,
  place,
  tone = "line",
}: {
  points: LatLng[];
  place: Place;
  tone?: "line" | "line done" | "ahead" | "faint";
}) {
  if (points.length < 2) return null;
  const d = points
    .map((p, i) => {
      const { left, top } = place(p);
      return `${i ? "L" : "M"}${left.toFixed(1)},${top.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg className="trail" aria-hidden="true">
      {tone.startsWith("line") && <path className="halo" d={d} />}
      <path className={tone} d={d} />
    </svg>
  );
}
