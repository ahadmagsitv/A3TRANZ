"use client";
import { useState, type FormEvent } from "react";
import { CONTAINER_SIZE_LABEL, type ContainerSize } from "@a3/domain";
import { AlertTriangle, Check, Download, Lock, Plus, Upload } from "lucide-react";
import { Button } from "@/components/Button";
import { CustomerModal } from "@/components/CustomerModal";
import { LegSplit } from "@/components/LegSplit";
import { Modal } from "@/components/Modal";
import { PlaceInput } from "@/components/PlaceInput";
import { Toast } from "@/components/Toast";
import { authStore } from "@/data/repos/auth";
import { consignmentsRepo } from "@/data/repos/consignments";
import { customersRepo } from "@/data/repos/customers";
import { localInput, message, usd } from "@/data/repos/format";
import { useStore } from "@/data/repos/useStore";
import type { Consignment } from "@/data/contracts/consignments";
import type { Customer } from "@/data/contracts/customers";
import type { JobType, Priority } from "@/data/contracts/jobs";
import { dollars, legDiff, legInputs, legKinds, switchLegs } from "@/lib/legs";
import { can } from "@/lib/rbac";
import { useLoad } from "@/lib/useLoad";

const FORM_ID = "consignment-form";
const MAX_JOBS = 99;

