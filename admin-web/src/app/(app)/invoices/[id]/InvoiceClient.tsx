"use client";
import { use, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Ban, Check, Download, List, Lock, Pencil, Receipt, Send } from "lucide-react";
import { Topbar } from "@/components/Topbar";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { InvoiceDoc } from "@/components/InvoiceDoc";
import { MarkPaidModal, VoidModal } from "@/components/InvoiceModals";
import { InvoicePill } from "@/components/InvoicePill";
import { LoadError } from "@/components/LoadError";
import { Skeleton } from "@/components/Skeleton";
import { Toast } from "@/components/Toast";
import { authStore } from "@/data/repos/auth";
import { addDays, dayTime, longDay, message, shortDay, usd, weekday, ymd } from "@/data/repos/format";
import { invoicesRepo } from "@/data/repos/invoices";
import { useStore } from "@/data/repos/useStore";
import type { Invoice, InvoiceFields } from "@/data/contracts/invoices";
import { invoiceState, invoiceTotal, METHOD_LABEL, termsLabel } from "@/lib/invoice";
import { jobLabel } from "@/lib/jobLabel";
import { can } from "@/lib/rbac";
import { useLoad } from "@/lib/useLoad";

const TERMS = [15, 30, 45, 0];

/** ponytail: the browser's own Save as PDF. Swap for GET /invoices/:id/pdf when the server renders it. */
function printInvoice(id: string) {
  const title = document.title;
  document.title = id;
  document.body.classList.add("print-invoice");
  window.addEventListener(
    "afterprint",
    () => {
      document.title = title;
      document.body.classList.remove("print-invoice");
    },
    { once: true },
  );
  window.print();
}

