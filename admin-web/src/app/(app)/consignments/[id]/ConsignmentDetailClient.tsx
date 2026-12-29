"use client";
import { use, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CONTAINER_SIZE_LABEL, type ContainerSize } from "@a3/domain";
import { Anchor, ArrowRight, Boxes, ChevronLeft, ChevronRight, Hash, MapPin, Navigation, Pencil, Plus, UserPlus } from "lucide-react";
import { Topbar } from "@/components/Topbar";
import { Button } from "@/components/Button";
import { ConsignmentBar } from "@/components/ConsignmentBar";
import { CustomerViewButton } from "@/components/JobCards";
import { ConsignmentJobModal } from "@/components/ConsignmentJobModal";
import { ConsignmentModal } from "@/components/ConsignmentModal";
import { EmptyState } from "@/components/EmptyState";
import { JobTypeChip } from "@/components/JobTypeChip";
import { LoadError } from "@/components/LoadError";
import { Money } from "@/components/Money";
import { PriorityTag } from "@/components/PriorityTag";
import { Skeleton } from "@/components/Skeleton";
import { StatusPill } from "@/components/StatusPill";
import { Toast } from "@/components/Toast";
import { UnitChip } from "@/components/UnitChip";
import { authStore } from "@/data/repos/auth";
import { consignmentsRepo } from "@/data/repos/consignments";
import { customersRepo } from "@/data/repos/customers";
import { driversRepo } from "@/data/repos/drivers";
import { dayTime, shortDay, shortName, usd } from "@/data/repos/format";
import { useStore } from "@/data/repos/useStore";
import type { Consignment } from "@/data/contracts/consignments";
import { BUCKETS, consignmentStatus, consignmentValue, countBuckets } from "@/lib/consignment";
import { containerLabel, jobLabel } from "@/lib/jobLabel";
import { LEG_LABEL, legKinds } from "@/lib/legs";
import { can } from "@/lib/rbac";
import { useLoad } from "@/lib/useLoad";

const sizes = (c: Consignment) =>
  (Object.keys(CONTAINER_SIZE_LABEL) as ContainerSize[])
    .map((s) => [c.containers.filter((x) => x.size === s).length, CONTAINER_SIZE_LABEL[s]] as const)
    .filter(([n]) => n)
    .map(([n, label]) => `${n} × ${label}`)
    .join(" · ");

