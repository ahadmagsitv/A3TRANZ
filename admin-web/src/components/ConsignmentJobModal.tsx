"use client";
import { useState, type FormEvent } from "react";
import { checkContainerNo, CONTAINER_SIZE_LABEL, type ContainerSize } from "@a3/domain";
import { AlertTriangle, Anchor, ArrowRight, Check, Hash, Lock, MapPin, Plus, SkipForward } from "lucide-react";
import { Button } from "@/components/Button";
import { JobTypeChip } from "@/components/JobTypeChip";
import { LegSplit } from "@/components/LegSplit";
import { Modal } from "@/components/Modal";
import { Toast } from "@/components/Toast";
import { UnitChip } from "@/components/UnitChip";
import type { Consignment, ConsignmentContainer } from "@/data/contracts/consignments";
import type { FleetUnit } from "@/data/contracts/fleet";
import { authStore } from "@/data/repos/auth";
import { consignmentsRepo } from "@/data/repos/consignments";
import { driversRepo } from "@/data/repos/drivers";
import { fleetRepo } from "@/data/repos/fleet";
import { localInput, message } from "@/data/repos/format";
import { jobsRepo } from "@/data/repos/jobs";
import { useStore } from "@/data/repos/useStore";
import { jobLabel } from "@/lib/jobLabel";
import { dollars, legDiff, legInputs, legKinds } from "@/lib/legs";
import { can } from "@/lib/rbac";
import { useLoad } from "@/lib/useLoad";

const FORM_ID = "consignment-job-form";

