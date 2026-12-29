"use client";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/Button";
import { InfoRow } from "@/components/InfoRow";
import { NewPassword } from "@/components/portal/NewPassword";
import { PortalTopbar, usePortal } from "@/components/portal/PortalShell";
import { Toast } from "@/components/Toast";
import { Toggle } from "@/components/Toggle";
import type { PortalEmails } from "@/data/contracts/portal";
import { dayTime, longDay, message } from "@/data/repos/format";
import { portalRepo } from "@/data/repos/portal";
import { COMPANY } from "@/lib/company";

const EMAILS: { key: keyof PortalEmails; title: string; sub: string }[] = [
  { key: "emailOnStart", title: "When a job starts", sub: "A link to the job in this portal, the moment the truck sets off" },
  { key: "emailOnDelivered", title: "When a job is delivered", sub: "The delivery summary with photos and tickets" },
];

export default function PortalSettings() {
  const { account: a, setAccount, viewing, signOut } = usePortal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);

  async function toggle(key: keyof PortalEmails, on: boolean) {
    setBusy(true);
    setError(null);
    try {
      setAccount(await portalRepo.setEmails({ emailOnStart: a.emailOnStart, emailOnDelivered: a.emailOnDelivered, [key]: on }));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PortalTopbar title="Settings" />
      <div className="content">
        <div className="page-head"><div><h1>Settings</h1><div className="sub">Your company login and the emails A 3 Transport sends you</div></div></div>
        <div className="grid-2">
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div className="card">
              <div className="card-h"><h3>Change password</h3></div>
              <div style={{ padding: "20px 22px 22px" }}>
                {viewing ? <div className="t-sub">Only the customer can change their password here. You can reset it from the customer’s page in the office.</div> : (
                  <>
                    {changed && <div role="status" style={{ marginBottom: 16 }}><Toast tone="ok"><span>Password updated.</span></Toast></div>}
                    <NewPassword askCurrent submitLabel="Update password" note="Everyone using this login will need the new password."
                      onSubmit={async (next, current) => {
                        setChanged(false);
                        setAccount(await portalRepo.changePassword(current, next));
                        setChanged(true);
                      }} />
                  </>
                )}
              </div>
            </div>
            <div className="card">
              <div className="card-h"><h3>Emails from A 3 Transport</h3></div>
              <div style={{ padding: "6px 22px 16px" }}>
                {EMAILS.map((e) => (
                  <div key={e.key} style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--hairline)" }}>
                    <div style={{ flex: 1 }}><div style={{ font: "600 14px var(--f)", color: "var(--text)" }}>{e.title}</div><div className="t-sub" style={{ marginTop: 2 }}>{e.sub}</div></div>
                    <Toggle on={a[e.key]} disabled={busy || Boolean(viewing)} onChange={(on) => void toggle(e.key, on)} />
                  </div>
                ))}
                {error && <div role="alert" style={{ marginTop: 12 }}><Toast tone="err"><span>{error}</span></Toast></div>}
                <div className="t-sub" style={{ marginTop: 12 }}>Sent to {a.email}</div>
              </div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div className="card">
              <div className="card-h"><h3>Company</h3></div>
              <div style={{ padding: "6px 22px 18px" }}>
                <InfoRow label="Company">{a.company}</InfoRow>
                <InfoRow label="Login email">{a.email}</InfoRow>
                <InfoRow label="Contact">{a.contactName || "—"}</InfoRow>
                <InfoRow label="Phone">{a.phone || "—"}</InfoRow>
                <InfoRow label="Address">{a.address || "—"}</InfoRow>
                <div style={{ marginTop: 14 }}><Toast tone="info"><span>To change these details, call A 3 Transport dispatch on {COMPANY.dispatchPhone}.</span></Toast></div>
              </div>
            </div>
            <div className="card">
              <div className="card-h"><h3>Sign-in</h3></div>
              <div style={{ padding: "6px 22px 18px" }}>
                <InfoRow label="Last sign-in">{dayTime(a.lastSignInAt)}</InfoRow>
                <InfoRow label="Password changed">{a.passwordChangedAt ? longDay(a.passwordChangedAt) : "Not yet"}</InfoRow>
                {!viewing && <Button variant="secondary" style={{ width: "100%", marginTop: 14 }} onClick={signOut}><LogOut />Sign out</Button>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