export default function InvoiceClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const user = useStore(authStore);
  const { data: invoice, error, reload, setData } = useLoad(() => invoicesRepo.get(id), id);
  const [editing, setEditing] = useState(false);
  const [modal, setModal] = useState<"paid" | "void" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!invoice || !user) {
    return (
      <>
        <Topbar title="Invoices" />
        <div className="content">
          {error ? (
            <LoadError what="this invoice" error={error} onRetry={reload} />
          ) : invoice === null ? (
            <EmptyState icon={<Receipt />} title="Invoice not found" description={`No invoice with number ${id}.`} />
          ) : (
            <Skeleton height={420} />
          )}
        </div>
      </>
    );
  }

  const canManage = can(user.role, "manageInvoices");
  const state = invoiceState(invoice, ymd());
  const total = invoiceTotal(invoice);
  const open = invoice.status === "draft" || invoice.status === "sent";
  const locked = total === null;
  const dim = locked ? { opacity: 0.45 } : undefined;
  const saved = (next: Invoice, text: string) => {
    setData(next);
    setModal(null);
    setEditing(false);
    setActionError(null);
    setNotice(text);
  };

  async function markSent() {
    setActionError(null);
    try {
      saved(await invoicesRepo.markSent(id), `${id} is marked as sent. ${invoice!.customerName} now sees it in their portal as Unpaid.`);
    } catch (e) {
      setActionError(message(e));
    }
  }

  const download = (
    <Button variant={editing ? "secondary" : "primary"} disabled={locked || editing} style={editing ? { opacity: 0.45 } : dim} onClick={() => printInvoice(id)} title={editing ? "Save the invoice first" : undefined}>
      {locked ? <Lock /> : <Download />}
      Download PDF
    </Button>
  );

  return (
    <>
      <Topbar title="Invoices" />
      <div className="content">
        <div className="page-head noprint">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <h1>{editing ? `Edit ${id}` : id}</h1>
              <InvoicePill invoice={invoice} />
            </div>
            <div className="sub">
              {editing
                ? `${invoice.customerName} · job ${jobLabel(invoice.jobId)} · changes apply to this invoice only, not to the job`
                : invoice.status === "paid"
                  ? `Paid ${shortDay(invoice.paidAt)} · ${METHOD_LABEL[invoice.paidMethod ?? "ach"]} · reference ${invoice.paidReference} · locked, paid invoices can’t be edited`
                  : `${invoice.customerName} · job ${jobLabel(invoice.jobId)} · created ${longDay(invoice.createdAt)} when the job was approved`}
            </div>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
            {editing ? (
              <>
                <Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
                {download}
                <Button type="submit" form="invoice-form"><Check />Save invoice</Button>
              </>
            ) : (
              <>
                {!open && <Button variant="secondary" onClick={() => router.push("/invoices")}><List />All invoices</Button>}
                {open && canManage && (
                  <>
                    <Button variant="secondary" onClick={() => { setNotice(null); setEditing(true); }}><Pencil />Edit</Button>
                    {(invoice.status === "draft" || invoice.editedAfterSent) && (
                      <Button variant="secondary" disabled={locked} style={dim} onClick={markSent}>
                        {locked ? <Lock /> : <Send />}
                        {invoice.editedAfterSent ? "Mark as sent again" : "Mark as sent"}
                      </Button>
                    )}
                    <Button variant="secondary" disabled={locked} style={dim} onClick={() => setModal("paid")}>
                      {locked ? <Lock /> : <Check />}
                      Mark as paid
                    </Button>
                  </>
                )}
                {download}
              </>
            )}
          </div>
        </div>

        <div className="noprint" style={{ display: "grid", gap: 12, marginBottom: 18 }}>
          {actionError && <div role="alert"><Toast tone="err">{actionError}</Toast></div>}
          {notice && <div role="status"><Toast tone="ok"><span>{notice}</span></Toast></div>}
          {locked && open && (
            <Toast tone="warn"><span>This invoice has no amount yet. Download, Mark as sent and Mark as paid stay locked until you add one.</span></Toast>
          )}
          {invoice.editedAfterSent && !editing && (
            <Toast tone="warn"><span>This invoice was edited after it was sent. Download the new PDF and send it again.</span></Toast>
          )}
          {invoice.status === "void" && (
            <Toast tone="info"><span>Voided {longDay(invoice.voidedAt)}: {invoice.voidReason}</span></Toast>
          )}
        </div>

        <div className="invgrid" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 360px", gap: 20, alignItems: "start" }}>
          {editing ? (
            <EditForm invoice={invoice} onSaved={(i) => saved(i, `${id} saved.`)} onVoid={() => setModal("void")} />
          ) : (
            <InvoiceDoc invoice={invoice} />
          )}
          <div className="noprint">
            {!editing && (
              <div className="card" style={{ marginBottom: 20 }}>
                <div className="card-h"><h3>Status</h3><span style={{ marginLeft: "auto" }}><InvoicePill invoice={invoice} /></span></div>
                <div style={{ padding: "18px 22px 16px" }}>
                  <div className="timeline">
                    <Event done title="Created as Draft" meta={`${dayTime(invoice.createdAt)} · when ${invoice.createdBy} approved ${jobLabel(invoice.jobId)}`} />
                    {invoice.sentAt ? (
                      <Event done title="Marked as sent" meta={`${dayTime(invoice.sentAt)} · ${invoice.sentBy} · now in the customer’s portal`} />
                    ) : (
                      open && (
                        <>
                          <Event title="Download & email it" meta={`From your own email${invoice.billToEmail ? `, to ${invoice.billToEmail}` : ""}`} />
                          <Event title="Mark as sent" meta="It then shows in the customer’s portal as Unpaid" />
                        </>
                      )
                    )}
                    {invoice.status === "paid" ? (
                      <Event done title="Marked as paid" meta={`${shortDay(invoice.paidAt)} · ${invoice.paidBy} · ${METHOD_LABEL[invoice.paidMethod ?? "ach"]} · ref ${invoice.paidReference}`} />
                    ) : invoice.status === "void" ? (
                      <Event title="Voided" meta={dayTime(invoice.voidedAt)} />
                    ) : (
                      <Event title={`${state === "overdue" ? "Was due" : "Due"} ${weekday(invoice.dueDate)}`} meta={`${termsLabel(invoice.termsDays)}${state === "overdue" ? " · overdue" : " · turns Overdue after that"}`} />
                    )}
                  </div>
                </div>
              </div>
            )}
            <div className="card" style={{ marginBottom: 20 }}>
              <div className="card-h">
                <h3>{editing ? "From the job" : "Job"}</h3>
                <Link className="link" href={`/jobs/${encodeURIComponent(invoice.jobId)}`}>Open job</Link>
              </div>
              <div style={{ padding: "8px 20px 16px" }}>
                <Row label="Job">{jobLabel(invoice.jobId)} · {invoice.jobType === "import" ? "Import" : "Export"}</Row>
                <Row label="Container">{invoice.containerNo || "—"}</Row>
                {invoice.consignmentId && <Row label="Consignment"><Link href={`/consignments/${invoice.consignmentId}`}>{invoice.consignmentId}</Link></Row>}
                <Row label="Customer rate">{invoice.customerRate === null ? <span style={{ color: "var(--amber-ink)" }}>Not set</span> : usd(invoice.customerRate)}</Row>
                <Row label="Driver pay">{usd(invoice.driverPay)}</Row>
                {editing && <Row label="Margin">{total === null ? "—" : usd(total - invoice.driverPay)}</Row>}
              </div>
            </div>
            <Toast tone="info">
              <span>Driver pay never appears on an invoice. Draft and sent invoices can be edited; paid ones are locked.</span>
            </Toast>
          </div>
        </div>
      </div>
      {modal === "paid" && <MarkPaidModal invoice={invoice} onClose={() => setModal(null)} onSaved={(i) => saved(i, `${usd(total ?? 0)} recorded as paid. ${i.customerName} now sees ${id} as Paid in their portal.`)} />}
      {modal === "void" && <VoidModal invoice={invoice} onClose={() => setModal(null)} onSaved={(i) => saved(i, `${id} is void.`)} />}
    </>
  );
}

