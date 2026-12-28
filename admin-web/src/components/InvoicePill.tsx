import type { Invoice } from "@/data/contracts/invoices";
import { ymd } from "@/data/repos/format";
import { INVOICE_PILL, invoiceState } from "@/lib/invoice";

export function InvoicePill({ invoice }: { invoice: Invoice }) {
  const { label, tone } = INVOICE_PILL[invoiceState(invoice, ymd())];
  return <span className={`spill ${tone}`}>{label}</span>;
}
