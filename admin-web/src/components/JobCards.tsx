"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Play, Receipt } from "lucide-react";
import { Button } from "@/components/Button";
import { InvoicePill } from "@/components/InvoicePill";
import { Toast } from "@/components/Toast";
import { RouteLine, TrackMap } from "@/components/TrackMap";
import type { Customer } from "@/data/contracts/customers";
import type { Job } from "@/data/contracts/jobs";
import { clock, dayTime, duration, usd } from "@/data/repos/format";
import { invoicesRepo } from "@/data/repos/invoices";
import { trackingRepo } from "@/data/repos/tracking";
import { invoiceTotal, termsLabel } from "@/lib/invoice";
import { trailStats } from "@/lib/trail";
import { useLoad } from "@/lib/useLoad";

const started = (job: Job) => job.status !== "pending" && job.status !== "blocked";

export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="legrow">
      <span className="ll" style={{ width: "auto" }}>{label}</span>
      <span className="lc" style={{ color: "var(--text)", textAlign: "right" }}>{children}</span>
    </div>
  );
}

export function TripReplayCard({ job }: { job: Job }) {
  const router = useRouter();
  const { data: trail, error } = useLoad(() => trackingRepo.trail(job.id), `${job.id}|${job.status}`);
  const has = trail && !trail.reason && trail.points.length > 1;
  const stats = has ? trailStats(trail) : null;
  const longest = Math.max(0, ...(trail?.stops ?? []).map((s) => Date.parse(s.to) - Date.parse(s.from)));

  return (
    <div className="card">
      <div className="card-h"><h3>Trip replay</h3><span className="t-sub" style={{ marginLeft: "auto" }}>Route the truck actually took</span></div>
      <div style={{ padding: "16px 20px" }}>
        {has && stats ? (
          <>
            <TrackMap title={`Route taken on job ${job.id}`} style={{ height: 150, marginBottom: 14 }} zoomable={false} pad={22} fitKey={job.id} points={trail.points}
              overlay={(place) => (
                <>
                  <RouteLine points={trail.points} place={place} tone={trail.complete ? "line done" : "line"} />
                  <span className="tpt start" style={place(trail.points[0]!)} />
                  {trail.stops.map((s) => <span key={s.from} className="tpt stop" style={place(s)} />)}
                  <span className="tpt" style={place(trail.points.at(-1)!)} />
                </>
              )}
            />
            <InfoRow label="Distance">{stats.distance.toFixed(1)} mi</InfoRow>
            <InfoRow label="Driving / stopped">{duration(stats.drivingMs)} / {duration(stats.stoppedMs)}</InfoRow>
            <InfoRow label="Stops over 5 min">{trail.stops.length ? `${trail.stops.length} · longest ${duration(longest)}` : "None"}</InfoRow>
            <Button style={{ width: "100%", marginTop: 14 }} onClick={() => router.push(`/jobs/${encodeURIComponent(job.id)}/replay`)}><Play />Open trip replay</Button>
          </>
        ) : (
          <div className="t-sub">
            {error ?? (!trail ? "Loading the route…" : trail.reason === "not_started" ? "The route appears here once the driver passes pre-trip." : "No route was recorded for this job.")}
            {trail?.reason && trail.reason !== "not_started" && <> <Link className="linkbtn" href={`/jobs/${encodeURIComponent(job.id)}/replay`}>Why?</Link></>}
          </div>
        )}
      </div>
    </div>
  );
}

