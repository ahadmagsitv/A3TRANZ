"use client";
import { use } from "react";
import Link from "next/link";
import { Boxes, ChevronLeft, ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { JobTypeChip } from "@/components/JobTypeChip";
import { LoadError } from "@/components/LoadError";
import { DeliveryBar, jobHref, jobName, place, PortalMap, PortalPill, useLive } from "@/components/portal/bits";
import { PortalTopbar } from "@/components/portal/PortalShell";
import { Skeleton } from "@/components/Skeleton";
import type { PortalConsignment, PortalJob } from "@/data/contracts/portal";
import { ago, clock, dayTime, weekday } from "@/data/repos/format";
import { portalRepo } from "@/data/repos/portal";
import { consignmentState, countJobs, isStale } from "@/lib/portal";

export default function PortalConsignmentPage({ params }: PageProps<"/portal/consignments/[id]">) {
  const { id } = use(params);
  const { data: c, error, reload, now } = useLive(() => portalRepo.consignment(decodeURIComponent(id)), id);
  return (
    <>
      <PortalTopbar title="Consignments" />
      <div className="content" style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <Link href="/portal/consignments" className="btn-ghost" style={{ font: "600 13px var(--f)", display: "inline-flex", alignItems: "center", gap: 5 }}><ChevronLeft style={{ width: 16 }} />Consignments</Link>
          <span className="t-sub">/ {decodeURIComponent(id)}</span>
        </div>
        {c ? <Detail c={c} now={now} /> : error ? <LoadError what="this consignment" error={error} onRetry={reload} /> : c === null ? (
          <EmptyState icon={<Boxes />} title="Consignment not found" description="Check the number, or look for it in your list." />
        ) : <Skeleton height={480} />}
      </div>
    </>
  );
}

const meta = (j: PortalJob, now: number) => {
  if (j.status === "delivered") return dayTime(j.deliveredAt);
  if (j.status === "scheduled") return `Due ${weekday(j.scheduledFor)}`;
  const p = j.position;
  if (!p) return "Waiting for a location";
  return isStale(p, now) ? `Last location ${ago(p.at, now)}` : [j.status === "in_transit" && p.etaAt && `ETA ${clock(p.etaAt)}`, ago(p.at, now)].filter(Boolean).join(" · ");
};

function Detail({ c, now }: { c: PortalConsignment; now: number }) {
  const state = consignmentState(c.jobs);
  const n = countJobs(c.jobs);
  return (
    <>
      <div className="page-head" style={{ marginBottom: 16 }}>
        <div>
          <h1>{c.title} · {c.jobs.length} container{c.jobs.length === 1 ? "" : "s"}</h1>
          <div className="sub">{place(c.pickupLocation)} → {c.deliveryLocation} · all due by {weekday(c.dueAt)}{c.bookingNo && ` · booking ${c.bookingNo}`}</div>
        </div>
        <div style={{ marginLeft: "auto" }}><span className={`spill ${state.tone}`}>{state.label}</span></div>
      </div>
      <div className="portal-split">
        <PortalMap title={`Consignment ${c.id} on the map`} jobs={c.jobs} now={now} fitKey={c.id} />
        <div className="portal-panel">
          <div className="card">
            <div className="card-h"><h3>Progress</h3><span style={{ marginLeft: "auto" }}><JobTypeChip type={c.type} /></span></div>
            <div style={{ padding: "16px 20px" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 12 }}><span className="money-lg">{n.delivered} / {c.jobs.length}</span><span className="t-sub">containers delivered</span></div>
              <DeliveryBar jobs={c.jobs} />
            </div>
          </div>
          <div className="card">
            <div className="card-h"><h3>Containers</h3><span className="t-sub" style={{ marginLeft: "auto" }}>{c.jobs.length} jobs</span></div>
            {c.jobs.map((j) => (
              <Link className="prow" key={j.id} href={jobHref(j.id)}>
                <span className="t-sub" style={{ width: 20 }}>{j.consignment?.seq}</span>
                <div style={{ flex: 1, minWidth: 0 }}><div className="pn">{jobName(j)}</div><div className="pm">{meta(j, now)}</div></div>
                <PortalPill job={j} />
              </Link>
            ))}
          </div>
          <div className="toast toast-info"><ShieldCheck /><span>Each truck leaves the map when its delivery is submitted. Delivered containers keep their photos and tickets. Open one to see them.</span></div>
        </div>
      </div>
    </>
  );
}
