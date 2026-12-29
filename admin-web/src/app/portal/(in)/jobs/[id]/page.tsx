"use client";
import { use, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Briefcase, Check, ChevronLeft, ChevronRight, Download, FileText, ImageOff, MailCheck, Receipt, ShieldCheck, Ticket } from "lucide-react";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { InfoRow } from "@/components/InfoRow";
import { JobTypeChip } from "@/components/JobTypeChip";
import { LoadError } from "@/components/LoadError";
import { Modal } from "@/components/Modal";
import { Age, DispatchCard, jobName, place, PortalMap, PortalPill, useLive } from "@/components/portal/bits";
import { PortalTopbar, usePortal } from "@/components/portal/PortalShell";
import { Skeleton } from "@/components/Skeleton";
import { Toast } from "@/components/Toast";
import type { PortalJobDetail, PortalPhoto } from "@/data/contracts/portal";
import { clock, dayTime, duration, weekday } from "@/data/repos/format";
import { portalRepo } from "@/data/repos/portal";
import { COMPANY } from "@/lib/company";
import { containerLabel } from "@/lib/jobLabel";
import { isStale } from "@/lib/portal";
import { printPage } from "@/lib/print";

const STEP = { pickup: "Pickup", load: "Load", delivery: "Delivery" } as const;
const DONE = { pretrip: "Checked", pickup: "Picked up", load: "Loaded", delivery: "Delivered" } as const;
const NOW = { pretrip: "Safety check", pickup: "At pickup", load: "Loading", delivery: "In transit" } as const;
const HEADLINE = { scheduled: "is scheduled", at_pickup: "is being picked up", loading: "is being loaded", in_transit: "is on the road", delivered: "was delivered" } as const;

export default function PortalJobPage({ params }: PageProps<"/portal/jobs/[id]">) {
  const { id } = use(params);
  const { data: job, error, reload, now } = useLive(() => portalRepo.job(decodeURIComponent(id)), id);

  return (
    <>
      <PortalTopbar title="Jobs" />
      <div className="content" style={{ display: "flex", flexDirection: "column" }}>
        <div className="noprint" style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <Link href="/portal/jobs" className="btn-ghost" style={{ font: "600 13px var(--f)", display: "inline-flex", alignItems: "center", gap: 5 }}><ChevronLeft style={{ width: 16 }} />Jobs</Link>
          <span className="t-sub">/ #{decodeURIComponent(id)}</span>
        </div>
        {job ? <Job job={job} now={now} /> : error ? <LoadError what="this job" error={error} onRetry={reload} /> : job === null ? (
          <EmptyState icon={<Briefcase />} title="Job not found" description="Check the number, or look for it in your job list." />
        ) : <Skeleton height={480} />}
      </div>
    </>
  );
}

