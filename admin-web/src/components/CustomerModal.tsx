"use client";
import { useState, type FormEvent } from "react";
import { KeyRound, Plus } from "lucide-react";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/Button";
import { Toast } from "@/components/Toast";
import { Toggle } from "@/components/Toggle";
import { authStore } from "@/data/repos/auth";
import { customersRepo } from "@/data/repos/customers";
import { message } from "@/data/repos/format";
import { useStore } from "@/data/repos/useStore";
import type { Customer } from "@/data/contracts/customers";
import { can } from "@/lib/rbac";

const FORM_ID = "add-customer-form";

export function CustomerModal({
  onClose,
  onCreated,
  customer,
}: {
  onClose: () => void;
  onCreated: (customer: Customer) => void;
  customer?: Customer;
}) {
  const editing = customer !== undefined;
  const [saving, setSaving] = useState(false);
  const [notify, setNotify] = useState(customer?.notifyOnComplete ?? true);
  const user = useStore(authStore);
  const canInvite = !editing && Boolean(user && can(user.role, "managePortal"));
  const [sendLogin, setSendLogin] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Set once the customer exists, so a retry after a failed login email doesn't add the company twice.
  const [added, setAdded] = useState<Customer | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const fields = {
      name: String(data.get("name") ?? ""),
      contactName: String(data.get("contactName") ?? ""),
      email: String(data.get("email") ?? ""),
      phone: String(data.get("phone") ?? ""),
      contactTitle: String(data.get("contactTitle") ?? ""),
      address: String(data.get("address") ?? ""),
      deliveryNotes: String(data.get("deliveryNotes") ?? ""),
      paymentTermsDays: Number(data.get("paymentTermsDays")),
      billingEmail: String(data.get("billingEmail") ?? ""),
    };
    setSaving(true);
    setError(null);
    try {
      const existing = customer ?? added;
      let saved = existing
        ? await customersRepo.update(existing.id, { ...fields, notifyOnComplete: notify })
        : await customersRepo.add(fields);
      if (!existing) {
        setAdded(saved);
        if (!notify) saved = await customersRepo.update(saved.id, { notifyOnComplete: false });
      }
      if (canInvite && sendLogin) {
        try {
          saved = await customersRepo.portal(saved.id, "invite");
        } catch (err) {
          setError(`${saved.name} was saved, but the portal login could not be sent: ${message(err)} Try again, or switch the login off and save.`);
          return;
        }
      }
      onCreated(saved);
      onClose();
    } catch (err) {
      setError(message(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={editing ? "Edit customer" : "Add customer"}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} variant="amber" disabled={saving}>
            {editing ? null : <Plus />}
            {saving ? "Saving…" : editing ? "Save changes" : canInvite && sendLogin ? "Add customer & send login" : "Add customer"}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={handleSubmit}>
        {error && <div role="alert" style={{ marginBottom: 16 }}><Toast tone="err"><span>{error}</span></Toast></div>}
        <div className="field">
          <label>Company name</label>
          <input className="input" name="name" defaultValue={customer?.name ?? ""} placeholder="e.g. Gulf Coast Logistics LLC" required />
        </div>
        <div className="two">
          <div className="field">
            <label>Primary contact</label>
            <input className="input" name="contactName" defaultValue={customer?.contactName ?? ""} placeholder="Full name" required />
          </div>
          <div className="field">
            <label>Job title</label>
            <input className="input" name="contactTitle" defaultValue={customer?.contactTitle ?? ""} placeholder="e.g. Operations Manager" />
          </div>
        </div>
        <div className="two">
          <div className="field">
            <label>Email</label>
            <input className="input" name="email" type="email" defaultValue={customer?.email ?? ""} placeholder="ops@company.com" required />
          </div>
          <div className="field">
            <label>Phone</label>
            <input className="input" name="phone" defaultValue={customer?.phone ?? ""} placeholder="(713) 555-0000" required />
          </div>
        </div>
        <div className="field">
          <label>Address</label>
          <input className="input" name="address" defaultValue={customer?.address ?? ""} placeholder="Street, city, state, ZIP" />
        </div>
        <div className="two">
          <div className="field">
            <label>Payment terms</label>
            <select className="select" name="paymentTermsDays" defaultValue={customer?.paymentTermsDays ?? 30}>
              {[15, 30, 45].map((d) => <option key={d} value={d}>Net {d}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Billing email</label>
            <input className="input" name="billingEmail" type="email" defaultValue={customer?.billingEmail ?? ""} placeholder="billing@company.com" />
          </div>
        </div>
        <div className="field">
          <label>Delivery notes</label>
          <textarea className="textarea" name="deliveryNotes" defaultValue={customer?.deliveryNotes ?? ""} placeholder="Gate, dock, receiving hours, site contact…" />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Notifications</label>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 11,
              padding: "13px 15px",
              background: "var(--surface-2)",
              border: "1px solid var(--hairline)",
              borderRadius: "var(--r)",
            }}
          >
            <div style={{ flex: 1 }}>
              <div style={{ font: "600 14px var(--f)", color: "var(--text)" }}>
                Email this customer when the driver submits
              </div>
              <div style={{ font: "500 12px var(--f)", color: "var(--text-2)", marginTop: 2 }}>
                Sends the closeout summary, photos and ticket numbers on driver completion
              </div>
            </div>
            <Toggle on={notify} onChange={setNotify} />
          </div>
        </div>
        {canInvite && (
          <div className="field" style={{ margin: "16px 0 0" }}>
            <label>Customer portal login</label>
            <div className="pcred" style={{ marginBottom: 10 }}>
              <span className="ic"><KeyRound /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ font: "600 14px var(--f)", color: "var(--text)" }}>Login = the email above</div>
                <div className="t-sub" style={{ marginTop: 2 }}>One login for the whole company. A password is generated when you save.</div>
              </div>
            </div>
            <div className="pcred">
              <div style={{ flex: 1 }}>
                <div style={{ font: "600 14px var(--f)", color: "var(--text)" }}>Email the portal login now</div>
                <div className="v2note">
                  {sendLogin
                    ? "Sends the portal link, the login email and a one-time password. They choose their own password on first sign-in."
                    : "Off — no login is sent. You can send it later from the customer’s page."}
                </div>
              </div>
              <Toggle on={sendLogin} onChange={setSendLogin} />
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}