function Event({ title, meta, done = false }: { title: string; meta: string; done?: boolean }) {
  return (
    <div className={`tl-i ${done ? "c-done" : "c-pending"}`}>
      <div className="tl-t">{title}</div>
      <div className="tl-m">{meta}</div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="legrow">
      <span className="ll" style={{ width: "auto" }}>{label}</span>
      <span className="lc" style={{ color: "var(--text)" }}>{children}</span>
    </div>
  );
}

function EditForm({ invoice, onSaved, onVoid }: { invoice: Invoice; onSaved: (i: Invoice) => void; onVoid: () => void }) {
  const [f, setF] = useState({
    issueDate: invoice.issueDate, dueDate: invoice.dueDate, termsDays: invoice.termsDays, billToEmail: invoice.billToEmail,
    description: invoice.description, qty: String(invoice.qty), amount: invoice.amount?.toFixed(2) ?? "", note: invoice.note,
  });
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF((prev) => ({ ...prev, ...patch }));
  const amount = f.amount.trim() === "" ? null : Number(f.amount);
  const total = invoiceTotal({ qty: Number(f.qty) || 0, amount });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const fields: InvoiceFields = { ...f, qty: Number(f.qty), amount };
    try {
      onSaved(await invoicesRepo.update(invoice.id, fields));
    } catch (err) {
      setError(message(err));
    }
  }

  return (
    <form id="invoice-form" className="card" onSubmit={submit}>
      <div className="card-h"><h3>Invoice details</h3></div>
      <div style={{ padding: "20px 22px 22px" }}>
        {error && <div role="alert" style={{ marginBottom: 14 }}><Toast tone="err">{error}</Toast></div>}
        <div className="two">
          <div className="field">
            <label htmlFor="inv-issue">Issue date</label>
            <input id="inv-issue" className="input" type="date" value={f.issueDate} required
              onChange={(e) => set({ issueDate: e.target.value, ...(e.target.value ? { dueDate: addDays(e.target.value, f.termsDays) } : {}) })} />
          </div>
          <div className="field">
            <label htmlFor="inv-due">Due date</label>
            <input id="inv-due" className="input" type="date" min={f.issueDate} value={f.dueDate} onChange={(e) => set({ dueDate: e.target.value })} required />
          </div>
        </div>
        <div className="two">
          <div className="field">
            <label htmlFor="inv-terms">Payment terms</label>
            <select id="inv-terms" className="select" value={f.termsDays}
              onChange={(e) => set({ termsDays: Number(e.target.value), ...(f.issueDate ? { dueDate: addDays(f.issueDate, Number(e.target.value)) } : {}) })}>
              {TERMS.map((d) => <option key={d} value={d}>{termsLabel(d)}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="inv-email">Bill-to email</label>
            <input id="inv-email" className="input" type="email" value={f.billToEmail} onChange={(e) => set({ billToEmail: e.target.value })} />
          </div>
        </div>
        <div className="section-lbl" style={{ margin: "8px 0 10px" }}>Line</div>
        <div className="field">
          <label htmlFor="inv-desc">Description</label>
          <input id="inv-desc" className="input" value={f.description} onChange={(e) => set({ description: e.target.value })} required />
        </div>
        <div className="two">
          <div className="field">
            <label htmlFor="inv-qty">Quantity</label>
            <input id="inv-qty" className="input" type="number" min="1" step="1" value={f.qty} onChange={(e) => set({ qty: e.target.value })} required />
          </div>
          <div className="field">
            <label htmlFor="inv-amount">Amount ($)</label>
            <input id="inv-amount" className={`input money${amount === null ? " bad" : ""}`} type="number" min="0" step="0.01" value={f.amount} onChange={(e) => set({ amount: e.target.value })} style={{ fontWeight: 700 }} autoFocus={amount === null} />
            {amount === null && <div className="errmsg"><AlertTriangle />Add an amount before sending this invoice</div>}
          </div>
        </div>
        <div className="legtotal" style={{ margin: "2px 0 18px" }}>Total due<span className="lt money">{total === null ? "—" : usd(total)}</span></div>
        <div className="field">
          <label htmlFor="inv-note">Note to the customer</label>
          <textarea id="inv-note" className="textarea" value={f.note} onChange={(e) => set({ note: e.target.value })} placeholder="Shown at the bottom of the invoice, e.g. PO number or remit-to details" />
        </div>
        <div style={{ display: "flex", alignItems: "center", paddingTop: 6 }}>
          <Button type="button" variant="ghost" size="sm" style={{ color: "var(--st-overdue-ink)", padding: 0 }} onClick={onVoid}><Ban />Void invoice</Button>
          <span className="t-sub" style={{ marginLeft: "auto" }}>The number is kept, never reused</span>
        </div>
      </div>
    </form>
  );
}
