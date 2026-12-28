import type { JobType } from "./jobs";

export type InvoiceStatus = "draft" | "sent" | "paid" | "void";
export type PaymentMethod = "ach" | "check" | "wire";

export interface InvoiceFields {
  issueDate: string;
  dueDate: string;
  termsDays: number;
  billToEmail: string;
  description: string;
  qty: number;
  amount: number | null;
  note: string;
}

export interface Invoice extends InvoiceFields {
  id: string;
  status: InvoiceStatus;
  customerId: string;
  customerName: string;
  customerAttn: string;
  customerAddress: string;
  jobId: string;
  jobType: JobType;
  containerNo: string;
  consignmentId: string | null;
  route: string;
  deliveredAt: string | null;
  customerRate: number | null;
  driverPay: number;
  createdAt: string;
  createdBy: string;
  sentAt: string | null;
  sentBy: string | null;
  editedAfterSent: boolean;
  paidAt: string | null;
  paidBy: string | null;
  paidMethod: PaymentMethod | null;
  paidReference: string | null;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface Payment {
  paidAt: string;
  method: PaymentMethod;
  reference: string;
}

export interface InvoicesRepo {
  list(): Promise<Invoice[]>;
  get(id: string): Promise<Invoice | null>;
  update(id: string, fields: InvoiceFields): Promise<Invoice>;
  markSent(id: string): Promise<Invoice>;
  markPaid(id: string, payment: Payment): Promise<Invoice>;
  void(id: string, reason: string): Promise<Invoice>;
}
