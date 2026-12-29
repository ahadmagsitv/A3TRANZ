"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, MapPinOff, Phone, Truck } from "lucide-react";
import { RouteLine, TrackMap } from "@/components/TrackMap";
import type { PortalJob, PortalPosition } from "@/data/contracts/portal";
import type { LatLng } from "@/data/contracts/tracking";
import { ago, clock } from "@/data/repos/format";
import { COMPANY } from "@/lib/company";
import { cluster, countJobs, isStale, nextToArrive, PORTAL_STATUS, type PortalBucket } from "@/lib/portal";
import { useLoad } from "@/lib/useLoad";

/** ponytail: asks again every 30 s. Swap for the customer's WebSocket channel when the server has it. */
export function useLive<T>(fetcher: () => Promise<T>, key = "") {
  const load = useLoad(fetcher, key);
  const { reload } = load;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 5_000);
    const poll = setInterval(reload, 30_000);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [reload]);
  return { ...load, now };
}

export const place = (location: string) => location.split(",")[0]!;
export const jobName = (j: Pick<PortalJob, "id" | "containerNo">) => j.containerNo || `#${j.id}`;
export const jobHref = (id: string) => `/portal/jobs/${encodeURIComponent(id)}`;

export function PortalPill({ job }: { job: Pick<PortalJob, "status"> }) {
  const { label, tone } = PORTAL_STATUS[job.status];
  return <span className={`spill ${tone}`}>{label}</span>;
}

/** Every position on the portal says how old it is. */
export function Age({ position: p, now, long = false }: { position: PortalPosition | null; now: number; long?: boolean }) {
  if (!p) return <span className="ago">Waiting for a location</span>;
  const stale = isStale(p, now);
  return (
    <span className={`ago${stale ? " stale" : ""}`}>
      <span className={`livedot${stale ? " stale" : ""}`} />
      {long ? `${stale ? "Last location" : "Updated"} ` : ""}{ago(p.at, now)}
    </span>
  );
}

const BAR: { key: PortalBucket; tone: string; label: string }[] = [
  { key: "delivered", tone: "c-done", label: "Delivered" },
  { key: "moving", tone: "c-progress", label: "On the move" },
  { key: "scheduled", tone: "c-pending", label: "Scheduled" },
];

export function DeliveryBar({ jobs, small = false }: { jobs: PortalJob[]; small?: boolean }) {
  const n = countJobs(jobs);
  return (
    <>
      <div className={`cnbar${small ? " sm" : ""}`} role="img" aria-label={BAR.map((b) => `${n[b.key]} ${b.label.toLowerCase()}`).join(", ")}>
        {BAR.filter((b) => n[b.key]).map((b) => <i key={b.key} className={b.tone} style={{ width: `${(n[b.key] / jobs.length) * 100}%` }} />)}
      </div>
      {!small && (
        <div className="cnleg">{BAR.map((b) => <span key={b.key}><i className={`sw ${b.tone}`} />{b.label} <b>{n[b.key]}</b></span>)}</div>
      )}
    </>
  );
}

/** Trucks labelled by container number, never by driver or unit. */
export function PortalMap({ title, jobs, now, path = [], fitKey, single = false }: { title: string; jobs: PortalJob[]; now: number; path?: LatLng[]; fitKey: string; single?: boolean }) {
  const router = useRouter();
  const moving = jobs.filter((j) => j.position);
  const next = single ? moving[0]?.id : nextToArrive(moving, now);
  const drops = [...new Map(moving.flatMap((j) => (j.position!.destination ? [[j.position!.destination.label, j.position!.destination] as const] : []))).values()];

  return (
    <TrackMap
      title={title}
      fitKey={`${fitKey}|${moving.map((j) => j.id).join()}`}
      points={[...moving.map((j) => j.position!), ...drops, ...path]}
      overlay={(at) => (
        <>
          <RouteLine points={path} place={at} />
          {path[0] && <span className="tpt start" style={at(path[0])} />}
          {drops.map((d) => (
            <div className="mkr dest" key={d.label} style={at(d)}>
              <span className="mb"><MapPin />{d.label}</span><span className="mt" /><span className="mp"><MapPin /></span>
            </div>
          ))}
          {cluster(moving.map((job) => ({ job, ...at(job.position!) }))).map((group) => {
            const { job, left, top } = group[0]!;
            if (group.length > 1) {
              return (
                <div className="mkr" key={job.id} style={{ left, top }}>
                  <span className="mb">{group.length} trucks <span className="sub2">{group.map((g) => jobName(g.job)).join(", ")}</span></span>
                  <span className="mt" /><span className="mp"><b style={{ font: "800 13px var(--f)" }}>{group.length}</b></span>
                </div>
              );
            }
            const p = job.position!;
            const stale = isStale(p, now);
            return (
              <button type="button" key={job.id} className={`mkr${stale ? " stale" : job.id === next ? " sel" : ""}`} style={{ left, top }} disabled={single} onClick={() => router.push(jobHref(job.id))}>
                <span className="mb">{single ? "Your load" : jobName(job)} <span className="sub2">{stale || single || !p.etaAt ? ago(p.at, now) : `ETA ${clock(p.etaAt)}`}</span></span>
                <span className="mt" /><span className="mp"><Truck /></span>
              </button>
            );
          })}
        </>
      )}
    >
      {moving.length === 0 ? (
        <div className="ovl center">
          <span className="tlbl" style={{ position: "static", transform: "none", margin: 0, padding: "10px 20px", fontSize: 13 }}><MapPinOff />No truck is sharing its location right now</span>
        </div>
      ) : (
        <div className="mlegend">
          {single ? (
            <><span><i className="sw sel" />Your load</span><span><i className="sw" />Route so far</span></>
          ) : (
            <><span><i className="sw" />On the move</span><span><i className="sw sel" />Next to arrive</span></>
          )}
          <span><i className="sw stale" />Location not updating</span>
          <span><i className="sw dest" />Delivery point</span>
        </div>
      )}
    </TrackMap>
  );
}

export function DispatchCard() {
  return (
    <div className="card noprint">
      <div className="card-h"><h3>Questions about this load?</h3></div>
      <div style={{ padding: "16px 20px" }}>
        <a href={`tel:${COMPANY.dispatchPhone.replace(/\D/g, "")}`} style={{ display: "flex", alignItems: "center", gap: 11 }}>
          <span style={{ width: 40, height: 40, borderRadius: 10, background: "var(--navy)", color: "#fff", display: "grid", placeItems: "center", flexShrink: 0 }}><Phone style={{ width: 19 }} /></span>
          <span>
            <span style={{ display: "block", font: "700 14px var(--f)", color: "var(--text)" }}>{COMPANY.dispatchPhone}</span>
            <span className="t-sub">A 3 Transport dispatch · {COMPANY.dispatchHours}</span>
          </span>
        </a>
        <div className="v2note" style={{ marginTop: 12, lineHeight: 1.55 }}>Please call dispatch rather than the driver. Drivers can’t take calls while the truck is moving.</div>
      </div>
    </div>
  );
}