export function JobPortalCard({ job, customer }: { job: Job; customer: Customer | null }) {
  const p = job.portal;
  const live = job.status === "in_progress" && Boolean(p?.liveFrom && !p.liveTo);
  return (
    <div className="card">
      <div className="card-h">
        <h3>Customer portal</h3>
        <span className={`spill ${live ? "sp-progress live" : p?.liveTo ? "sp-done" : "sp-pending"}`} style={{ marginLeft: "auto" }}>
          {live ? "Live" : p?.liveTo ? "Delivered" : "Not started"}
        </span>
      </div>
      <div style={{ padding: "16px 20px" }}>
        <div style={{ marginBottom: 10 }}>
          <Toast tone={p?.liveTo ? "ok" : "info"}>
            <span>
              {live
                ? "The customer can see this truck’s live location until the driver submits the delivery."
                : p?.liveTo
                  ? `Live location ended at ${clock(p.liveTo)}, when the delivery was submitted. The job, its photos and tickets stay in the portal.`
                  : "Live location appears in the portal once the driver passes pre-trip."}
            </span>
          </Toast>
        </div>
        <InfoRow label="Visible to">{customer?.name ?? "—"}</InfoRow>
        <InfoRow label="Portal login">{customer?.portalStatus === "active" || customer?.portalStatus === "invited" ? customer.email : "No active login"}</InfoRow>
        {started(job) && p && (
          <>
            <InfoRow label="Viewed">{p.views ? `${p.views} time${p.views === 1 ? "" : "s"} · last ${dayTime(p.lastViewedAt)}` : "Not yet"}</InfoRow>
            {p.liveFrom && p.liveTo && <InfoRow label="Live for">{duration(Date.parse(p.liveTo) - Date.parse(p.liveFrom))}</InfoRow>}
          </>
        )}
        <CustomerViewButton style={{ width: "100%", marginTop: 14 }}>See what the customer sees</CustomerViewButton>
      </div>
    </div>
  );
}

/** ponytail: disabled until the customer portal (W25) exists; then link to its read-only view of the record. */
export function CustomerViewButton({ children, style, size }: { children: ReactNode; style?: React.CSSProperties; size?: "sm" }) {
  return (
    <Button variant="secondary" size={size} disabled title="Available once the customer portal is built" style={{ ...style, opacity: 0.45 }}>
      <Eye />
      {children}
    </Button>
  );
}

export function JobInvoiceCard({ job, customer }: { job: Job; customer: Customer | null }) {
  const router = useRouter();
  const { data: invoices, error } = useLoad(invoicesRepo.list, `${job.id}|${job.status}`);
  const mine = (invoices ?? []).filter((i) => i.jobId === job.id);
  const invoice = mine.find((i) => i.status !== "void") ?? mine[0];
  const total = invoice ? invoiceTotal(invoice) : null;

  return (
    <div className="card">
      <div className="card-h">
        <h3>Invoice</h3>
        <span style={{ marginLeft: "auto" }}>{invoice ? <InvoicePill invoice={invoice} /> : <span className="t-sub">Created on approval</span>}</span>
      </div>
      <div style={{ padding: "16px 20px" }}>
        {error ? (
          <div className="t-sub" role="alert">{error}</div>
        ) : invoice ? (
          <>
            <InfoRow label="Invoice">{invoice.id}</InfoRow>
            <InfoRow label="Amount">{total === null ? <span style={{ color: "var(--amber-ink)" }}>Needs amount</span> : usd(total)}</InfoRow>
          </>
        ) : (
          <div style={{ marginBottom: 10 }}>
            <div className="toast toast-info">
              <Receipt />
              <span>
                {job.customerRate === null
                  ? "Approving this job creates its invoice as a Draft with no amount, because no customer rate is set."
                  : `Approving this job creates its invoice as a Draft at the customer rate, ${usd(job.customerRate)}.`}
              </span>
            </div>
          </div>
        )}
        <InfoRow label="Customer rate">{job.customerRate === null ? <span style={{ color: "var(--amber-ink)" }}>Not set</span> : usd(job.customerRate)}</InfoRow>
        <InfoRow label="Bill to">{customer?.name ?? "—"}</InfoRow>
        <InfoRow label="Terms">{customer ? termsLabel(customer.paymentTermsDays) : "—"}</InfoRow>
        <Button variant="secondary" style={{ width: "100%", marginTop: 14 }} onClick={() => router.push(invoice ? `/invoices/${invoice.id}` : "/invoices")}>
          <Receipt />
          {invoice ? "Open invoice" : "All invoices"}
        </Button>
      </div>
    </div>
  );
}
