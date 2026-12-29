"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, Info } from "lucide-react";
import { Age, DeliveryBar, jobHref, jobName, place, PortalMap, PortalPill, useLive } from "@/components/portal/bits";
import { PortalTopbar } from "@/components/portal/PortalShell";
import { LoadError } from "@/components/LoadError";
import { Skeleton } from "@/components/Skeleton";
import type { PortalJob } from "@/data/contracts/portal";
import { clock, shortDay, weekday, ymd } from "@/data/repos/format";
import { portalRepo } from "@/data/repos/portal";
import { bucketOf, consignmentState, isStale, type PortalBucket } from "@/lib/portal";

const TABS: { key: PortalBucket; label: string }[] = [
  { key: "moving", label: "In progress" },
  { key: "scheduled", label: "Scheduled" },
  { key: "delivered", label: "Delivered" },
];
const SHOWN = 8;
const load = () => Promise.all([portalRepo.jobs(), portalRepo.consignments()]);

export default function PortalDashboard() {
  const { data, error, reload, now } = useLive(load);
  const [tab, setTab] = useState<PortalBucket>("moving");

  if (!data) {
    return (
      <>
        <PortalTopbar title="Dashboard" />
        <div className="content">{error ? <LoadError what="your jobs" error={error} onRetry={reload} /> : <Skeleton height={520} />}</div>
      </>
    );
  }

  const [jobs, consignments] = data;
  const today = ymd(new Date(now));
  const group = (b: PortalBucket) => jobs.filter((j) => bucketOf(j) === b);
  const latest = (rows: PortalJob[]) => [...rows].sort((a, b) => (b.deliveredAt ?? "").localeCompare(a.deliveredAt ?? ""));
  const soonest = (rows: PortalJob[]) => [...rows].sort((a, b) => (a.scheduledFor ?? "").localeCompare(b.scheduledFor ?? ""));
  const lists = { moving: group("moving"), scheduled: soonest(group("scheduled")), delivered: latest(group("delivered")) };
  const deliveredToday = lists.delivered.filter((j) => j.deliveredAt && ymd(new Date(j.deliveredAt)) === today);
  const rows = lists[tab].slice(0, SHOWN);
  const open = consignments.filter((c) => consignmentState(c.jobs).label === "In progress").slice(0, 3);

  return (
    <>
      <PortalTopbar title="Dashboard" />
      <div className="content" style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ marginBottom: 16 }}>
          <h1 className="portal-t">Your jobs with A 3 Transport</h1>
          <div className="t-sub" style={{ marginTop: 3 }}>
            {weekday(today)} · {lists.moving.length} in progress · {lists.scheduled.length} scheduled · {deliveredToday.length} delivered today
          </div>
        </div>
        <div className="portal-split">
          <PortalMap title="Your trucks on the road" jobs={lists.moving} now={now} fitKey="dashboard" />
          <div className="portal-panel">
            <div className="card">
              <div className="card-h" style={{ padding: "12px 14px" }}>
                <div className="ptabs">
                  {TABS.map((t) => (
                    <button type="button" key={t.key} className={t.key === tab ? "on" : ""} aria-pressed={t.key === tab} onClick={() => setTab(t.key)}>
                      {t.label}<b>{lists[t.key].length}</b>
                    </button>
                  ))}
                </div>
              </div>
              {rows.length === 0 ? <div className="t-sub" style={{ padding: "18px 20px" }}>Nothing {tab === "moving" ? "in progress" : tab} right now.</div> : rows.map((j) => <Row key={j.id} job={j} now={now} />)}
              {lists[tab].length > SHOWN && <div style={{ padding: "12px 18px" }}><Link className="link" href="/portal/jobs">See all {lists[tab].length}</Link></div>}
            </div>
            {open.map((c) => (
              <div className="card" key={c.id}>
                <div className="card-h"><h3>Consignment {c.id}</h3><Link className="link" href={`/portal/consignments/${encodeURIComponent(c.id)}`}>Open</Link></div>
                <div style={{ padding: "14px 20px 16px" }}>
                  <div style={{ font: "600 13px var(--f)", color: "var(--text)", marginBottom: 10 }}>{c.title} · {c.jobs.length} containers · due {weekday(c.dueAt)}</div>
                  <DeliveryBar jobs={c.jobs} />
                </div>
              </div>
            ))}
            {deliveredToday.length > 0 && tab !== "delivered" && (
              <div className="card">
                <div className="card-h"><h3>Delivered today</h3><span className="t-sub" style={{ marginLeft: "auto" }}>photos &amp; paperwork attached</span></div>
                {deliveredToday.slice(0, 5).map((j) => <Row key={j.id} job={j} now={now} />)}
              </div>
            )}
            <div className="toast toast-info"><Info /><span>A truck’s location shows only while it is running your job, and stops the moment its delivery is submitted. Photos and paperwork stay here.</span></div>
          </div>
        </div>
      </div>
    </>
  );
}

function Row({ job: j, now }: { job: PortalJob; now: number }) {
  const p = j.position;
  const eta = p?.etaAt && j.status === "in_transit" && !isStale(p, now);
  const where = p?.distanceMi != null ? `${p.distanceMi} mi out` : j.status === "delivered" ? place(j.deliveryLocation) : j.consignment ? null : j.type === "import" ? "Import" : "Export";
  return (
    <Link className="prow" href={jobHref(j.id)}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="pn">{jobName(j)}</div>
        <div className="pm">{[`#${j.id}`, j.consignment?.id, where].filter(Boolean).join(" · ")}</div>
      </div>
      <div className="pe">
        {eta ? <span className="spill sp-progress live">ETA {clock(p.etaAt)}</span> : <PortalPill job={j} />}
        {j.status === "delivered" ? (
          <span className="ago"><Check />{j.deliveredAt && ymd(new Date(j.deliveredAt)) === ymd(new Date(now)) ? clock(j.deliveredAt) : shortDay(j.deliveredAt)}</span>
        ) : j.status === "scheduled" ? (
          <span className="ago">{weekday(j.scheduledFor)}</span>
        ) : (
          <Age position={p} now={now} long />
        )}
      </div>
    </Link>
  );
}
