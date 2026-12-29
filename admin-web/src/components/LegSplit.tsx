import { AlertTriangle } from "lucide-react";
import { usd } from "@/data/repos/format";
import { LEG_LABEL, legDiff, legTotal, type LegInput, type LegInputs, type LegKind } from "@/lib/legs";

/** The price and how it is split over the legs. Without `drivers` the legs only carry an amount. */
export function LegSplit({ kinds, price, onPrice, legs, onLegs, label, drivers, mayStayUnassigned = false }: {
  kinds: LegKind[];
  price: string;
  onPrice: (v: string) => void;
  legs: LegInputs;
  onLegs: (next: LegInputs) => void;
  label: string;
  drivers?: { id: string; name: string }[];
  mayStayUnassigned?: boolean;
}) {
  const diff = legDiff(kinds, price, legs);
  const bad = diff !== 0 ? " bad" : "";
  const red = diff !== 0 ? { color: "var(--st-overdue-ink)" } : undefined;

  function set(kind: LegKind, patch: Partial<LegInput>) {
    const next = { ...legs, [kind]: { ...legs[kind], ...patch } };
    // One driver usually runs the whole job, so the first choice fills the legs still empty.
    if (patch.driverId) for (const k of kinds) if (!next[k].driverId) next[k] = { ...next[k], driverId: patch.driverId };
    onLegs(next);
  }

  return (
    <>
      <div className="field">
        <label htmlFor="leg-price">{label}</label>
        <input id="leg-price" className={`input money${bad}`} type="number" min="0" step="0.01" value={price} onChange={(e) => onPrice(e.target.value)} style={{ fontWeight: 700 }} required />
        {bad && (
          <div className="errmsg">
            <AlertTriangle />
            {usd(Math.abs(diff))} {diff > 0 ? "over-allocated" : "under-allocated"} across the {kinds.length === 2 ? "two" : "three"} legs
          </div>
        )}
      </div>
      <div className="card" style={{ padding: "6px 16px 14px", boxShadow: "none", marginBottom: 0 }}>
        {kinds.map((k) => (
          <div className="legrow" key={k}>
            <label className="ll" htmlFor={`leg-${k}`}>{LEG_LABEL[k]}</label>
            <input id={`leg-${k}`} className={`input money${bad}`} type="number" min="0" step="0.01" value={legs[k].amount} onChange={(e) => set(k, { amount: e.target.value })} style={{ width: 100, padding: "8px 12px", fontWeight: 700 }} required />
            <span className="lc">
              {drivers ? (
                <select className="select" aria-label={`${LEG_LABEL[k]} driver`} value={legs[k].driverId} onChange={(e) => set(k, { driverId: e.target.value })} style={{ padding: "8px 12px", fontSize: 13, width: 190 }} required={!mayStayUnassigned}>
                  <option value="" disabled={!mayStayUnassigned}>{mayStayUnassigned ? "Unassigned" : "Choose a driver"}</option>
                  {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              ) : (
                "driver picked per job"
              )}
            </span>
          </div>
        ))}
        <div className="legtotal" style={red}>Legs total<span className="lt money" style={red}>{usd(legTotal(kinds.map((k) => legs[k].amount)))}</span></div>
      </div>
    </>
  );
}
