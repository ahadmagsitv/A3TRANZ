"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Briefcase, Check, Clock, Container, Flag, List, Loader, MapPin, MapPinOff, MessageSquare,
  NavigationOff, Play, RefreshCw, ShieldCheck, Truck, X,
} from "lucide-react";
import { Topbar } from "@/components/Topbar";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { CustomerViewButton } from "@/components/JobCards";
import { JobTypeChip } from "@/components/JobTypeChip";
import { LoadError } from "@/components/LoadError";
import { Skeleton } from "@/components/Skeleton";
import { Toast } from "@/components/Toast";
import { RouteLine, TrackMap } from "@/components/TrackMap";
import { customersRepo } from "@/data/repos/customers";
import { driversRepo } from "@/data/repos/drivers";
import { ago, clock, shortName } from "@/data/repos/format";
import { jobsRepo } from "@/data/repos/jobs";
import { trackingRepo } from "@/data/repos/tracking";
import type { LivePosition } from "@/data/contracts/tracking";
import { containerLabel, jobLabel } from "@/lib/jobLabel";
import { useLoad } from "@/lib/useLoad";

const REFRESH_MS = 30_000;

const loadPeople = () => Promise.all([jobsRepo.list(), driversRepo.list(), customersRepo.list()]);

export default function LiveMapClient() {
  const router = useRouter();
  const selectedJob = useSearchParams().get("job");
  const { data: positions, error, reload } = useLoad(trackingRepo.live);
  const { data: people } = useLoad(loadPeople);
  const [query, setQuery] = useState("");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(reload, REFRESH_MS);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [reload]);

  const look = useMemo(() => {
    const [jobs = [], drivers = [], customers = []] = people ?? [];
    const by = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]));
    return { jobs, job: by(jobs), driver: by(drivers), customer: by(customers) };
  }, [people]);

  const name = (id: string) => look.driver.get(id)?.name ?? id;
  const initials = (id: string) => look.driver.get(id)?.initials ?? "—";
  const matches = (driverId: string, jobId: string, truckId: string | null) =>
    `${name(driverId)} ${jobId} ${truckId ?? ""} ${look.job.get(jobId)?.title ?? ""}`
      .toLowerCase()
      .includes(query.trim().toLowerCase());

  const shown = (positions ?? []).filter((p) => matches(p.driverId, p.jobId, p.truckId));
  const waiting = look.jobs.filter(
    (j) => j.driverId && (j.status === "pending" || j.status === "blocked") && matches(j.driverId, j.id, j.truckId),
  );
  const selected = positions?.find((p) => p.jobId === selectedJob) ?? null;
  const liveCount = positions?.filter((p) => !p.stale).length ?? 0;
  const newest = positions?.length ? positions.map((p) => p.at).sort().at(-1)! : null;
  const select = (jobId: string | null) =>
    router.replace(jobId ? `/live?job=${encodeURIComponent(jobId)}` : "/live", { scroll: false });

  const sub = selected
    ? `${name(selected.driverId)} · ${[selected.truckId, selected.chassisId].filter(Boolean).join(" + ")}`
    : !positions
      ? "Getting the latest positions…"
      : positions.length === 0
        ? "Nobody is sharing location right now"
        : `${positions.length} driver${positions.length === 1 ? "" : "s"} on the road · updated ${ago(newest!, now)}`;

  return (
    <>
      <Topbar title="Live map" searchPlaceholder="Search drivers, jobs…" searchValue={query} onSearchChange={setQuery} />
      <div className="content" style={{ display: "flex", flexDirection: "column" }}>
        <div className="page-head" style={{ marginBottom: 16 }}>
          <div>
            <h1>Live map</h1>
            <div className="sub">{sub}</div>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 10 }}>
            {selected ? (
              <>
                <Button variant="secondary" onClick={() => select(null)}>
                  <List />
                  All drivers
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => router.push(`/jobs/${encodeURIComponent(selected.jobId)}?view=chat`)}
                >
                  <MessageSquare />
                  Message driver
                </Button>
                <Button onClick={() => router.push(`/jobs/${encodeURIComponent(selected.jobId)}`)}>
                  <Briefcase />
                  Open job
                </Button>
              </>
            ) : (
              <Button variant="secondary" onClick={reload}>
                <RefreshCw />
                Refresh
              </Button>
            )}
          </div>
        </div>

        {error && !positions ? (
          <LoadError what="the live map" error={error} onRetry={reload} />
        ) : (
          <div style={{ display: "flex", gap: 18, flex: 1, minHeight: 520 }}>
            <TrackMap
              title={selected ? `Live position of ${name(selected.driverId)}` : "Live fleet positions"}
              style={{ flex: 1 }}
              fitKey={selected?.jobId ?? `all-${shown.length}`}
              points={
                selected
                  ? [selected, ...selected.path, ...(selected.destination ? [selected.destination] : [])]
                  : shown
              }
              overlay={(place) => (
                <>
                  {selected && (
                    <>
                      <RouteLine points={selected.path} place={place} />
                      {selected.path[0] && (
                        <>
                          <span className="tpt start" style={place(selected.path[0])} />
                          <span className="tlbl at-b" style={place(selected.path[0])}>
                            <Flag />
                            Started {clock(selected.since)}
                          </span>
                        </>
                      )}
                      {selected.destination && (
                        <div className="mkr dest" style={place(selected.destination)}>
                          <span className="mb">
                            <MapPin />
                            {selected.destination.label}
                          </span>
                          <span className="mt" />
                          <span className="mp">
                            <MapPin />
                          </span>
                        </div>
                      )}
                    </>
                  )}
                  {shown.map((p) => (
                    <Marker
                      key={p.jobId}
                      position={p}
                      now={now}
                      driver={name(p.driverId)}
                      selected={p.jobId === selected?.jobId}
                      style={place(p)}
                      onClick={() => select(p.jobId)}
                    />
                  ))}
                </>
              )}
            >
              {!positions ? (
                <div className="ovl center">
                  <div className="card" style={{ textAlign: "center", padding: "26px 34px" }}>
                    <Loader className="spin" style={{ width: 30, height: 30, color: "var(--navy)" }} />
                    <div style={{ font: "700 15px var(--f)", color: "var(--text)", marginTop: 12 }}>Locating drivers</div>
                  </div>
                </div>
              ) : positions.length === 0 ? (
                <div className="ovl center">
                  <span className="tlbl" style={{ position: "static", transform: "none", margin: 0, padding: "10px 20px", fontSize: 13 }}>
                    <MapPinOff />
                    No active positions
                  </span>
                </div>
              ) : (
                <div className="mlegend">
                  <span><i className="sw" />{selected ? "Route so far" : "Live — sharing"}</span>
                  <span><i className="sw stale" />Signal lost</span>
                  {selected && <span><i className="sw sel" />Selected</span>}
                  {selected && <span><i className="sw dest" />Delivery point</span>}
                </div>
              )}
            </TrackMap>

            {selected ? (
              <SelectedPanel
                position={selected}
                now={now}
                driver={name(selected.driverId)}
                initials={initials(selected.driverId)}
                phone={look.driver.get(selected.driverId)?.phone ?? ""}
                job={look.job.get(selected.jobId)}
                customer={look.customer.get(look.job.get(selected.jobId)?.customerId ?? "")?.name ?? "The customer"}
              />
            ) : (
              <div className="card" style={{ width: 380, flexShrink: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}>
                <div className="card-h">
                  <h3>On the road</h3>
                  {positions && (
                    <span className={`spill ${liveCount ? "sp-progress live" : "sp-pending"}`} style={{ marginLeft: "auto" }}>
                      {liveCount} live
                    </span>
                  )}
                </div>
                <div style={{ flex: 1, overflowY: "auto" }}>
                  {!positions ? (
                    Array.from({ length: 5 }, (_, i) => (
                      <div className="trkrow" key={i}>
                        <Skeleton width={38} height={38} />
                        <div className="b">
                          <Skeleton width="60%" />
                          <div style={{ marginTop: 8 }}><Skeleton width="85%" height={10} /></div>
                        </div>
                      </div>
                    ))
                  ) : positions.length === 0 ? (
                    <EmptyState
                      icon={<NavigationOff />}
                      title="No one on the road"
                      description="Tracking switches on by itself when a driver passes their DOT pre-trip and starts a job."
                      action={
                        <Button style={{ marginTop: 14 }} onClick={() => router.push("/jobs")}>
                          <Briefcase />
                          View jobs
                        </Button>
                      }
                    />
                  ) : shown.length === 0 && waiting.length === 0 ? (
                    <div className="t-sub" style={{ padding: "18px 20px" }}>Nobody matches “{query}”.</div>
                  ) : (
                    shown.map((p) => (
                      <button type="button" className="trkrow" key={p.jobId} onClick={() => select(p.jobId)}>
                        <span className="av">{initials(p.driverId)}</span>
                        <div className="b">
                          <div className="n">
                            <span className={`livedot${p.stale ? " stale" : ""}`} />
                            {name(p.driverId)}
                          </div>
                          <div className="j">{jobLabel(p.jobId)} · {look.job.get(p.jobId)?.title}</div>
                        </div>
                        <div className="r">
                          <div className="eta">{p.stale ? "Signal lost" : clock(p.etaAt)}</div>
                          <div className="ping">{ago(p.at, now)}</div>
                        </div>
                      </button>
                    ))
                  )}
                  {waiting.length > 0 && (
                    <>
                      <div className="section-lbl" style={{ padding: "16px 18px 8px", margin: 0, borderTop: "1px solid var(--hairline)", background: "var(--surface-2)" }}>
                        Assigned, not started · {waiting.length}
                      </div>
                      {waiting.map((j) => (
                        <Link className="trkrow" key={j.id} href={`/jobs/${encodeURIComponent(j.id)}`}>
                          <span
                            className="av"
                            style={
                              j.status === "blocked"
                                ? { background: "rgba(220,38,38,.10)", color: "var(--st-overdue-ink)" }
                                : { background: "var(--surface-3)", color: "var(--text-2)" }
                            }
                          >
                            {initials(j.driverId!)}
                          </span>
                          <div className="b">
                            <div className="n">{name(j.driverId!)}</div>
                            <div className="j">{jobLabel(j.id)} · {j.title}</div>
                          </div>
                          <div className="r">
                            <div className="eta" style={{ color: j.status === "blocked" ? "var(--st-overdue-ink)" : "var(--text-2)" }}>
                              {j.status === "blocked" ? "Blocked" : "Pending"}
                            </div>
                            <div className="ping">{j.status === "blocked" ? "pre-trip failed" : "pre-trip due"}</div>
                          </div>
                        </Link>
                      ))}
                    </>
                  )}
                </div>
                <div className="pager" style={{ borderTop: "1px solid var(--hairline)" }}>
                  <span>Positions refresh every 30s · tracking starts at pre-trip pass</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function Marker({
  position: p, now, driver, selected, style, onClick,
}: {
  position: LivePosition;
  now: number;
  driver: string;
  selected: boolean;
  style: { left: number; top: number };
  onClick: () => void;
}) {
  const detail = p.stale ? ago(p.at, now) : selected ? `${p.speedMph} mph` : shortName(driver);
  return (
    <button
      type="button"
      className={`mkr${selected ? " sel" : p.stale ? " stale" : ""}`}
      style={style}
      onClick={onClick}
      aria-label={`${driver}, ${p.truckId ?? "no truck"}${p.stale ? ", signal lost" : ""}`}
    >
      <span className="mb">
        {p.stale && <Clock />}
        {p.truckId ?? shortName(driver)} <span className="sub2">{detail}</span>
      </span>
      <span className="mt" />
      <span className="mp">
        <Truck />
      </span>
    </button>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="stat">
      <span className="t-sub">{label}</span>
      <b>{children}</b>
    </div>
  );
}

function SelectedPanel({
  position: p, now, driver, initials, phone, job, customer,
}: {
  position: LivePosition;
  now: number;
  driver: string;
  initials: string;
  phone: string;
  job: Awaited<ReturnType<typeof jobsRepo.list>>[number] | undefined;
  customer: string;
}) {
  const router = useRouter();
  const first = driver.split(" ")[0];
  return (
    <div style={{ width: 380, flexShrink: 0, display: "flex", flexDirection: "column", gap: 18, overflowY: "auto" }}>
      <div className="card" style={{ flexShrink: 0 }}>
        <div className="card-h">
          <h3>{driver}</h3>
          <span className={`spill ${p.stale ? "sp-pending" : "sp-progress live"}`} style={{ marginLeft: "auto" }}>
            {p.stale ? "Signal lost" : "Live"}
          </span>
        </div>
        <div style={{ padding: "16px 20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
            <span className="mini-av" style={{ width: 44, height: 44, fontSize: 15, margin: 0 }}>{initials}</span>
            <div className="t-sub">
              {phone && <a href={`tel:${phone}`} style={{ color: "var(--navy)" }}>{phone}</a>}
              <div>Last position {ago(p.at, now)}</div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
            {p.truckId && <span className="unitchip"><Truck />{p.truckId}</span>}
            {p.chassisId && <span className="unitchip"><Container />{p.chassisId}</span>}
          </div>
          <div className="grid-2b" style={{ gap: 10 }}>
            <Stat label="Speed">{p.stale ? "—" : `${p.speedMph} mph`}</Stat>
            <Stat label="Distance to drop">{p.distanceMi === null ? "—" : `${p.distanceMi} mi`}</Stat>
            <Stat label="ETA">{clock(p.etaAt)}</Stat>
            <Stat label="Sharing since">{clock(p.since)}</Stat>
          </div>
        </div>
      </div>
      {job && (
        <div className="card" style={{ flexShrink: 0 }}>
          <div className="card-h">
            <h3>Job · {jobLabel(job.id)}</h3>
            <span style={{ marginLeft: "auto" }}><JobTypeChip type={job.type} /></span>
          </div>
          <div style={{ padding: "16px 20px" }}>
            <div style={{ font: "700 15px var(--f)", color: "var(--text)" }}>{job.title}</div>
            <div className="t-sub" style={{ marginTop: 3 }}>
              {[customer, containerLabel(job.containerNo)].filter(Boolean).join(" · ")}
            </div>
          </div>
        </div>
      )}
      <div className="card" style={{ flexShrink: 0 }}>
        <div className="card-h">
          <h3>Customer portal</h3>
          <span className="spill sp-progress live" style={{ marginLeft: "auto" }}>Visible</span>
        </div>
        <div style={{ padding: "16px 20px" }}>
          <div className="perm"><Check />{customer} sees this truck in their portal</div>
          <div className="perm"><Check />Labelled by container no. · viewed {p.portalViewsToday} times today</div>
          <div className="perm no"><X />Never {first}’s name, phone or the job price</div>
          <div style={{ marginTop: 12 }}>
            <Toast tone="info">
              <span>Live location leaves their portal the moment {first} submits the delivery documents.</span>
            </Toast>
          </div>
          {job && (
            <CustomerViewButton customerId={job.customerId} path={`/jobs/${encodeURIComponent(p.jobId)}`} size="sm" style={{ width: "100%", marginTop: 12 }}>
              Customer view
            </CustomerViewButton>
          )}
          <Button
            variant="secondary"
            size="sm"
            style={{ width: "100%", marginTop: 8 }}
            onClick={() => router.push(`/jobs/${encodeURIComponent(p.jobId)}/replay`)}
          >
            <Play />
            Replay run
          </Button>
        </div>
      </div>
      <div className="t-sub" style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0 }}>
        <ShieldCheck style={{ width: 14 }} />
        Nothing is tracked before pre-trip or after delivery.
      </div>
    </div>
  );
}