function Job({ job, now }: { job: PortalJobDetail; now: number }) {
  const [open, setOpen] = useState<PortalPhoto | null>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const delivered = job.status === "delivered";
  const p = job.position;
  const eta = p?.etaAt && !isStale(p, now) ? p : null;
  const name = jobName(job);

  const progress = (
    <div className="card">
      <div className="card-h"><h3>Progress</h3><span style={{ marginLeft: "auto" }}><JobTypeChip type={job.type} /></span></div>
      <div style={{ padding: "16px 18px" }}><Progress job={job} /></div>
    </div>
  );
  const numbers = (
    <div className="card">
      <div className="card-h"><h3>Job</h3></div>
      <div style={{ padding: "6px 20px 16px" }}>
        <InfoRow label="Reference">#{job.id}</InfoRow>
        {job.consignment && <InfoRow label="Consignment"><Link href={`/portal/consignments/${encodeURIComponent(job.consignment.id)}`}>{job.consignment.id}</Link>&nbsp;· {job.consignment.seq} of {job.consignment.total}</InfoRow>}
        <InfoRow label="Container">{containerLabel(job.containerNo)}{job.containerSize ? ` · ${job.containerSize}` : ""}</InfoRow>
        <InfoRow label="Seal">{job.sealNo ?? "—"}</InfoRow>
        <InfoRow label="Booking">{job.bookingNo ?? "—"}</InfoRow>
        <InfoRow label="Pickup">{place(job.pickupLocation)}</InfoRow>
        <InfoRow label="Delivery">{place(job.deliveryLocation)}</InfoRow>
        <InfoRow label="Carrier">{COMPANY.name}</InfoRow>
      </div>
    </div>
  );

  return (
    <>
      <div className="page-head" style={{ marginBottom: 16 }}>
        <div>
          <h1>{name} {HEADLINE[job.status]}</h1>
          <div className="sub">
            #{job.id} · {place(job.pickupLocation)} → {job.deliveryLocation}
            {delivered && ` · ${dayTime(job.deliveredAt)}`}
            {job.status === "scheduled" && ` · ${weekday(job.scheduledFor)}`}
          </div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 14 }}>
          <PortalPill job={job} />
          {delivered ? <span className="noprint"><Button variant="secondary" onClick={() => printPage(`${name} ${job.id}`)}><Download />Download all (PDF)</Button></span> : job.status !== "scheduled" && <Age position={p} now={now} long />}
        </div>
      </div>

      {delivered ? (
        <div className="invgrid" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 360px", gap: 18, alignItems: "start" }}>
          <div className="card" style={{ paddingBottom: 16 }}>
            <div className="card-h"><h3>Photos &amp; tickets</h3><span className="t-sub" style={{ marginLeft: "auto" }}>{taken(job)} of {job.photos.length} · taken at each step</span></div>
            <PhotoSteps job={job} onOpen={setOpen} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {progress}
            {numbers}
            <Paperwork job={job} />
            <div className="toast toast-info noprint"><ShieldCheck /><span>Live location ended at delivery. The truck’s route isn’t shown after a job is delivered.</span></div>
          </div>
        </div>
      ) : (
        <div className="portal-split">
          <PortalMap title={`Live position of ${name}`} jobs={[job]} now={now} path={job.path} fitKey={job.id} single />
          <div className="portal-panel">
            {job.status === "scheduled" ? (
              <div className="card">
                <div className="card-h"><h3>Due by</h3></div>
                <div style={{ padding: "18px 20px" }}>
                  <div className="money-lg">{weekday(job.scheduledFor)}</div>
                  <div style={{ marginTop: 14 }}><Toast tone="info"><span>The truck appears on the map once the driver has passed the safety check and set off.</span></Toast></div>
                </div>
              </div>
            ) : (
              <div className="card">
                <div className="card-h"><h3>Estimated arrival</h3></div>
                <div style={{ padding: "18px 20px" }}>
                  <div style={{ font: "800 38px var(--fd)", color: "var(--text)", letterSpacing: "-1.2px" }}>{eta ? clock(eta.etaAt) : "—"}</div>
                  <div className="t-sub" style={{ marginTop: 4 }}>
                    {eta ? `${eta.distanceMi != null ? `${eta.distanceMi} mi away · ` : ""}about ${duration(Date.parse(eta.etaAt!) - now)}` : "The arrival time comes back when the truck’s location updates."}
                  </div>
                  {eta && <div style={{ marginTop: 14 }}><Toast tone="info"><span>Estimated from the last location. It isn’t a guaranteed delivery window.</span></Toast></div>}
                </div>
              </div>
            )}
            {progress}
            {taken(job) > 0 && (
              <div className="card">
                <div className="card-h"><h3>Photos so far</h3><span className="t-sub" style={{ marginLeft: "auto" }}>{taken(job)} of {job.photos.length}</span></div>
                <div style={{ padding: "14px 20px 10px" }}>
                  {job.photos.filter((x) => x.url).map((x) => (
                    <button type="button" className="thumb" key={`${x.step}${x.label}`} title={x.label} onClick={() => setOpen(x)} style={{ border: 0, padding: 0, cursor: "zoom-in" }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={x.url!} alt={x.label} />
                    </button>
                  ))}
                  <div className="t-sub">Delivery photos and tickets arrive when the driver delivers.</div>
                </div>
              </div>
            )}
            {numbers}
            <DispatchCard />
            <div className="toast toast-info"><ShieldCheck /><span>Live location stops the moment the driver submits delivery. The job stays in your portal with every photo and ticket.</span></div>
          </div>
        </div>
      )}
      {open?.url && (
        <Modal title={open.label} onClose={() => setOpen(null)} style={{ width: "min(900px, 94vw)" }} footer={<a className="btn btn-secondary" href={open.url} download={`${name} ${open.label}`} target="_blank" rel="noreferrer"><Download />Download</a>}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={open.url} alt={open.label} style={{ display: "block", width: "100%", maxHeight: "66vh", objectFit: "contain" }} />
        </Modal>
      )}
    </>
  );
}