/** The job card of a consignment: assigns `job`, or adds one more job when there is none. */
export function ConsignmentJobModal({ consignment: c, customerName, job, note, onClose, onSaved }: {
  consignment: Consignment;
  customerName: string;
  job?: ConsignmentContainer;
  note?: string | null;
  onClose: () => void;
  /** `again`: carry on with the next unassigned job, or with one more new job. */
  onSaved: (c: Consignment, again: boolean) => void;
}) {
  const user = useStore(authStore);
  const showRate = Boolean(user && can(user.role, "viewInvoices"));
  const { data, error: loadError } = useLoad(() => Promise.all([driversRepo.list(), fleetRepo.list(), jobsRepo.list()]));
  const drivers = (data?.[0] ?? []).filter((d) => d.status === "active");
  const units = (data?.[1] ?? []).filter((u) => u.status !== "out_of_service");

  const kinds = legKinds(c.type);
  const rate = job ? job.customerRate : c.customerRate;
  const [containerNo, setContainerNo] = useState(job?.containerNo ?? "");
  const [size, setSize] = useState<ContainerSize>(job?.size ?? c.containers[0]?.size ?? "40HC");
  const [startAt, setStartAt] = useState((job?.startAt ?? c.startAt).slice(0, 10));
  const [dueAt, setDueAt] = useState(localInput(job?.dueAt ?? c.dueAt));
  const [customerRate, setCustomerRate] = useState(rate?.toFixed(2) ?? "");
  const [price, setPrice] = useState((job?.price ?? c.rate).toFixed(2));
  const [legs, setLegs] = useState(() => legInputs(job?.legs ?? c.legs));
  const [truckId, setTruckId] = useState("");
  const [chassisId, setChassisId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const taken = new Map([
    ...(data?.[2] ?? []).filter((j) => j.status !== "done" && j.id !== job?.jobId && j.customerId === c.customerId).map((j) => [j.containerNo, `open job ${jobLabel(j.id)}`] as const),
    ...c.containers.filter((x) => x.jobId !== job?.jobId).map((x) => [x.containerNo, c.id] as const),
  ]);
  const number = checkContainerNo(containerNo, taken);
  const badDates = Boolean(startAt && dueAt && dueAt.slice(0, 10) < startAt);
  const blocked = Boolean(number.error) || badDates || legDiff(kinds, price, legs) !== 0;
  const more = job ? c.containers.some((x) => !x.driverId && x.jobId !== job.jobId) : true;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (blocked || saving) return;
    const again = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "again";
    setSaving(true);
    setError(null);
    const body = {
      containerNo: number.containerNo, size, startAt, dueAt: new Date(dueAt).toISOString(), price: dollars(price), truckId, chassisId,
      legs: kinds.map((kind) => ({ kind, amount: dollars(legs[kind].amount), driverId: legs[kind].driverId })),
      ...(showRate && { customerRate: customerRate.trim() ? dollars(customerRate) : null }),
    };
    try {
      onSaved(job ? await consignmentsRepo.assignJob(c.id, job.jobId, body) : await consignmentsRepo.addJob(c.id, body), again);
    } catch (err) {
      setError(message(err));
      setSaving(false);
    }
  }

  const unit = (id: string, label: string, type: FleetUnit["type"], value: string, set: (v: string) => void) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="select" value={value} onChange={(e) => set(e.target.value)} required>
        <option value="" disabled>Choose…</option>
        {units.filter((u) => u.type === type).map((u) => <option key={u.id} value={u.id}>{u.id} — {u.label}</option>)}
      </select>
    </div>
  );
  const dim = blocked ? { opacity: 0.45 } : undefined;

  return (
    <Modal
      title={job ? `Assign job ${jobLabel(job.jobId)} · ${c.id}` : `Add job · ${c.id}`}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          {more && <Button type="submit" form={FORM_ID} value="again" variant="secondary" disabled={saving || blocked} style={dim}><SkipForward />{job ? "Save & assign next" : "Save & add another"}</Button>}
          <Button type="submit" form={FORM_ID} disabled={saving || blocked} style={dim}>{blocked ? <Lock /> : job ? <Check /> : <Plus />}{saving ? "Saving…" : job ? "Assign job" : "Add job"}</Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit}>
        {note && <div role="status" style={{ marginBottom: 14 }}><Toast tone="ok"><span>{note}</span></Toast></div>}
        {(error || loadError) && <div role="alert" style={{ marginBottom: 14 }}><Toast tone="err"><span>{error ?? `Couldn’t load drivers and units: ${loadError}`}</span></Toast></div>}
        <div className="card" style={{ boxShadow: "none", padding: "12px 16px", marginBottom: 18, background: "var(--surface-2)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, font: "700 11px var(--f)", color: "var(--text-2)", textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 9 }}>
            <Lock style={{ width: 13, height: 13 }} />From the consignment
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <JobTypeChip type={c.type} />
            <span className="t-strong">{customerName}</span>
            {c.bookingNo && <span style={{ marginLeft: "auto" }}><UnitChip icon={<Hash />}>{c.bookingNo}</UnitChip></span>}
          </div>
          <div className="cnroute" style={{ marginTop: 10, flexWrap: "wrap" }}><Anchor />{c.pickupLocation}<ArrowRight /><MapPin />{c.deliveryLocation}</div>
        </div>
        <div className="two">
          <div className="field">
            <label htmlFor="cj-no">Container no. <span className="t-sub" style={{ fontWeight: 500 }}>optional</span></label>
            <input id="cj-no" className={`input money${number.error ? " bad" : ""}`} value={containerNo} onChange={(e) => setContainerNo(e.target.value)} placeholder="Not known yet" autoComplete="off" />
            {(number.error || number.warning) && <div className="errmsg" style={number.error ? undefined : { color: "var(--amber-ink)" }}><AlertTriangle />{number.error ?? number.warning}</div>}
          </div>
          <div className="field">
            <label htmlFor="cj-size">Size</label>
            <select id="cj-size" className="select" value={size} onChange={(e) => setSize(e.target.value as ContainerSize)}>
              {Object.entries(CONTAINER_SIZE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        </div>
        <div className="t-sub" style={{ margin: "-6px 0 16px", lineHeight: 1.5 }}>
          {job && <>Job {jobLabel(job.jobId)} · {job.seq} of {c.containers.length}. </>}
          No container no. yet? Leave it empty. It shows as Container TBD and must be filled in before the driver can confirm pickup.
        </div>
        <div className="two">
          <div className="field">
            <label htmlFor="cj-start">Start date</label>
            <input id="cj-start" className="input" type="date" value={startAt} onChange={(e) => setStartAt(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="cj-due">Due date</label>
            <input id="cj-due" className={`input${badDates ? " bad" : ""}`} type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} required />
            {badDates && <div className="errmsg"><AlertTriangle />Due before the start date</div>}
          </div>
        </div>
        {showRate && (
          <>
            <div className="section-lbl" style={{ margin: "22px 0 10px" }}>Customer rate — optional</div>
            <div className="field">
              <label htmlFor="cj-rate">Invoice amount ($)</label>
              <input id="cj-rate" className="input money" type="number" min="0" step="0.01" value={customerRate} onChange={(e) => setCustomerRate(e.target.value)} placeholder="Not set" />
            </div>
          </>
        )}
        <div className="section-lbl" style={{ margin: "22px 0 10px" }}>Job price — driver pay</div>
        <LegSplit label="Total job price ($)" kinds={kinds} price={price} onPrice={setPrice} legs={legs} onLegs={setLegs} drivers={drivers} />
        <div style={{ margin: "8px 0 18px" }}>
          <Toast tone="info">
            <span>Rate and legs come from the consignment. Change them here for this job only. {c.type === "import" ? "Import pays 2 legs" : "Export pays 3 legs"}, and each leg can go to a different driver.</span>
          </Toast>
        </div>
        <div className="section-lbl" style={{ margin: "0 0 10px" }}>Vehicle &amp; equipment</div>
        <div className="two">
          {unit("cj-truck", "Vehicle (truck)", "truck", truckId, setTruckId)}
          {unit("cj-chassis", "Chassis / equipment", "chassis", chassisId, setChassisId)}
        </div>
        <div className="t-sub" style={{ marginTop: -4 }}>Out-of-service units are not offered. The drivers are notified the moment this is saved.</div>
      </form>
    </Modal>
  );
}
