"use client";
import { useState } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/Button";
import { Toast } from "@/components/Toast";
import { Toggle } from "@/components/Toggle";
import { consignmentsRepo } from "@/data/repos/consignments";
import { driversRepo } from "@/data/repos/drivers";
import { fleetRepo } from "@/data/repos/fleet";
import { message, usd } from "@/data/repos/format";
import { legTotal } from "@/lib/consignment";
import type { Consignment, LegAmounts, LegDrivers } from "@/data/contracts/consignments";
import { jobLabel } from "@/lib/jobLabel";
import { useLoad } from "@/lib/useLoad";

const LEGS = [["pickup", "Pickup"], ["loading", "Loading"], ["delivery", "Delivery"]] as const;
const everyLeg = (id: string): LegDrivers => ({ pickup: id, loading: id, delivery: id });

interface Pick {
  legDrivers: LegDrivers;
  split: boolean;
  /** As typed. Null while the container keeps the pay it has. */
  amounts: Record<keyof LegAmounts, string> | null;
  truckId: string;
  chassisId: string;
}
const EMPTY: Pick = { legDrivers: everyLeg(""), split: false, amounts: null, truckId: "", chassisId: "" };
const asText = (l: LegAmounts) => ({ pickup: l.pickup.toFixed(2), loading: l.loading.toFixed(2), delivery: l.delivery.toFixed(2) });
const asNumbers = (a: Record<keyof LegAmounts, string>): LegAmounts => ({ pickup: Number(a.pickup), loading: Number(a.loading), delivery: Number(a.delivery) });
const badAmount = (v: string) => !/^\d+(\.\d{1,2})?$/.test(v.trim());
const complete = (p: Pick) => Boolean(!(p.amounts && Object.values(p.amounts).some(badAmount)) && Object.values(p.legDrivers).every(Boolean) && p.truckId && p.chassisId);

