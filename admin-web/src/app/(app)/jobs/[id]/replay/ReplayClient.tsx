"use client";
import { use, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase, CheckCircle2, ClipboardCheck, Clock, Download, Flag, Lock, Pause, Play, Route, Truck, X,
} from "lucide-react";
import { Topbar } from "@/components/Topbar";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { LoadError } from "@/components/LoadError";
import { Skeleton } from "@/components/Skeleton";
import { RouteLine, TrackMap } from "@/components/TrackMap";
import { driversRepo } from "@/data/repos/drivers";
import { clock, duration, shortDay } from "@/data/repos/format";
import { jobsRepo } from "@/data/repos/jobs";
import { trackingRepo } from "@/data/repos/tracking";
import type { NoTrailReason, Trail } from "@/data/contracts/tracking";
import { downloadCsv } from "@/lib/csv";
import { jobLabel } from "@/lib/jobLabel";
import { indexAt, trailStats } from "@/lib/trail";
import { useLoad } from "@/lib/useLoad";

const SPEEDS = [1, 4, 16] as const;
/** At 1× one second of playback covers this much of the run. */
const RUN_MS_PER_SECOND = 60_000;

const WHY: Record<NoTrailReason, string> = {
  not_started: "Tracking starts when the driver passes pre-trip. This job hasn’t started, so there is nothing to replay yet.",
  predates_tracking: "This job ran before live tracking was switched on, so nothing was captured.",
  permission_never_granted: "The driver never granted background location, so no positions were sent.",
  no_signal_whole_run: "The phone had no signal for the whole run, so no positions were received.",
  purged: "The route passed its retention window and was deleted automatically.",
};

const SHORT: Record<Exclude<NoTrailReason, "not_started">, string> = {
  predates_tracking: "The job ran before tracking was switched on",
  permission_never_granted: "The driver never granted background location",
  no_signal_whole_run: "The phone had no signal for the whole run",
  purged: "The route passed its retention window and was purged",
};

export default function ReplayClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { data, error, reload } = useLoad(async () => {
    const job = await jobsRepo.get(id);
    if (!job) return null;
    const [trail, driver] = await Promise.all([
      trackingRepo.trail(id),
      job.driverId ? driversRepo.get(job.driverId) : null,
    ]);
    return { job, trail, driver };
  }, id);

  const openJob = () => router.push(`/jobs/${encodeURIComponent(id)}`);
  const trail = data?.trail;
  const hasTrail = Boolean(trail && !trail.reason && trail.points.length > 1);

  function exportCsv() {
    if (!trail) return;
    downloadCsv(`${id}-route.csv`, [
      ["Time (UTC)", "Latitude", "Longitude", "Speed (mph)"],
      ...trail.points.map((p) => [p.at, p.lat, p.lng, p.speedMph]),
    ]);
  }

  return (
    <>
      <Topbar title="Jobs" />
      <div className="content" style={{ display: "flex", flexDirection: "column" }}>
        <div className="page-head" style={{ marginBottom: 16 }}>
          <div>
            <h1>Trip replay</h1>
            <div className="sub">
              {data
                ? [jobLabel(id), data.job.title, data.driver?.name, data.job.truckId, trail?.points[0] && shortDay(trail.points[0].at)]
                    .filter(Boolean)
                    .join(" · ")
                : jobLabel(id)}
            </div>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
            <Button variant="secondary" disabled={!hasTrail} style={hasTrail ? undefined : { opacity: 0.45 }} onClick={exportCsv}>
              {hasTrail ? <Download /> : <Lock />}
              Export route (CSV)
            </Button>
            <Button onClick={openJob}>
              <Briefcase />
              Open job
            </Button>
          </div>
        </div>

        {error ? (
          <LoadError what="this trip" error={error} onRetry={reload} />
        ) : data === undefined ? (
          <Skeleton height={480} />
        ) : data === null ? (
          <EmptyState icon={<Route />} title="Job not found" description={`No job with id ${id}.`} />
        ) : hasTrail ? (
          <Player trail={data.trail} />
        ) : (
          <NoTrail reason={data.trail.reason ?? "no_signal_whole_run"} photos={data.job.evidence.length} onOpenJob={openJob} />
        )}
      </div>
    </>
  );
}

