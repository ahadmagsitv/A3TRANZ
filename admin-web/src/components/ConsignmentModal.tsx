"use client";
import { useMemo, useState, type FormEvent } from "react";
import { checkContainers, type ContainerEntry } from "@a3/domain";
import { AlertTriangle, Check, Download, Lock, Plus, Upload } from "lucide-react";
import { Button } from "@/components/Button";
import { ContainerInput } from "@/components/ContainerInput";
import { CustomerModal } from "@/components/CustomerModal";
import { Modal } from "@/components/Modal";
import { PlaceInput } from "@/components/PlaceInput";
import { Toast } from "@/components/Toast";
import { authStore } from "@/data/repos/auth";
import { consignmentsRepo } from "@/data/repos/consignments";
import { customersRepo } from "@/data/repos/customers";
import { message, usd, ymd } from "@/data/repos/format";
import { jobsRepo } from "@/data/repos/jobs";
import { useStore } from "@/data/repos/useStore";
import type { Consignment } from "@/data/contracts/consignments";
import type { Customer } from "@/data/contracts/customers";
import type { JobType, Priority } from "@/data/contracts/jobs";
import { can } from "@/lib/rbac";
import { useLoad } from "@/lib/useLoad";

const LEGS = ["pickup", "loading", "delivery"] as const;
const LEG_LABEL = { pickup: "Pickup", loading: "Loading", delivery: "Delivery" };
const FORM_ID = "consignment-form";
const num = (v: string) => Math.round((parseFloat(v) || 0) * 100) / 100;

