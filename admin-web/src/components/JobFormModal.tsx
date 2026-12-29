"use client";
import { PlaceInput } from "@/components/PlaceInput";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, Check, Download, Lock, Paperclip, Plus, Upload, X } from "lucide-react";
import { checkContainerNo } from "@a3/domain";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/Button";
import { LegSplit } from "@/components/LegSplit";
import { CustomerModal } from "@/components/CustomerModal";
import { customersRepo } from "@/data/repos/customers";
import { fleetRepo } from "@/data/repos/fleet";
import { driversRepo } from "@/data/repos/drivers";
import { jobsRepo } from "@/data/repos/jobs";
import { authStore } from "@/data/repos/auth";
import { useStore } from "@/data/repos/useStore";
import { dollars, LEG_LABEL, legDiff, legInputs, legKinds, switchLegs, type LegInputs } from "@/lib/legs";
import { can } from "@/lib/rbac";
import type { Customer } from "@/data/contracts/customers";
import type { FleetUnit } from "@/data/contracts/fleet";
import type { Driver } from "@/data/contracts/drivers";
import type { Job, JobDraft, JobType, Priority } from "@/data/contracts/jobs";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/heic", "application/pdf"];
const mb = (bytes: number) => `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;

const KIND = { Pickup: "pickup", Loading: "loading", Delivery: "delivery" } as const;

export function JobFormModal({
  mode,
  job,
  onClose,
  onSaved,
}: {
  mode: "create" | "edit";
  job?: Job;
  onClose: () => void;
  onSaved: (job: Job) => void;
}) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [fleet, setFleet] = useState<FleetUnit[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [showAddCustomer, setShowAddCustomer] = useState(false);

  useEffect(() => {
    customersRepo.list().then(setCustomers);
    fleetRepo.list().then(setFleet);
    driversRepo.list().then(setDrivers);
  }, []);

  const [type, setType] = useState<JobType>(job?.type ?? "import");
  const [customerId, setCustomerId] = useState(job?.customerId ?? "");
  const [title, setTitle] = useState(job?.title ?? "");
  const [description, setDescription] = useState("");
  const [containerNo, setContainerNo] = useState(job?.containerNo && job.containerNo !== "—" ? job.containerNo : "");
  const [pickupLocation, setPickupLocation] = useState(job?.pickupLocation ?? "");
  const [deliveryLocation, setDeliveryLocation] = useState(job?.deliveryLocation ?? "");
  const [mapQuery, setMapQuery] = useState<string | null>(job?.mapQuery ?? null);
  const [startDate, setStartDate] = useState(job?.startDate.slice(0, 10) ?? "");
  const [dueDate, setDueDate] = useState(job?.dueDate.slice(0, 10) ?? "");
  const [priority, setPriority] = useState<Priority>(job?.priority ?? "med");
  const [price, setPrice] = useState(job ? job.price.toFixed(2) : "");
  const [legs, setLegs] = useState<LegInputs>(() => {
    const start = legInputs();
    for (const l of job?.legs ?? []) start[KIND[l.label]] = { amount: l.amount.toFixed(2), driverId: l.driverId };
    return start;
  });
  const [truckId, setTruckId] = useState(job?.truckId ?? "");
  const [chassisId, setChassisId] = useState(job?.chassisId ?? "");
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [emailOnStart, setEmailOnStart] = useState(job?.emailOnStart ?? true);
  const [customerRate, setCustomerRate] = useState(job?.customerRate?.toFixed(2) ?? "");
  const user = useStore(authStore);
  // A consignment's containers exist before anyone is assigned to them.
  const mayStayUnassigned = Boolean(job?.consignment && !job.driverId);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<File[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (submitError) errorRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [submitError]);

  // Out-of-service units are not offered; one already on the job still shows.
  const offered = (type: FleetUnit["type"], current?: string) => fleet.filter((u) => u.type === type && (u.status !== "out_of_service" || u.id === current));
  const trucks = offered("truck", job?.truckId);
  const chassisUnits = offered("chassis", job?.chassisId);
  const activeDrivers = useMemo(() => drivers.filter((d) => d.status === "active"), [drivers]);

  const effectiveCustomerId = customerId || (mode === "create" ? (customers[0]?.id ?? "") : "");
  const effectiveTruckId = truckId || (mode === "create" ? (trucks[0]?.id ?? "") : "");
  const effectiveChassisId = chassisId || (mode === "create" ? (chassisUnits[0]?.id ?? "") : "");

  // Imports made before they went to two legs keep the loading pay they were booked with.
  const oldImport = job?.type === "import" && job.legs.some((l) => l.label === "Loading");
  const kinds = legKinds(type === "import" && oldImport ? "export" : type);
  const mismatch = legDiff(kinds, price, legs) !== 0;
  const numberChanged = containerNo.trim() !== (job && job.containerNo !== "—" ? job.containerNo : "");
  const number = numberChanged ? checkContainerNo(containerNo) : { containerNo, error: null, warning: null };
  const blocked = mismatch || Boolean(number.error);

  function pickType(next: JobType) {
    if (next === type) return;
    if (!oldImport) setLegs(switchLegs(legs, next));
    setType(next);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (blocked) return;
    setSaving(true);
    setSubmitError(null);
    const draft: JobDraft = {
      title,
      type,
      customerId: effectiveCustomerId,
      description,
      containerNo: number.containerNo,
      pickupLocation,
      deliveryLocation,
      mapQuery,
      startDate,
      // Keep the time of day when the date was not touched.
      dueDate: job && dueDate === job.dueDate.slice(0, 10) ? job.dueDate : dueDate ? `${dueDate}T00:00:00` : "",
      priority,
      price: dollars(price),
      legs: kinds.map((k) => ({ label: LEG_LABEL[k], amount: dollars(legs[k].amount), driverId: legs[k].driverId })),
      truckId: effectiveTruckId,
      chassisId: effectiveChassisId,
      notifyCustomer,
      customerRate: customerRate.trim() ? dollars(customerRate) : null,
      emailOnStart,
    };
    try {
      const saved =
        mode === "edit" && job ? await jobsRepo.update(job.id, draft) : await jobsRepo.create(draft);
      const withFiles = pending.length ? await jobsRepo.attach(saved.id, pending) : saved;
      onSaved(withFiles);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  if (showAddCustomer) {
    return (
      <CustomerModal
        onClose={() => setShowAddCustomer(false)}
        onCreated={(created) => {
          setCustomers((prev) => [...prev, created]);
          setCustomerId(created.id);
          setShowAddCustomer(false);
        }}
      />
    );
  }

  const FORM_ID = "job-form";

  return (
    <Modal
      title={mode === "edit" ? "Edit job card" : "Create job card"}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} variant="amber" disabled={saving} style={blocked ? { opacity: 0.45 } : undefined}>
            {blocked ? <Lock /> : <Plus />}
            {saving ? "Saving…" : mode === "edit" ? "Save changes" : "Create & assign"}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={handleSubmit}>
        <div className="field">
          <label>Job type</label>
          <div style={{ display: "flex", gap: 8 }}>
            <span className={`chipf${type === "import" ? " on" : ""}`} role="button" onClick={() => pickType("import")}>
              <Download />
              Import
            </span>
            <span className={`chipf${type === "export" ? " on" : ""}`} role="button" onClick={() => pickType("export")}>
              <Upload />
              Export
            </span>
          </div>
          <div className="v2note" style={{ marginTop: 8 }}>Import runs 3 steps (Pre-trip, Pickup, Delivery) with 6 photos, and pays 2 legs. Export adds Loading: 4 steps, 9 photos, 3 legs.</div>
        </div>

        <div className="field">
          <label>Customer</label>
          <select className="select" value={effectiveCustomerId} onChange={(e) => setCustomerId(e.target.value)} required>
            <option value="" disabled>
              Select a customer…
            </option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <div
            style={{ font: "600 12px var(--f)", color: "var(--amber-ink)", marginTop: 7, cursor: "pointer" }}
            role="button"
            onClick={() => setShowAddCustomer(true)}
          >
            + Add a new customer
          </div>
        </div>

        <div className="field">
          <label>Job title</label>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Container pickup — Terminal B" required />
        </div>

        <div className="field">
          <label>Description</label>
          <textarea
            className="textarea"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Instructions, manifest details, contact on site…"
          />
        </div>

        <div className="two">
          <div className="field">
            <label htmlFor="job-container">Container no. <span className="t-sub" style={{ fontWeight: 500 }}>optional until pickup</span></label>
            <input id="job-container" className={`input money${number.error ? " bad" : ""}`} value={containerNo} onChange={(e) => setContainerNo(e.target.value)} placeholder="Not known yet" autoComplete="off" />
            {(number.error || number.warning) && <div className="errmsg" style={number.error ? undefined : { color: "var(--amber-ink)" }}><AlertTriangle />{number.error ?? number.warning}</div>}
          </div>
        </div>

        <div className="two">
          <div className="field">
            <label>Pickup location</label>
            <PlaceInput value={pickupLocation} onChange={setPickupLocation} required />
          </div>
          <div className="field">
            <label>Delivery location</label>
            <PlaceInput value={deliveryLocation} onChange={setDeliveryLocation} onPick={setMapQuery} required />
          </div>
        </div>

        <div className="two">
          <div className="field">
            <label>Start date</label>
            <input className="input" type="date" onClick={(e) => e.currentTarget.showPicker?.()} value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </div>
          <div className="field">
            <label>Due date</label>
            <input className="input" type="date" onClick={(e) => e.currentTarget.showPicker?.()} value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
          </div>
        </div>

        <div className="field">
          <label>Priority</label>
          <select className="select" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
            <option value="low">Low</option>
            <option value="med">Medium</option>
            <option value="high">High</option>
          </select>
        </div>

        {user && can(user.role, "viewInvoices") && (
          <>
            <div className="section-lbl" style={{ margin: "22px 0 10px" }}>Customer rate — optional</div>
            <div className="field">
              <label htmlFor="job-customer-rate">Invoice amount ($)</label>
              <input id="job-customer-rate" className="input money" type="number" step="0.01" min="0" value={customerRate} onChange={(e) => setCustomerRate(e.target.value)} placeholder="Not set" />
              <div className="v2note" style={{ marginTop: 7 }}>What the customer is invoiced for this job. Leave it empty and set the amount on the invoice instead.</div>
            </div>
          </>
        )}

        <div className="section-lbl" style={{ margin: "22px 0 10px" }}>
          Job price — driver pay
        </div>
        <LegSplit
          label="Total job price ($)"
          kinds={kinds}
          price={price}
          onPrice={(v) => { setPrice(v); setSubmitError(null); }}
          legs={legs}
          onLegs={(next) => { setLegs(next); setSubmitError(null); }}
          drivers={activeDrivers}
          mayStayUnassigned={mayStayUnassigned}
        />

        {submitError ? (
          <div ref={errorRef} className="toast toast-err" style={{ margin: "8px 0 18px" }}>
            <AlertTriangle />
            {submitError}
          </div>
        ) : (
          <div className="toast toast-info" style={{ margin: "8px 0 18px" }}>
            <Check style={{ width: 14 }} />
            Legs must sum to the total. Each leg pays its own driver.
          </div>
        )}

        <div className="section-lbl" style={{ margin: "0 0 10px" }}>
          Vehicle &amp; equipment
        </div>
        <div className="two">
          <div className="field">
            <label>Vehicle (truck)</label>
            <select className="select" value={effectiveTruckId} onChange={(e) => setTruckId(e.target.value)} required={!mayStayUnassigned}>
              <option value="" disabled={!mayStayUnassigned}>
                Select a truck…
              </option>
              {trucks.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.id} — {u.label}
                  {u.status === "out_of_service" ? " (out of service)" : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Chassis / equipment</label>
            <select className="select" value={effectiveChassisId} onChange={(e) => setChassisId(e.target.value)} required={!mayStayUnassigned}>
              <option value="" disabled={!mayStayUnassigned}>
                Select a chassis…
              </option>
              {chassisUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.id} — {u.label}
                  {u.status === "out_of_service" ? " (out of service)" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="section-lbl" style={{ margin: "0 0 10px" }}>
          Notify
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 11,
            padding: "13px 15px",
            background: "var(--surface-2)",
            border: "1px solid var(--hairline)",
            borderRadius: "var(--r)",
            marginBottom: 18,
            cursor: "pointer",
          }}
          role="button"
          onClick={() => setNotifyCustomer((v) => !v)}
        >
          <span className={`cbx${notifyCustomer ? " on" : ""}`}>{notifyCustomer && <Check />}</span>
          <div>
            <div style={{ font: "600 14px var(--f)", color: "var(--text)" }}>Email customer when the driver submits</div>
            <div style={{ font: "500 12px var(--f)", color: "var(--text-2)", marginTop: 2 }}>
              Goes to the customer&rsquo;s email the moment the driver marks the job complete — before office approval
            </div>
          </div>
        </div>
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 11,
            padding: "13px 15px",
            background: "var(--surface-2)",
            border: "1px solid var(--hairline)",
            borderRadius: "var(--r)",
            margin: "-8px 0 18px",
            cursor: "pointer",
          }}
        >
          <input type="checkbox" checked={emailOnStart} onChange={(e) => setEmailOnStart(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--navy)", flexShrink: 0 }} />
          <span>
            <span style={{ display: "block", font: "600 14px var(--f)", color: "var(--text)" }}>Email the customer when the job starts</span>
            <span className="v2note" style={{ display: "block" }}>
              Sent the moment the driver passes pre-trip, with a link to this job in their customer portal. They sign in with their company login — no code.
            </span>
          </span>
        </label>

        <div className="field" style={{ marginBottom: 0 }}>
          <label>Attachments</label>
          <label
            className="dropzone"
            style={{ cursor: "pointer", display: "block", margin: 0 }}
          >
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/heic,application/pdf"
              style={{ display: "none" }}
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                const tooBig = picked.filter((f) => f.size > MAX_UPLOAD_BYTES);
                const wrongType = picked.filter(
                  (f) => f.type && !ACCEPTED_TYPES.includes(f.type),
                );
                const rejected = [...new Set([...tooBig, ...wrongType])];
                setSubmitError(
                  rejected.length === 0
                    ? null
                    : tooBig.length > 0
                      ? `${tooBig[0]!.name} is ${mb(tooBig[0]!.size)} — the limit is ${mb(MAX_UPLOAD_BYTES)} per file.`
                      : `${wrongType[0]!.name} is not a PDF, JPEG, PNG or HEIC.`,
                );
                setPending((prev) => [...prev, ...picked.filter((f) => !rejected.includes(f))]);
                e.target.value = "";
              }}
            />
            <Paperclip />
            <div>
              {pending.length === 0
                ? `Drop PDFs, photos or documents — or click to browse (max ${mb(MAX_UPLOAD_BYTES)} each)`
                : `${pending.length} file${pending.length === 1 ? "" : "s"} ready — click to add more`}
            </div>
          </label>

          {pending.length > 0 && (
            <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
              {pending.map((f, i) => (
                <div
                  key={`${f.name}-${f.lastModified}-${i}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "9px 12px",
                    background: "var(--surface-2)",
                    border: "1px solid var(--hairline)",
                    borderRadius: "var(--r)",
                    font: "600 13px var(--f)",
                    color: "var(--text)",
                  }}
                >
                  <Paperclip style={{ width: 16, height: 16, color: "var(--navy)", flex: "none" }} />
                  <span
                    style={{
                      flex: 1,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {f.name}
                  </span>
                  <span className="t-sub" style={{ flex: "none" }}>
                    {f.size >= 1048576
                      ? `${(f.size / 1048576).toFixed(1)} MB`
                      : `${Math.max(1, Math.round(f.size / 1024))} KB`}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${f.name}`}
                    onClick={() => setPending((prev) => prev.filter((_, n) => n !== i))}
                    style={{
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      color: "var(--text-2)",
                      display: "inline-flex",
                      padding: 0,
                      flex: "none",
                    }}
                  >
                    <X style={{ width: 15, height: 15 }} />
                  </button>
                </div>
              ))}
              <div className="t-sub">
                Uploads when the job is saved.
              </div>
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