function Player({ trail }: { trail: Trail }) {
  const stats = useMemo(() => trailStats(trail), [trail]);
  const { start, end } = stats;
  const [time, setTime] = useState(end);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(4);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(t) {
      const delta = t - last;
      last = t;
      setTime((now) => Math.min(end, now + (delta / 1000) * RUN_MS_PER_SECOND * speed));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, end]);

  const atEnd = time >= end;
  if (playing && atEnd) setPlaying(false);

  const i = indexAt(trail.points, time);
  const here = trail.points[i]!;
  const pct = (iso: string) => `${((Date.parse(iso) - start) / (end - start)) * 100}%`;
  const inside = (r: { from: string; to: string }) => time >= Date.parse(r.from) && time <= Date.parse(r.to);
  const stop = trail.stops.find(inside);
  const gap = trail.gaps.find(inside);
  const doing = gap ? "No signal" : stop ? `Stopped · ${stop.label}` : atEnd ? (trail.complete ? "End of run" : "Latest position") : `${here.speedMph} mph`;

  function toggle() {
    if (!playing && atEnd) setTime(start);
    setPlaying(!playing);
  }

  return (
    <div style={{ display: "flex", gap: 18, flex: 1, minHeight: 560 }}>
      <TrackMap
        title="Route taken on this job"
        fitKey="trail"
        points={trail.points}
        pad={80}
        style={{ flex: 1 }}
        overlay={(place) => (
          <>
            {!atEnd && <RouteLine points={trail.points} place={place} tone="faint" />}
            <RouteLine points={trail.points.slice(0, i + 1)} place={place} tone={atEnd && trail.complete ? "line done" : "line"} />
            <span className="tpt start" style={place(trail.points[0]!)} />
            <span className="tlbl at-b" style={place(trail.points[0]!)}>
              <Flag />
              {clock(trail.points[0]!.at)} · Start
            </span>
            {trail.stops.map((s) => (
              <span key={s.from} className="tpt stop" style={place(s)} title={`${s.label} · ${duration(Date.parse(s.to) - Date.parse(s.from))}`} />
            ))}
            {atEnd && trail.complete ? (
              <span className="tlbl at-tr" style={place(here)}>
                <CheckCircle2 />
                {clock(here.at)} · Delivered
              </span>
            ) : (
              <div className="mkr sel" style={place(here)}>
                <span className="mb">{clock(new Date(time).toISOString())}</span>
                <span className="mt" />
                <span className="mp"><Truck /></span>
              </div>
            )}
          </>
        )}
      >
        <div className="scrub">
          <div className="scrub-top">
            <button type="button" className="scrub-play" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
              {playing ? <Pause /> : <Play />}
            </button>
            <div>
              <div className="scrub-t">{clock(new Date(time).toISOString())}</div>
              <div className="scrub-s">
                {doing} · {duration(time - start)} elapsed · {stats.covered[i]!.toFixed(1)} mi
              </div>
            </div>
            <div className="scrub-sp" role="group" aria-label="Playback speed">
              {SPEEDS.map((s) => (
                <button type="button" key={s} className={s === speed ? "on" : ""} aria-pressed={s === speed} onClick={() => setSpeed(s)}>
                  {s}×
                </button>
              ))}
            </div>
          </div>
          <div className="scrub-rail">
            <i style={{ width: `${((time - start) / (end - start)) * 100}%` }} />
            {trail.stops.map((s) => <span key={s.from} className="tick stop" style={{ left: pct(s.from) }} />)}
            {trail.stages.map((s) => <span key={s.at} className="tick" style={{ left: pct(s.at) }} title={s.label} />)}
            <span className="hd" style={{ left: `${((time - start) / (end - start)) * 100}%` }} />
            <input
              type="range"
              min={start}
              max={end}
              step={1000}
              value={time}
              aria-label="Position in the trip"
              aria-valuetext={clock(new Date(time).toISOString())}
              onChange={(e) => {
                setPlaying(false);
                setTime(Number(e.target.value));
              }}
            />
          </div>
          <div className="scrub-lbl">
            <span>{clock(trail.points[0]!.at)} · Pre-trip</span>
            <span>{clock(trail.points.at(-1)!.at)}{trail.complete ? " · Delivered" : " · Latest"}</span>
          </div>
        </div>
      </TrackMap>

      <div style={{ width: 380, flexShrink: 0, display: "flex", flexDirection: "column", gap: 18, overflowY: "auto" }}>
        <div className="card" style={{ flexShrink: 0 }}>
          <div className="card-h">
            <h3>Trip summary</h3>
            <span className={`spill ${trail.complete ? "sp-done" : "sp-progress live"}`} style={{ marginLeft: "auto" }}>
              {trail.complete ? "Complete" : "Under way"}
            </span>
          </div>
          <div style={{ padding: "16px 20px" }}>
            <div className="grid-2b" style={{ gap: 10 }}>
              <div className="stat"><span className="t-sub">Distance</span><b>{stats.distance.toFixed(1)} mi</b></div>
              <div className="stat"><span className="t-sub">Total time</span><b>{duration(end - start)}</b></div>
              <div className="stat"><span className="t-sub">Driving</span><b>{duration(stats.drivingMs)}</b></div>
              <div className="stat"><span className="t-sub">Stopped</span><b>{duration(stats.stoppedMs)}</b></div>
            </div>
            <Row label="Top speed">{stats.topSpeed} mph</Row>
            <Row label="Positions">{trail.points.length} recorded</Row>
            <Row label="Gaps">{trail.gaps.length ? `${trail.gaps.length} · ${duration(stats.gapMs)}, no signal` : "None"}</Row>
          </div>
        </div>
        <div className="card" style={{ flexShrink: 0 }}>
          <div className="card-h">
            <h3>Stops over 5 minutes</h3>
            <span className="t-sub" style={{ marginLeft: "auto" }}>{trail.stops.length}</span>
          </div>
          <div style={{ padding: "6px 20px 16px" }}>
            {trail.stops.length === 0 && <div className="t-sub" style={{ paddingTop: 10 }}>No long stops on this run.</div>}
            {trail.stops.map((s) => (
              <div className="stoprow" key={s.from}>
                <span className="si"><Clock /></span>
                <div className="sb">
                  <div className="sn">{s.label}</div>
                  <div className="sm">{clock(s.from)} – {clock(s.to)}</div>
                </div>
                <span className="sd">{duration(Date.parse(s.to) - Date.parse(s.from))}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="card" style={{ flexShrink: 0 }}>
          <div className="card-h"><h3>Stage by stage</h3></div>
          <div style={{ padding: "18px 20px" }}>
            <div className="timeline">
              {trail.stages.map((s) => (
                <div className="tl-i c-done" key={s.at}>
                  <div className="tl-t">{s.label}</div>
                  <div className="tl-m">{clock(s.at)} · {stats.covered[indexAt(trail.points, Date.parse(s.at))]!.toFixed(1)} mi</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="legrow">
      <span className="ll">{label}</span>
      <span className="lc" style={{ color: "var(--text)" }}>{children}</span>
    </div>
  );
}

function NoTrail({ reason, photos, onOpenJob }: { reason: NoTrailReason; photos: number; onOpenJob: () => void }) {
  return (
    <div style={{ display: "flex", gap: 18, flex: 1, minHeight: 480 }}>
      <div className="tmap" style={{ flex: 1, display: "grid", placeItems: "center" }}>
        <EmptyState
          icon={<Route />}
          title={reason === "not_started" ? "This job hasn’t started" : "No route recorded for this job"}
          description={WHY[reason]}
          action={
            <Button variant="secondary" style={{ marginTop: 14 }} onClick={onOpenJob}>
              <ClipboardCheck />
              {photos ? "See the photo evidence instead" : "Open the job"}
            </Button>
          }
        />
      </div>
      {reason !== "not_started" && (
        <div style={{ width: 380, flexShrink: 0 }}>
          <div className="card">
            <div className="card-h"><h3>Other reasons a trail can be missing</h3></div>
            <div style={{ padding: "16px 20px" }}>
              {Object.entries(SHORT)
                .filter(([key]) => key !== reason)
                .map(([key, text]) => <div className="perm no" key={key}><X />{text}</div>)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
