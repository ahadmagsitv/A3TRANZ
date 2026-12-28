import type { Invoice, InvoiceStatus } from "@/data/contracts/invoices";

const DAY = 86_400_000;

export type InvoiceState = InvoiceStatus | "overdue";

export const INVOICE_PILL: Record<InvoiceState, { label: string; tone: string }> = {
  draft: { label: "Draft", tone: "sp-pending" },
  sent: { label: "Sent", tone: "sp-progress" },
  overdue: { label: "Overdue", tone: "sp-overdue" },
  paid: { label: "Paid", tone: "sp-done" },
  void: { label: "Void", tone: "sp-pending" },
};

export const METHOD_LABEL = { ach: "ACH", check: "Check", wire: "Wire" } as const;

export const termsLabel = (days: number): string => (days ? `Net ${days}` : "Due on receipt");

/** Whole cents, so 3 × 19.99 is exactly 59.97. Null until someone sets an amount. */
export const invoiceTotal = (i: Pick<Invoice, "qty" | "amount">): number | null =>
  i.amount === null ? null : Math.round(i.qty * Math.round(i.amount * 100)) / 100;

/** `today` and `dueDate` are calendar days, YYYY-MM-DD. An invoice is overdue the day after it is due. */
export const daysLate = (i: Pick<Invoice, "dueDate">, today: string): number =>
  Math.max(0, Math.round((Date.parse(today) - Date.parse(i.dueDate)) / DAY));

export const invoiceState = (i: Pick<Invoice, "status" | "dueDate">, today: string): InvoiceState =>
  i.status === "sent" && daysLate(i, today) > 0 ? "overdue" : i.status;
