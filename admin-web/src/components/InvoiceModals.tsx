"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { Ban, Check } from "lucide-react";
import { Button } from "@/components/Button";
import { Modal } from "@/components/Modal";
import { Toast } from "@/components/Toast";
import type { Invoice, PaymentMethod } from "@/data/contracts/invoices";
import { message, usd, ymd } from "@/data/repos/format";
import { invoicesRepo } from "@/data/repos/invoices";
import { invoiceTotal } from "@/lib/invoice";
import { jobLabel } from "@/lib/jobLabel";

interface Props {
  invoice: Invoice;
  onClose: () => void;
  onSaved: (i: Invoice) => void;
}

function useSave(onSaved: Props["onSaved"]) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (work: Promise<Invoice>) => {
    setBusy(true);
    setError(null);
    try {
      onSaved(await work);
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };
  return { busy, error, save };
}

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="legrow">
    <span className="ll" style={{ width: "auto" }}>{label}</span>
    <span className="lc" style={{ color: "var(--text)", fontWeight: 600 }}>{children}</span>
  </div>
);

export function MarkPaidModal({ invoice: i, onClose, onSaved }: Props) {
  const today = ymd();
  const [paidAt, setPaidAt] = useState(today);
  const [reference, setReference] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("ach");
  const { busy, error, save } = useSave(onSaved);

  return (
    <Modal
      title="Mark invoice as paid"
      style={{ width: 520 }}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="paid-form" disabled={busy}><Check />{busy ? "Saving…" : "Confirm paid"}</Button>
        </>
      }
    >
      <form
        id="paid-form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void save(invoicesRepo.markPaid(i.id, { paidAt, method, reference: reference.trim() }));
        }}
      >
        {error && <div role="alert" style={{ marginBottom: 14 }}><Toast tone="err">{error}</Toast></div>}
        <Toast tone="info">This records a payment made outside A3TRANZ. It does not move money.</Toast>
        <div className="card" style={{ boxShadow: "none", padding: "4px 18px 14px", margin: "20px 0 18px" }}>
          <Line label="Invoice">{i.id}</Line>
          <Line label="Customer">{i.customerName}</Line>
          <Line label="Job">{[jobLabel(i.jobId), i.containerNo].filter(Boolean).join(" · ")}</Line>
          <div className="legtotal">Amount received<span className="lt money">{usd(invoiceTotal(i) ?? 0)}</span></div>
        </div>
        <div className="two">
          <div className="field">
            <label htmlFor="paid-date">Payment date</label>
            <input id="paid-date" className="input" type="date" max={today} value={paidAt} onChange={(e) => setPaidAt(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="paid-ref">Reference</label>
            <input id="paid-ref" className="input money" value={reference} onChange={(e) => setReference(e.target.value)} pattern=".*\S.*" placeholder="ACH or check no." required />
          </div>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="paid-method">Method</label>
          <select id="paid-method" className="select" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            <option value="ach">ACH</option>
            <option value="check">Check</option>
            <option value="wire">Wire</option>
          </select>
        </div>
      </form>
    </Modal>
  );
}

export function VoidModal({ invoice: i, onClose, onSaved }: Props) {
  const [reason, setReason] = useState("");
  const { busy, error, save } = useSave(onSaved);
  return (
    <Modal
      title={`Void ${i.id}`}
      style={{ width: 480 }}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="danger" disabled={busy || !reason.trim()} style={reason.trim() ? undefined : { opacity: 0.45 }} onClick={() => void save(invoicesRepo.void(i.id, reason.trim()))}>
            <Ban />
            {busy ? "Voiding…" : "Void invoice"}
          </Button>
        </>
      }
    >
      {error && <div role="alert" style={{ marginBottom: 14 }}><Toast tone="err">{error}</Toast></div>}
      <Toast tone="warn"><span>This can’t be undone. The number is kept and never reused, and the job is free for a new invoice.</span></Toast>
      <div className="field" style={{ margin: "18px 0 0" }}>
        <label htmlFor="void-reason">Reason</label>
        <textarea id="void-reason" className="textarea" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Billed to the wrong customer" />
      </div>
    </Modal>
  );
}