const taken = (job: PortalJobDetail) => job.photos.filter((x) => x.url).length;

function Progress({ job }: { job: PortalJobDetail }) {
  const on = job.status === "scheduled" || job.status === "delivered" ? -1 : job.stages.findIndex((s) => !s.at);
  return (
    <div className="stepper" style={{ boxShadow: "none", padding: "14px 6px 12px" }}>
      {job.stages.map((s, i) => {
        const done = job.status === "delivered" || (i < on);
        return (
          <div className={`step${done ? " done" : i === on ? " on" : ""}`} key={s.step}>
            <span className="dot">{done && <Check />}</span>
            <span className="sl">{i === on ? NOW[s.step] : DONE[s.step]}</span>
            <span className="st">{s.at ? clock(s.at) : i === on ? "now" : "—"}</span>
          </div>
        );
      })}
    </div>
  );
}

function PhotoSteps({ job, onOpen }: { job: PortalJobDetail; onOpen: (p: PortalPhoto) => void }) {
  return (Object.keys(STEP) as PortalPhoto["step"][]).map((step) => {
    const photos = job.photos.filter((x) => x.step === step);
    if (!photos.length) return null;
    const at = job.stages.find((s) => s.step === step)?.at;
    return (
      <div key={step} style={{ padding: "16px 20px 4px" }}>
        <div className="section-lbl" style={{ margin: "0 0 10px" }}>{STEP[step]}{at ? ` · ${clock(at)}` : ""} · {photos.length} photos</div>
        <div className="ptiles">
          {photos.map((x) => (
            <button type="button" className="ptile" key={x.label} disabled={!x.url} onClick={() => onOpen(x)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {x.url ? <img src={x.url} alt={x.label} /> : <span className="none" style={{ display: "grid", placeItems: "center", color: "var(--text-2)" }}><ImageOff /></span>}
              <div className="tt">{x.label}</div>
            </button>
          ))}
        </div>
      </div>
    );
  });
}

function Paperwork({ job }: { job: PortalJobDetail }) {
  const { invoices } = usePortal();
  const papers = job.photos.filter((x) => x.url && /ticket|lading/i.test(x.label));
  return (
    <div className="card noprint">
      <div className="card-h"><h3>Paperwork</h3></div>
      <div style={{ padding: "4px 20px 8px" }}>
        {!invoices ? null : job.invoiceId ? (
          <Link className="docrow" href={`/portal/invoices/${encodeURIComponent(job.invoiceId)}`}><Doc icon={<Receipt />} title="Invoice" sub={job.invoiceId} /><ChevronRight className="dl" /></Link>
        ) : (
          <div className="docrow"><Doc icon={<Receipt />} title="Invoice" sub="Not issued yet · it appears in Invoices once A 3 Transport sends it" /></div>
        )}
        {papers.map((x) => (
          <a className="docrow" key={x.label} href={x.url!} download={`${jobName(job)} ${x.label}`} target="_blank" rel="noreferrer">
            <Doc icon={/lading/i.test(x.label) ? <FileText /> : <Ticket />} title={x.label} sub={`Photo · ${STEP[x.step]} step`} /><Download className="dl" />
          </a>
        ))}
        {job.completionEmail && <div className="docrow"><Doc icon={<MailCheck />} title="Completion email" sub={`Sent to ${job.completionEmail.to} · ${dayTime(job.completionEmail.at)}`} /></div>}
      </div>
    </div>
  );
}

function Doc({ icon, title, sub }: { icon: ReactNode; title: string; sub: string }) {
  return (
    <>
      <span className="ic">{icon}</span>
      <div style={{ minWidth: 0 }}><div className="dn">{title}</div><div className="dm" style={{ overflowWrap: "anywhere" }}>{sub}</div></div>
    </>
  );
}
