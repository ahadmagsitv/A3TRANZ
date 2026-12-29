"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { Check, Circle, KeyRound } from "lucide-react";
import { Button } from "@/components/Button";
import { Toast } from "@/components/Toast";
import { message } from "@/data/repos/format";
import { passwordRules } from "@/lib/portal";

/** New password, twice. `askCurrent` for someone who is already signed in. */
export function NewPassword({ askCurrent = false, submitLabel, note, onSubmit }: {
  askCurrent?: boolean;
  submitLabel: string;
  note?: ReactNode;
  onSubmit: (next: string, current: string) => Promise<void>;
}) {
  const [f, setF] = useState({ current: "", next: "", again: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rules = passwordRules(f.next, f.again);
  const ready = rules.every((r) => r.ok) && (!askCurrent || f.current !== "");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(f.next, f.current);
      setF({ current: "", next: "", again: "" });
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  const field = (key: keyof typeof f, label: string, autoComplete: string) => (
    <div className="field">
      <label htmlFor={`pw-${key}`}>{label}</label>
      <input id={`pw-${key}`} className="input" type="password" autoComplete={autoComplete} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} required />
    </div>
  );

  return (
    <form onSubmit={submit}>
      {error && <div role="alert" style={{ marginBottom: 16 }}><Toast tone="err"><span>{error}</span></Toast></div>}
      {askCurrent && field("current", "Current password", "current-password")}
      {field("next", "New password", "new-password")}
      {field("again", "Confirm new password", "new-password")}
      {rules.map((r) => (
        <div className={`perm${r.ok ? "" : " no"}`} key={r.label}>{r.ok ? <Check /> : <Circle />}{r.label}</div>
      ))}
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12, marginTop: 16 }}>
        <Button type="submit" disabled={!ready || busy} style={ready ? undefined : { opacity: 0.45 }}><KeyRound />{busy ? "Saving…" : submitLabel}</Button>
        {note && <span className="t-sub">{note}</span>}
      </div>
    </form>
  );
}
