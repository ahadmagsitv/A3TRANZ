"use client";
import { useState } from "react";
import Link from "next/link";
import { Ban, KeyRound, RotateCcw, Send } from "lucide-react";
import { Button } from "@/components/Button";
import { InfoRow } from "@/components/InfoRow";
import { CustomerViewButton } from "@/components/JobCards";
import { Toast } from "@/components/Toast";
import type { Customer, PortalAction, PortalStatus } from "@/data/contracts/customers";
import { customersRepo } from "@/data/repos/customers";
import { dayTime, longDay, message, usd, ymd } from "@/data/repos/format";
import { invoicesRepo } from "@/data/repos/invoices";
import { COMPANY } from "@/lib/company";
import { invoiceState, invoiceTotal, termsLabel } from "@/lib/invoice";
import { useLoad } from "@/lib/useLoad";

const PILL: Record<PortalStatus, { label: string; tone: string }> = {
  none: { label: "No login", tone: "sp-pending" },
  invited: { label: "Invited", tone: "sp-review" },
  active: { label: "Active", tone: "sp-done" },
  disabled: { label: "Disabled", tone: "sp-pending" },
};

export function PortalPill({ status }: { status: PortalStatus }) {
  return <span className={`spill ${PILL[status].tone}`}>{PILL[status].label}</span>;
}

export function CustomerPortalCard({ customer: c, canManage, onChanged }: { customer: Customer; canManage: boolean; onChanged: (c: Customer) => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [confirming, setConfirming] = useState<"disable" | "reset-password" | null>(null);

  async function run(action: PortalAction, done: string) {
    setBusy(true);
    setResult(null);
    try {
      onChanged(await customersRepo.portal(c.id, action));
      setResult({ tone: "ok", text: done });
    } catch (e) {
      setResult({ tone: "err", text: message(e) });
    } finally {
      setBusy(false);
      setConfirming(null);
    }
  }

  const note = {
    none: "No login has been sent yet",
    invited: "Login sent, not used yet",
    active: `One company login · last signed in ${dayTime(c.portalLastSignInAt)}`,
    disabled: "Login is switched off",
  }[c.portalStatus];

  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card-h"><h3>Customer portal</h3><span style={{ marginLeft: "auto" }}><PortalPill status={c.portalStatus} /></span></div>
      <div style={{ padding: "16px 22px 18px" }}>
        <div className="pcred">
          <span className="ic"><KeyRound /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ font: "600 14px var(--f)", color: "var(--text)", overflowWrap: "anywhere" }}>{c.email}</div>
            <div className="t-sub" style={{ marginTop: 2 }}>{note}</div>
          </div>
        </div>
        <InfoRow label="Portal">{COMPANY.portal}</InfoRow>
        {c.portalInvitedAt && c.portalStatus !== "none" && <InfoRow label="Login sent">{longDay(c.portalInvitedAt)}{c.portalInvitedBy ? ` · by ${c.portalInvitedBy}` : ""}</InfoRow>}
        <InfoRow label="They see">Their jobs &amp; consignments, live location,<br />photos, tickets &amp; paperwork</InfoRow>
        {result && <div role="status" style={{ marginTop: 12 }}><Toast tone={result.tone}><span>{result.text}</span></Toast></div>}
        {canManage && (
          <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
            {confirming ? (
              <>
                <span className="t-sub" style={{ flexBasis: "100%" }}>
                  {confirming === "disable" ? "They will be signed out and can’t sign in until you enable it again." : "Their current password stops working and a new one-time password is emailed to them."}
                </span>
                <Button variant="secondary" size="sm" onClick={() => setConfirming(null)}>Cancel</Button>
                <Button variant="danger" size="sm" disabled={busy} onClick={() => run(confirming, confirming === "disable" ? "Portal login disabled." : `Password reset. A new one-time password was sent to ${c.email}.`)}>
                  {confirming === "disable" ? "Disable login" : "Reset password"}
                </Button>
              </>
            ) : c.portalStatus === "none" ? (
              <Button size="sm" disabled={busy} onClick={() => run("invite", `Login sent to ${c.email}.`)}><Send />Send portal login</Button>
            ) : c.portalStatus === "disabled" ? (
              <Button size="sm" disabled={busy} onClick={() => run("enable", "Portal login enabled.")}><KeyRound />Enable login</Button>
            ) : (
              <>
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => run("resend", `Login email sent again to ${c.email}.`)}><Send />Resend login email</Button>
                <Button variant="secondary" size="sm" onClick={() => setConfirming("reset-password")}><RotateCcw />Reset password</Button>
                <CustomerViewButton customerId={c.id} size="sm">View as customer</CustomerViewButton>
                <Button variant="ghost" size="sm" style={{ color: "var(--st-overdue-ink)" }} onClick={() => setConfirming("disable")}><Ban />Disable</Button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function CustomerInvoicesCard({ customer: c }: { customer: Customer }) {
  const { data, error } = useLoad(invoicesRepo.list);
  const today = ymd();
  const of = (state: string) => (data ?? []).filter((i) => i.customerId === c.id && invoiceState(i, today) === state);
  const line = (rows: ReturnType<typeof of>) =>
    rows.length ? `${usd(rows.reduce((n, i) => n + (invoiceTotal(i) ?? 0), 0))} · ${rows.length} invoice${rows.length === 1 ? "" : "s"}` : "None";
  const overdue = of("overdue");
  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card-h"><h3>Invoices</h3><Link className="link" href={`/invoices?customer=${encodeURIComponent(c.id)}`}>View all</Link></div>
      <div style={{ padding: "8px 22px 16px" }}>
        {error ? <div className="t-sub" role="alert" style={{ padding: "8px 0" }}>{error}</div> : (
          <>
            <InfoRow label="Unpaid">{data ? line([...of("sent"), ...overdue]) : "…"}</InfoRow>
            <InfoRow label="Overdue">{data ? <span style={overdue.length ? { color: "var(--st-overdue-ink)" } : undefined}>{line(overdue)}</span> : "…"}</InfoRow>
          </>
        )}
        <InfoRow label="Terms">{termsLabel(c.paymentTermsDays)}</InfoRow>
        <InfoRow label="Billing email">{c.billingEmail || "—"}</InfoRow>
      </div>
    </div>
  );
}