export function AssignDrawer({
  consignment,
  only,
  onClose,
  onSaved,
}: {
  consignment: Consignment;
  /** Start with just this job ticked. */
  only?: string;
  onClose: () => void;
  onSaved: (c: Consignment) => void;
}) {
  const open = consignment.containers.filter((c) => !c.driverId);
  const { data } = useLoad(() => Promise.all([driversRepo.list(), fleetRepo.list()]));
  const drivers = (data?.[0] ?? []).filter((d) => d.status === "active");
  const units = (data?.[1] ?? []).filter((u) => u.status !== "out_of_service");
  const trucks = units.filter((u) => u.type === "truck");
  const chassis = units.filter((u) => u.type === "chassis");

  const [ticked, setTicked] = useState<Set<string>>(() => new Set(only ? [only] : []));
  const [same, setSame] = useState(false);
  const [shared, setShared] = useState<Pick>(EMPTY);
  const [picks, setPicks] = useState<Record<string, Pick>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickFor = (jobId: string) => (same ? shared : (picks[jobId] ?? EMPTY));
  const missing = [...ticked].filter((id) => !complete(pickFor(id))).length;
  const ready = ticked.size > 0 && missing === 0;
  const chosen = [...ticked].flatMap((id) => [...new Set(Object.values(pickFor(id).legDrivers))]).filter(Boolean);
  const busy = drivers.filter(
    (d) => chosen.includes(d.id) &&
      (chosen.filter((x) => x === d.id).length > 1 || consignment.containers.some((c) => c.driverIds.includes(d.id) && c.status !== "done")),
  );

  const tick = (jobId: string, on: boolean) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(jobId);
      else next.delete(jobId);
      return next;
    });

  async function save() {
    setSaving(true);
    setError(null);
    try {
      onSaved(await consignmentsRepo.assign(consignment.id, [...ticked].map((jobId) => {
        const { legDrivers, amounts, truckId, chassisId } = pickFor(jobId);
        return { jobId, legDrivers, truckId, chassisId, ...(amounts && { legAmounts: asNumbers(amounts) }) };
      })));
    } catch (e) {
      setError(message(e));
      setSaving(false);
    }
  }

  const selects = (value: Pick, label: string, pay: LegAmounts, onChange: (p: Pick) => void) => {
    const amounts = value.amounts ?? asText(pay);
    const total = legTotal(asNumbers(amounts));
    const typed = !Object.values(amounts).some(badAmount);
    const select = (key: string, current: string, options: { id: string; label: string }[], set: (id: string) => void) => (
      <select id={`${label}-${key}`} className="select" style={{ padding: "9px 14px" }} value={current} onChange={(e) => set(e.target.value)}>
        <option value="">Choose…</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    );
    const people = drivers.map((d) => ({ id: d.id, label: d.name }));
    const unit = (key: "truckId" | "chassisId", text: string, list: typeof units) => (
      <div className="field" style={{ marginBottom: 0 }}>
        <label htmlFor={`${label}-${key}`}>{text}</label>
        {select(key, value[key], list.map((u) => ({ id: u.id, label: u.id })), (id) => onChange({ ...value, [key]: id }))}
      </div>
    );
    return (
      <>
        <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, font: "600 13px var(--f)", color: "var(--text)", cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={value.split}
            onChange={(e) => onChange({ ...value, split: e.target.checked, amounts: e.target.checked ? asText(pay) : null, legDrivers: e.target.checked ? value.legDrivers : everyLeg(value.legDrivers.pickup) })}
            style={{ width: 16, height: 16, accentColor: "var(--navy)" }}
          />
          Different driver or price for each leg
        </label>
        {value.split ? (
          <div style={{ marginBottom: 10 }}>
            {LEGS.map(([leg, text]) => (
              <div key={leg} style={{ display: "grid", gridTemplateColumns: "68px 104px 1fr", gap: 8, alignItems: "center", marginBottom: 8 }}>
                <label htmlFor={`${label}-${leg}`} style={{ font: "600 13px var(--f)", color: "var(--text)" }}>{text}</label>
                <div style={{ position: "relative" }}>
                  <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", font: "700 14px var(--f)", color: "var(--text)" }}>$</span>
                  <input
                    className={`input money${badAmount(amounts[leg]) ? " bad" : ""}`}
                    inputMode="decimal"
                    aria-label={`${text} pay`}
                    value={amounts[leg]}
                    onChange={(e) => onChange({ ...value, amounts: { ...amounts, [leg]: e.target.value } })}
                    style={{ padding: "9px 10px 9px 24px", fontWeight: 700 }}
                  />
                </div>
                {select(leg, value.legDrivers[leg], people, (id) => onChange({ ...value, legDrivers: { ...value.legDrivers, [leg]: id } }))}
              </div>
            ))}
            <div className="legtotal">Job price<span className="lt money">{typed ? usd(total) : "—"}</span></div>
            {typed && total !== consignment.rate && (
              <div className="v2note" style={{ color: "var(--amber-ink)" }}>The consignment rate is {usd(consignment.rate)} per container. This price applies here only.</div>
            )}
          </div>
        ) : (
          <div className="field" style={{ marginBottom: 10 }}>
            <label htmlFor={`${label}-driver`}>Driver — runs all three legs</label>
            {select("driver", value.legDrivers.pickup, people, (id) => onChange({ ...value, legDrivers: everyLeg(id) }))}
            {label !== "shared" && <div className="v2note" style={{ marginTop: 6 }}>Pay {usd(total)}: {LEGS.map(([leg, text]) => `${text} ${usd(pay[leg])}`).join(" · ")}</div>}
          </div>
        )}
        <div className="two">
          {unit("truckId", "Truck", trucks)}
          {unit("chassisId", "Chassis", chassis)}
        </div>
      </>
    );
  };

  return (
    <div className="drawer" role="dialog" aria-label="Assign containers">
      <div className="modal-h">
        <h3>Assign containers</h3>
        <span className="t-sub" style={{ marginRight: 14 }}>{consignment.id} · {open.length} unassigned</span>
        <button type="button" className="x" aria-label="Close" onClick={onClose} style={{ border: 0, background: "none" }}><X /></button>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 11, padding: "12px 14px", background: "var(--surface-2)", border: "1px solid var(--hairline)", borderRadius: "var(--r)" }}>
          <Toggle on={same} onChange={setSame} />
          <div>
            <div style={{ font: "600 14px var(--f)", color: "var(--text)" }}>Same drivers &amp; units for every ticked container</div>
            <div className="v2note">{same ? "On — they run back-to-back on one truck" : "Off — each container is assigned on its own"}</div>
          </div>
        </div>
        {same && <div className="card" style={{ boxShadow: "none", padding: "14px 16px" }}>{selects(shared, "shared", consignment.legs, setShared)}</div>}
        {!only && <Toast tone="info"><span>Tick the containers you want to hand out now. The rest stay unassigned.</span></Toast>}
        {open.map((c) => (
          <div className="card" key={c.jobId} style={{ boxShadow: "none", padding: "14px 16px", flexShrink: 0 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
              <input type="checkbox" checked={ticked.has(c.jobId)} onChange={(e) => tick(c.jobId, e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--navy)" }} />
              <span className="t-strong money" style={{ fontSize: 14 }}>{c.seq} · {c.containerNo}</span>
              <span className="t-sub" style={{ marginLeft: "auto" }}>{jobLabel(c.jobId)}</span>
            </label>
            {ticked.has(c.jobId) && !same && (
              <div style={{ marginTop: 12 }}>
                {selects(picks[c.jobId] ?? EMPTY, c.jobId, c.legs, (p) => setPicks((prev) => ({ ...prev, [c.jobId]: p })))}
              </div>
            )}
          </div>
        ))}
        {busy.length > 0 && (
          <Toast tone="warn"><span>{busy.map((d) => d.name).join(", ")} will have more than one open container here. They queue one after another.</span></Toast>
        )}
        <Toast tone="info"><span>Out-of-service units aren’t listed. Each job still needs its own pre-trip pass before it can start.</span></Toast>
        {error && <div role="alert"><Toast tone="err">{error}</Toast></div>}
      </div>
      <div className="modal-f">
        {missing > 0 && <span className="t-sub" style={{ marginRight: "auto", alignSelf: "center" }}>{missing} still need{missing === 1 ? "s" : ""} a driver, unit or price</span>}
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={!ready || saving} style={ready ? undefined : { opacity: 0.45 }} onClick={save}>
          <Check />
          {saving ? "Assigning…" : `Assign ${ticked.size || ""} job${ticked.size === 1 ? "" : "s"}`}
        </Button>
      </div>
    </div>
  );
}
