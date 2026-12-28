"use client";
import { useState } from "react";
import { Search, X } from "lucide-react";
import type { GroupPerson } from "@/data/contracts/groups";
import { ROLE_LABEL } from "@/lib/rbac";

/** Tick drivers and office staff. `value` holds the ticked ids. */
export function PeoplePicker({ people, value, onChange }: { people: GroupPerson[]; value: string[]; onChange: (ids: string[]) => void }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = people.filter((p) => p.name.toLowerCase().includes(q));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

  return (
    <>
      <div style={{ marginBottom: 8 }}>
        {people.filter((p) => value.includes(p.id)).map((p) => (
          <span className="assignchip" key={p.id}>
            <span className="a">{p.initials}</span>
            {p.name}
            <button type="button" className="x" aria-label={`Remove ${p.name}`} onClick={() => toggle(p.id)} style={{ border: 0, background: "none", padding: 0, cursor: "pointer" }}><X /></button>
          </span>
        ))}
      </div>
      <div className="search" style={{ flex: "none", marginBottom: 6 }}>
        <Search />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Add drivers or office staff…" aria-label="Search people" style={{ border: "none", outline: "none", background: "transparent", flex: 1, font: "inherit", color: "inherit" }} />
      </div>
      {([["Drivers", true], ["Office", false]] as const).map(([label, driver]) => {
        const rows = shown.filter((p) => (p.role === "driver") === driver);
        return rows.length > 0 && (
          <div key={label}>
            <div className="section-lbl" style={{ margin: "14px 0 2px", fontSize: 11 }}>{label}</div>
            {rows.map((p) => (
              <label className="gmem" key={p.id} style={{ cursor: "pointer" }}>
                <input type="checkbox" checked={value.includes(p.id)} onChange={() => toggle(p.id)} style={{ width: 18, height: 18, accentColor: "var(--navy)" }} />
                <span className="mini-av" style={{ margin: 0 }}>{p.initials}</span>
                <span className="nm">{p.name}<small>{ROLE_LABEL[p.role]}</small></span>
              </label>
            ))}
          </div>
        );
      })}
      {shown.length === 0 && <div className="t-sub" style={{ padding: "12px 0" }}>{q ? `Nobody matches “${query}”.` : "Nobody left to add."}</div>}
    </>
  );
}