/** ISO timestamp → the value a datetime-local input wants, in local time. */
const localInput = (iso: string) => {
  const d = new Date(iso);
  return `${ymd(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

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
  const { data: loaded } = useLoad(() => Promise.all([customersRepo.list(), jobsRepo.list()]));
  const [added, setAdded] = useState<Customer[]>([]);
  const customers = [...(loaded?.[0] ?? []), ...added];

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
  const [entries, setEntries] = useState<ContainerEntry[]>([]);
  const [customerRate, setCustomerRate] = useState("");
  const [rate, setRate] = useState("");
  const [legs, setLegs] = useState({ pickup: "", loading: "", delivery: "" });
  const [notifyCustomer, setNotify] = useState(true);
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const taken = useMemo(
    () => new Set((loaded?.[1] ?? []).filter((j) => j.status !== "done" && j.containerNo).map((j) => j.containerNo)),
    [loaded],
  );
  const rows = checkContainers(entries, taken);
  const rateNum = num(rate);
  const legTotal = num(String(LEGS.reduce((sum, k) => sum + num(legs[k]), 0)));
  const diff = num(String(legTotal - rateNum));
  const legsOff = !editing && diff !== 0;
  const badDates = Boolean(startAt && dueAt && dueAt.slice(0, 10) < startAt);
  const badRows = rows.filter((r) => r.error).length;
  const problems = editing ? Number(badDates) : badRows + Number(legsOff) + Number(badDates);
  const email = customers.find((c) => c.id === customerId)?.email;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (problems || (!editing && rows.length === 0)) {
      setError(rows.length === 0 && !editing ? "Add at least one container." : null);
      return;
    }
    setSaving(true);
    setError(null);
    const details = { title: title.trim(), description, bookingNo: bookingNo.trim(), customerRef: customerRef.trim(), startAt, dueAt: new Date(dueAt).toISOString(), priority };
    try {
      onSaved(
        editing
          ? await consignmentsRepo.update(consignment.id, details)
          : await consignmentsRepo.create({
              ...details, type, customerId, pickupLocation, deliveryLocation, mapQuery, rate: rateNum,
              legs: { pickup: num(legs.pickup), loading: num(legs.loading), delivery: num(legs.delivery) },
              customerRate: customerRate.trim() ? num(customerRate) : null,
              notifyCustomer,
              containers: rows.map((r) => ({ containerNo: r.containerNo, size: r.size })),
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
                  : `Create consignment${rows.length ? ` · ${rows.length} job${rows.length === 1 ? "" : "s"}` : ""}`}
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
                  <button type="button" key={t} className={`chipf${type === t ? " on" : ""}`} aria-pressed={type === t} onClick={() => setType(t)}>
                    {t === "import" ? <Download /> : <Upload />}
                    {t === "import" ? "Import" : "Export"}
                  </button>
                ))}
              </div>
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
            <label htmlFor="cn-due">All containers due by</label>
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
          <Toast tone="info"><span>Changes apply to this consignment and its jobs that haven’t started. Edit a single job to change only that container.</span></Toast>
        ) : (
          <>
            <ContainerInput rows={rows} onChange={(next) => { setEntries(next); setError(null); }} />
            <div className="t-sub">Each container becomes one job, assigned to drivers after creation.</div>

            {showRate && (
              <>
                <div className="section-lbl" style={{ margin: "22px 0 10px" }}>Customer rate — optional</div>
                <div className="field" style={{ marginBottom: 8 }}>
                  <label htmlFor="cn-crate">Invoice amount, each container ($)</label>
                  <input id="cn-crate" className="input money" type="number" min="0" step="0.01" value={customerRate} onChange={(e) => setCustomerRate(e.target.value)} placeholder="Not set" />
                </div>
                <div className="t-sub">Invoiced once per container job. Leave it empty and set each amount on its invoice instead.</div>
              </>
            )}

            <div className="section-lbl" style={{ margin: "22px 0 10px" }}>Driver pay per container</div>
            <div className="field">
              <label htmlFor="cn-rate">Rate per container ($)</label>
              <input id="cn-rate" className={`input money${legsOff ? " bad" : ""}`} type="number" min="0" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} required />
              {legsOff && (
                <div className="errmsg">
                  <AlertTriangle />
                  {usd(Math.abs(diff))} {diff > 0 ? "over-allocated" : "under-allocated"} across the three legs
                </div>
              )}
            </div>
            <div className="card" style={{ padding: "6px 16px 14px", boxShadow: "none" }}>
              {LEGS.map((k) => (
                <div className="legrow" key={k}>
                  <label className="ll" htmlFor={`cn-${k}`}>{LEG_LABEL[k]}</label>
                  <input
                    id={`cn-${k}`}
                    className={`input money${legsOff ? " bad" : ""}`}
                    style={{ width: 100, padding: "8px 12px", fontWeight: 700 }}
                    type="number" min="0" step="0.01" required
                    value={legs[k]}
                    onChange={(e) => setLegs((l) => ({ ...l, [k]: e.target.value }))}
                  />
                  <span className="lc">each container’s driver</span>
                </div>
              ))}
              <div className="legtotal">Legs total<span className="lt money">{usd(legTotal)}</span></div>
            </div>
            <div style={{ margin: "8px 0 12px" }}>
              <Toast tone="info"><span>Copied onto every container job. Each leg pays whichever driver runs that container.</span></Toast>
            </div>
            <div className="legtotal" style={{ margin: "0 0 18px", borderTop: "none", paddingTop: 0 }}>
              {rows.length} container{rows.length === 1 ? "" : "s"} × {usd(rateNum)}
              <span className="lt money">{usd(rows.length * rateNum)}</span>
            </div>
            <div className="section-lbl" style={{ margin: "0 0 10px" }}>Notify</div>
            <label style={{ display: "flex", alignItems: "center", gap: 11, padding: "13px 15px", background: "var(--surface-2)", border: "1px solid var(--hairline)", borderRadius: "var(--r)", cursor: "pointer" }}>
              <input type="checkbox" checked={notifyCustomer} onChange={(e) => setNotify(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--navy)" }} />
              <span>
                <span style={{ display: "block", font: "600 14px var(--f)", color: "var(--text)" }}>Email customer as each container is submitted</span>
                <span className="v2note" style={{ display: "block" }}>
                  One email per container to {email || "the customer’s email"}, when its driver submits — before office approval
                </span>
              </span>
            </label>
          </>
        )}
      </form>
    </Modal>
  );
}
