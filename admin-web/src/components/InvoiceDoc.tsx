import { Truck } from "lucide-react";
import type { PortalInvoice } from "@/data/contracts/portal";
import { longDay, shortDay, usd } from "@/data/repos/format";
import { COMPANY } from "@/lib/company";
import { invoiceTotal, METHOD_LABEL, termsLabel } from "@/lib/invoice";
import { jobLabel } from "@/lib/jobLabel";

/** The page the customer receives. Never put the driver, the unit numbers or the driver's pay on it. */
export function InvoiceDoc({ invoice: i }: { invoice: PortalInvoice }) {
  const total = invoiceTotal(i);
  const money = (n: number | null) => (n === null ? "—" : usd(n));
  return (
    <div className="invdoc">
      <div className="ih">
        <span className="ilogo"><Truck /></span>
        <div>
          <div className="ico">{COMPANY.name}</div>
          <div className="iad">{COMPANY.city} · {COMPANY.billingEmail} · {COMPANY.phone}</div>
        </div>
        <div className="itt"><b>INVOICE</b><span>{i.id}{i.status === "void" ? " · VOID" : ""}</span></div>
      </div>
      <div className="imeta">
        <div>
          <div className="ik">Bill to</div>
          <div className="iv">
            <b>{i.customerName}</b>
            {[i.customerAttn && `Attn: ${i.customerAttn}`, i.customerAddress, i.billToEmail].filter(Boolean).map((line) => <div key={line}>{line}</div>)}
          </div>
        </div>
        <div>
          <div className="ik">Invoice</div>
          <div className="iv">Issued {longDay(i.issueDate)}<br />Due <b>{longDay(i.dueDate)}</b><br />Terms {termsLabel(i.termsDays)}</div>
        </div>
        <div>
          <div className="ik">Job</div>
          <div className="iv">
            <b>{jobLabel(i.jobId)}</b> · {i.jobType === "import" ? "Import" : "Export"}
            {i.containerNo && <div>Container {i.containerNo}</div>}
            {i.deliveredAt && <div>Delivered {longDay(i.deliveredAt)}</div>}
          </div>
        </div>
      </div>
      <table>
        <thead><tr><th>Description</th><th className="r">Qty</th><th className="r">Rate</th><th className="r">Amount</th></tr></thead>
        <tbody>
          <tr>
            <td>{i.description}</td>
            <td className="r">{i.qty}</td>
            <td className="r money">{money(i.amount)}</td>
            <td className="r money">{money(total)}</td>
          </tr>
        </tbody>
      </table>
      <div className="itot">
        <div>Subtotal<span className="money">{money(total)}</span></div>
        {i.status === "paid" && total !== null ? (
          <>
            <div>Paid {shortDay(i.paidAt)}{i.paidMethod ? ` · ${METHOD_LABEL[i.paidMethod]}` : ""}<span className="money">−{usd(total)}</span></div>
            <div className="due">Balance<span className="money">{usd(0)}</span></div>
          </>
        ) : (
          <div className="due">Total due<span className="money">{money(total)}</span></div>
        )}
      </div>
      <div className="ifoot">
        {i.note && <p style={{ whiteSpace: "pre-wrap", marginBottom: 8, color: "var(--text)" }}>{i.note}</p>}
        Pay by ACH or check to {COMPANY.name} and quote <b style={{ color: "var(--text)" }}>{i.id}</b>. Questions about this invoice: {COMPANY.billingEmail}.
      </div>
    </div>
  );
}