export default function ConsignmentDetailClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const justCreated = useSearchParams().get("created") === "1";
  const user = useStore(authStore);
  const { data, error, reload, setData } = useLoad(
    () => Promise.all([consignmentsRepo.get(id), customersRepo.list(), driversRepo.list()]),
    id,
  );
  const [panel, setPanel] = useState<{ kind: "edit" } | { kind: "add"; round: number; note?: string } | { kind: "assign"; jobId: string; note?: string } | null>(null);

  if (!data) {
    return (
      <>
        <Topbar title="Consignments" />
        <div className="content">
          {error ? <LoadError what="this consignment" error={error} onRetry={reload} /> : <Skeleton height={320} />}
        </div>
      </>
    );
  }

  const [c, customers, drivers] = data;
  if (!c) {
    return (
      <>
        <Topbar title="Consignments" />
        <div className="content">
          <EmptyState icon={<Boxes />} title="Consignment not found" description={`No consignment with id ${id}.`} />
        </div>
      </>
    );
  }

  const customer = customers.find((x) => x.id === c.customerId);
  const driver = new Map(drivers.map((d) => [d.id, d]));
  const n = countBuckets(c);
  const total = c.containers.length;
  const firstOpen = c.containers.find((x) => !x.driverId);
  const saved = (next: Consignment) => {
    setData([next, customers, drivers]);
    setPanel(null);
  };
  const jobSaved = (next: Consignment, again: boolean) => {
    setData([next, customers, drivers]);
    if (!again || !panel || panel.kind === "edit") return setPanel(null);
    if (panel.kind === "add") return setPanel({ kind: "add", round: panel.round + 1, note: `${jobLabel(next.containers.at(-1)!.jobId)} added and assigned.` });
    // Carry on down the list, then back to the ones skipped above.
    const at = next.containers.findIndex((x) => x.jobId === panel.jobId);
    const left = [...next.containers.slice(at + 1), ...next.containers.slice(0, at)].find((x) => !x.driverId);
    setPanel(left ? { kind: "assign", jobId: left.jobId, note: `${jobLabel(panel.jobId)} assigned.` } : null);
  };
  const assigning = panel?.kind === "assign" ? c.containers.find((x) => x.jobId === panel.jobId) : undefined;
  const review = c.containers.find((x) => x.status === "awaiting_approval");

  return (
    <>
      <Topbar title="Consignments" />
      <div className="content">
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
          <Link href="/consignments" className="btn-ghost" style={{ font: "600 13px var(--f)", display: "inline-flex", alignItems: "center", gap: 5 }}>
            <ChevronLeft style={{ width: 16 }} />
            Consignments
          </Link>
          <span className="t-sub">/ {c.id}</span>
        </div>
        <div className="page-head" style={{ marginBottom: 12, gap: 16 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <h1>{c.title}</h1>
              <StatusPill status={consignmentStatus(c)} />
              <JobTypeChip type={c.type} />
              <PriorityTag priority={c.priority} />
            </div>
            <div className="sub" style={{ marginTop: 4 }}>
              {customer ? [customer.name, customer.contactName, customer.email].filter(Boolean).join(" · ") : c.customerId}
            </div>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 10, flexShrink: 0 }}>
            <CustomerViewButton customerId={c.customerId} path={`/consignments/${encodeURIComponent(c.id)}`}>Customer view</CustomerViewButton>
            <Button variant="secondary" onClick={() => setPanel({ kind: "edit" })}><Pencil />Edit</Button>
            <Button variant="secondary" onClick={() => setPanel({ kind: "add", round: 0 })}><Plus />Add job</Button>
            {firstOpen && (
              <Button onClick={() => setPanel({ kind: "assign", jobId: firstOpen.jobId })}>
                <UserPlus />
                Assign {n.open} job{n.open === 1 ? "" : "s"}
              </Button>
            )}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 18, flexWrap: "wrap" }}>
          {c.bookingNo && <UnitChip icon={<Hash />}>{c.bookingNo}</UnitChip>}
          {c.customerRef && <UnitChip icon={<Hash />}>Ref {c.customerRef}</UnitChip>}
          <UnitChip icon={<Boxes />}>{sizes(c)}</UnitChip>
          <div className="cnroute" style={{ marginLeft: 10 }}>
            <Anchor />{c.pickupLocation}<ArrowRight /><MapPin />{c.deliveryLocation}
          </div>
          <span className="t-sub" style={{ marginLeft: "auto" }}>{shortDay(c.startAt)} → due {dayTime(c.dueAt)}</span>
        </div>

        {justCreated && n.open === total && (
          <div style={{ marginBottom: 16 }} role="status">
            <Toast tone="ok">
              <span>
                {c.id} created with {total} job{total === 1 ? "" : "s"}, {jobLabel(c.containers[0]!.jobId)} to {jobLabel(c.containers.at(-1)!.jobId)}. Assign
                each one: container no., drivers, truck and chassis. A driver only sees a job once it’s assigned to them.
              </span>
            </Toast>
          </div>
        )}
        {c.description && <p className="t-sub" style={{ marginBottom: 16, whiteSpace: "pre-wrap" }}>{c.description}</p>}

        <div className="card" style={{ padding: "18px 20px", marginBottom: 18 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 12 }}>
            <span className="money-lg">{n.done} / {total}</span>
            <span className="t-sub">jobs closed</span>
            <span className="t-sub" style={{ marginLeft: "auto" }}>
              Value <b className="money" style={{ color: "var(--text)", font: "800 18px var(--fd)", marginLeft: 6 }}>{usd(consignmentValue(c))}</b>
            </span>
          </div>
          <ConsignmentBar consignment={c} />
          <div className="cnleg">
            {BUCKETS.map((b) => <span key={b.key}><i className={`sw c-${b.key}`} />{b.label} <b>{n[b.key]}</b></span>)}
          </div>
        </div>

        <div className="card" style={{ marginBottom: 18 }}>
          <div className="card-h">
            <h3>Jobs</h3>
            <span className="t-sub" style={{ marginLeft: 12 }}>One per container · open a row for its pre-trip, photos and price</span>
            {review && <Link className="link" href={`/jobs/${encodeURIComponent(review.jobId)}`}>Review {n.review} awaiting approval →</Link>}
          </div>
          <table className="dtable cntable">
            <thead>
              <tr><th>#</th><th>Job · container</th><th>Driver</th><th>Truck · chassis</th><th>Stage</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {c.containers.map((x) => {
                const href = `/jobs/${encodeURIComponent(x.jobId)}`;
                const crew = x.driverIds.map((id) => ({ id, name: shortName(driver.get(id)?.name ?? id), initials: driver.get(id)?.initials ?? "—" }));
                return (
                  <tr key={x.jobId} style={{ cursor: "pointer" }} onClick={() => (x.driverId ? router.push(href) : setPanel({ kind: "assign", jobId: x.jobId }))}>
                    <td className="t-sub">{x.seq}</td>
                    <td><span className="t-strong">{jobLabel(x.jobId)}</span><div className="t-id" style={x.driverId && !x.containerNo ? { color: "var(--amber-ink)" } : undefined}>{containerLabel(x.containerNo)} · {CONTAINER_SIZE_LABEL[x.size]}</div></td>
                    {x.driverId ? (
                      <>
                        <td>{crew.map((d) => <div key={d.id} style={{ padding: "2px 0" }}><span className="mini-av">{d.initials}</span>{d.name}</div>)}</td>
                        <td className="t-sub">{[x.truckId, x.chassisId].filter(Boolean).join(" · ") || "—"}</td>
                      </>
                    ) : (
                      <td colSpan={2}><span style={{ color: "var(--st-overdue-ink)", fontWeight: 600 }}>Unassigned</span></td>
                    )}
                    <td className="t-sub">{x.stage}</td>
                    <td><StatusPill status={x.status} /></td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {x.driverId ? (
                        <span className="rowact" style={{ alignItems: "center" }}>
                          {x.live && (
                            <Link href={`/live?job=${encodeURIComponent(x.jobId)}`} aria-label={`See ${jobLabel(x.jobId)} on the live map`} title="Live map">
                              <Navigation style={{ color: "var(--st-progress)" }} />
                            </Link>
                          )}
                          <Link href={href} aria-label={`Open job ${x.jobId}`}><ChevronRight /></Link>
                        </span>
                      ) : (
                        <Button variant="secondary" size="sm" onClick={() => setPanel({ kind: "assign", jobId: x.jobId })}>Assign</Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid-2b">
          <div className="card">
            <div className="card-h"><h3>Price</h3><span className="t-sub" style={{ marginLeft: "auto" }}>Rate copied to each job</span></div>
            <div style={{ padding: "14px 20px 18px" }}>
              {legKinds(c.type).map((k) => (
                <div className="legrow" key={k}>
                  <span className="ll">{LEG_LABEL[k]}</span>
                  <span className="la"><Money amount={c.legs[k] ?? 0} /></span>
                  <span className="lc">per job</span>
                </div>
              ))}
              {user && can(user.role, "viewInvoices") && (
                <div className="legrow">
                  <span className="ll" style={{ width: "auto" }}>Customer rate</span>
                  <span className="lc" style={{ color: c.customerRate === null ? "var(--amber-ink)" : "var(--text)" }}>
                    {c.customerRate === null ? "Not set" : `${usd(c.customerRate)} per job`}
                  </span>
                </div>
              )}
              <div className="legtotal">Value of {total} jobs<span className="lt money">{usd(consignmentValue(c))}</span></div>
              <div style={{ marginTop: 14 }}>
                <Toast tone="info"><span>Legs land on payroll when each job is approved, not when the consignment closes.</span></Toast>
              </div>
            </div>
          </div>
          <div className="card">
            <div className="card-h"><h3>Activity</h3></div>
            <div style={{ padding: "18px 20px" }}>
              <div className="timeline">
                {c.activity.map((a) => (
                  <div className={`tl-i c-${a.tone}`} key={a.id}>
                    <div className="tl-t">{a.title}</div>
                    <div className="tl-m">{a.meta} · {dayTime(a.at)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      {panel?.kind === "edit" && <ConsignmentModal consignment={c} onClose={() => setPanel(null)} onSaved={saved} />}
      {panel?.kind === "add" && (
        <ConsignmentJobModal key={`add-${panel.round}`} consignment={c} customerName={customer?.name ?? c.customerId} note={panel.note} onClose={() => setPanel(null)} onSaved={jobSaved} />
      )}
      {panel?.kind === "assign" && assigning && (
        <ConsignmentJobModal key={panel.jobId} consignment={c} customerName={customer?.name ?? c.customerId} job={assigning} note={panel.note} onClose={() => setPanel(null)} onSaved={jobSaved} />
      )}
    </>
  );
}