export function ConsignmentModal({
  consignment,
  onClose,
  onSaved,
}: {
  consignment?: Consignment;
  onClose: () => void;
  onSaved: (c: Consignment) => void;
}) {
  const editing = consignment !== undefined;
  const user = useStore(authStore);
  const showRate = Boolean(user && can(user.role, "viewInvoices"));
  const { data: loaded } = useLoad(() => customersRepo.list());
  const [added, setAdded] = useState<Customer[]>([]);
  const customers = [...(loaded ?? []), ...added];

  const [type, setType] = useState<JobType>(consignment?.type ?? "import");
  const [customerId, setCustomerId] = useState(consignment?.customerId ?? "");
  const [title, setTitle] = useState(consignment?.title ?? "");
  const [description, setDescription] = useState(consignment?.description ?? "");
  const [bookingNo, setBookingNo] = useState(consignment?.bookingNo ?? "");
  const [customerRef, setCustomerRef] = useState(consignment?.customerRef ?? "");
  const [pickupLocation, setPickup] = useState("");
  const [deliveryLocation, setDelivery] = useState("");
  const [mapQuery, setMapQuery] = useState<string | null>(null);
  const [startAt, setStartAt] = useState(consignment?.startAt.slice(0, 10) ?? "");
  const [dueAt, setDueAt] = useState(consignment ? localInput(consignment.dueAt) : "");
  const [priority, setPriority] = useState<Priority>(consignment?.priority ?? "med");
  const [jobCount, setJobCount] = useState("");
  const [size, setSize] = useState<ContainerSize>("40HC");
  const [customerRate, setCustomerRate] = useState("");
  const [rate, setRate] = useState("");
  const [legs, setLegs] = useState(() => legInputs());
  const [notifyCustomer, setNotify] = useState(true);
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const kinds = legKinds(type);
  const count = Number(jobCount);
  const badCount = !Number.isInteger(count) || count < 1 || count > MAX_JOBS;
  const legsOff = !editing && legDiff(kinds, rate, legs) !== 0;
  const badDates = Boolean(startAt && dueAt && dueAt.slice(0, 10) < startAt);
  const problems = Number(badDates) + (editing ? 0 : Number(badCount) + Number(legsOff));
  const jobs = `${badCount ? 0 : count} job${count === 1 ? "" : "s"}`;
  const email = customers.find((c) => c.id === customerId)?.email;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (problems) return;
    setSaving(true);
    setError(null);
    const details = { title: title.trim(), description, bookingNo: bookingNo.trim(), customerRef: customerRef.trim(), startAt, dueAt: new Date(dueAt).toISOString(), priority };
    try {
      onSaved(
        editing
          ? await consignmentsRepo.update(consignment.id, details)
          : await consignmentsRepo.create({
              ...details, type, customerId, pickupLocation, deliveryLocation, mapQuery, rate: dollars(rate),
              legs: {
                pickup: dollars(legs.pickup.amount), delivery: dollars(legs.delivery.amount),
                ...(type === "export" && { loading: dollars(legs.loading.amount) }),
              },
              customerRate: customerRate.trim() ? dollars(customerRate) : null,
              notifyCustomer,
              jobCount: count,
              size,
            }),
      );
    } catch (err) {
      setError(message(err));
      setSaving(false);
    }
  }

  if (addingCustomer) {
    return (
      <CustomerModal
        onClose={() => setAddingCustomer(false)}
        onCreated={(c) => {
          setAdded((prev) => [...prev, c]);
          setCustomerId(c.id);
        }}
      />
    );
  }

  return (
    <Modal
      title={editing ? `Edit ${consignment.id}` : "Create consignment"}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form={FORM_ID} variant="amber" disabled={saving || problems > 0} style={problems ? { opacity: 0.45 } : undefined}>
            {problems ? <Lock /> : editing ? <Check /> : <Plus />}
            {saving
              ? "Saving…"
              : problems
                ? `Fix ${problems} problem${problems === 1 ? "" : "s"} to ${editing ? "save" : "create"}`
                : editing
                  ? "Save changes"
                  : `Create consignment · ${jobs}`}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit}>
        {error && <div style={{ marginBottom: 18 }} role="alert"><Toast tone="err">{error}</Toast></div>}
        {!editing && (
          <>
            <div className="field">
              <label>Job type</label>
              <div style={{ display: "flex", gap: 8 }}>
                {(["import", "export"] as const).map((t) => (
                  <button type="button" key={t} className={`chipf${type === t ? " on" : ""}`} aria-pressed={type === t} onClick={() => { if (t !== type) setLegs(switchLegs(legs, t)); setType(t); }}>
                    {t === "import" ? <Download /> : <Upload />}
                    {t === "import" ? "Import" : "Export"}
                  </button>
                ))}
              </div>
              <div className="v2note" style={{ marginTop: 8 }}>Export pays 3 legs: Pickup, Loading, Delivery. Import pays 2: Pickup, Delivery.</div>
            </div>
            <div className="field">
              <label htmlFor="cn-customer">Customer</label>
              <select id="cn-customer" className="select" value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
                <option value="" disabled>Select a customer…</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {user && can(user.role, "manageCustomersFleet") && (
                <button type="button" className="linkbtn" style={{ fontSize: 12, color: "var(--amber-ink)", marginTop: 7 }} onClick={() => setAddingCustomer(true)}>
                  + Add a new customer
                </button>
              )}
            </div>
          </>
        )}
        <div className="field">
          <label htmlFor="cn-title">Consignment title</label>
          <input id="cn-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="e.g. Terminal B import — Clay St DC" required />
        </div>
        <div className="field">
          <label htmlFor="cn-desc">Description</label>
          <textarea id="cn-desc" className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Vessel cut-off, gate hours, contact on site…" />
        </div>
        <div className="two">
          <div className="field">
            <label htmlFor="cn-booking">Booking no.</label>
            <input id="cn-booking" className="input money" value={bookingNo} onChange={(e) => setBookingNo(e.target.value)} placeholder="BKG-77310" />
          </div>
          <div className="field">
            <label htmlFor="cn-ref">Customer reference</label>
            <input id="cn-ref" className="input" value={customerRef} onChange={(e) => setCustomerRef(e.target.value)} placeholder="PO or shipment ref (optional)" />
          </div>
        </div>
        {!editing && (
          <div className="two">
            <div className="field">
              <label>Pickup — port or yard</label>
              <PlaceInput value={pickupLocation} onChange={setPickup} required />
            </div>
            <div className="field">
              <label>Delivery location</label>
              <PlaceInput value={deliveryLocation} onChange={setDelivery} onPick={setMapQuery} required />
            </div>
          </div>
        )}
        <div className="two">
          <div className="field">
            <label htmlFor="cn-start">Start date</label>
            <input id="cn-start" className="input" type="date" value={startAt} onChange={(e) => setStartAt(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="cn-due">All jobs due by</label>
            <input id="cn-due" className={`input${badDates ? " bad" : ""}`} type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} required />
            {badDates && <div className="errmsg"><AlertTriangle />Due before the start date</div>}
          </div>
        </div>
        <div className="field">
          <label htmlFor="cn-pri">Priority</label>
          <select id="cn-pri" className="select" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
            <option value="low">Low</option>
            <option value="med">Medium</option>
            <option value="high">High</option>
          </select>
        </div>

        {editing ? (
          <Toast tone="info"><span>Changes apply to this consignment and its jobs that haven’t started. Edit a single job to change only that one.</span></Toast>
        ) : (
          <>
            <div className="section-lbl" style={{ margin: "22px 0 10px" }}>Jobs</div>
            <div className="two">
              <div className="field">
                <label htmlFor="cn-count">Number of jobs</label>
                <input id="cn-count" className={`input money${jobCount && badCount ? " bad" : ""}`} type="number" min="1" max={MAX_JOBS} step="1" value={jobCount} onChange={(e) => setJobCount(e.target.value)} placeholder="1 to 99" required />
                {jobCount && badCount && <div className="errmsg"><AlertTriangle />Enter a whole number from 1 to {MAX_JOBS}</div>}
              </div>
              <div className="field">
                <label htmlFor="cn-size">Container size</label>
                <select id="cn-size" className="select" value={size} onChange={(e) => setSize(e.target.value as ContainerSize)}>
                  {Object.entries(CONTAINER_SIZE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
            </div>
            <div className="t-sub">One job per container. They are all created with the consignment, unassigned. You add each container no., drivers, truck and chassis on the consignment.</div>

            {showRate && (
              <>
                <div className="section-lbl" style={{ margin: "22px 0 10px" }}>Customer rate — optional</div>
                <div className="field" style={{ marginBottom: 8 }}>
                  <label htmlFor="cn-crate">Invoice amount, each job ($)</label>
                  <input id="cn-crate" className="input money" type="number" min="0" step="0.01" value={customerRate} onChange={(e) => setCustomerRate(e.target.value)} placeholder="Not set" />
                </div>
                <div className="t-sub">Invoiced once per job. Leave it empty and set each amount on its invoice instead.</div>
              </>
            )}

            <div className="section-lbl" style={{ margin: "22px 0 10px" }}>Driver pay per job</div>
            <LegSplit label="Rate per job ($)" kinds={kinds} price={rate} onPrice={setRate} legs={legs} onLegs={setLegs} />
            <div style={{ margin: "8px 0 12px" }}>
              <Toast tone="info"><span>Copied onto every job. You pick the driver for each leg when you assign the job, and can change any single job’s pay there.</span></Toast>
            </div>
            <div className="legtotal" style={{ margin: "0 0 18px", borderTop: "none", paddingTop: 0 }}>
              {jobs} × {usd(dollars(rate))} driver pay
              <span className="lt money">{usd((badCount ? 0 : count) * dollars(rate))}</span>
            </div>
            <div className="section-lbl" style={{ margin: "0 0 10px" }}>Notify</div>
            <label style={{ display: "flex", alignItems: "center", gap: 11, padding: "13px 15px", background: "var(--surface-2)", border: "1px solid var(--hairline)", borderRadius: "var(--r)", cursor: "pointer" }}>
              <input type="checkbox" checked={notifyCustomer} onChange={(e) => setNotify(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--navy)" }} />
              <span>
                <span style={{ display: "block", font: "600 14px var(--f)", color: "var(--text)" }}>Email customer as each job is submitted</span>
                <span className="v2note" style={{ display: "block" }}>
                  One email per job to {email || "the customer’s email"}, when its driver submits — before office approval
                </span>
              </span>
            </label>
          </>
        )}
      </form>
    </Modal>
  );
}
