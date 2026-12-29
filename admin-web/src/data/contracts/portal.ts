import type { Invoice } from "./invoices";
import type { JobType } from "./jobs";
import type { LatLng } from "./tracking";

/**
 * What a customer may see. Never add the driver, the truck or chassis number, the job price or leg pay here:
 * the server must not send them, so hiding them in the page is not enough.
 */
export type PortalJobStatus = "scheduled" | "at_pickup" | "loading" | "in_transit" | "delivered";

export interface PortalPosition extends LatLng {
  at: string;
  stale: boolean;
  etaAt: string | null;
  distanceMi: number | null;
  destination: (LatLng & { label: string }) | null;
}

export interface PortalJob {
  id: string;
  type: JobType;
  status: PortalJobStatus;
  containerNo: string;
  sealNo: string | null;
  bookingNo: string | null;
  pickupLocation: string;
  deliveryLocation: string;
  consignment: { id: string; seq: number; total: number } | null;
  scheduledFor: string | null;
  deliveredAt: string | null;
  /** Only while the truck is running this job. */
  position: PortalPosition | null;
}

export interface PortalPhoto {
  step: "pickup" | "load" | "delivery";
  label: string;
  url: string | null;
}

export interface PortalJobDetail extends PortalJob {
  containerSize: string | null;
  stages: { step: "pretrip" | "pickup" | "load" | "delivery"; at: string | null }[];
  photos: PortalPhoto[];
  /** Route so far. Empty once delivered. */
  path: LatLng[];
  invoiceId: string | null;
  completionEmail: { to: string; at: string } | null;
}

export interface PortalConsignment {
  id: string;
  title: string;
  type: JobType;
  bookingNo: string;
  pickupLocation: string;
  deliveryLocation: string;
  dueAt: string;
  jobs: PortalJob[];
}

export type PortalInvoice = Pick<
  Invoice,
  | "id" | "status" | "customerName" | "customerAttn" | "customerAddress" | "billToEmail" | "jobId" | "jobType" | "containerNo"
  | "route" | "deliveredAt" | "issueDate" | "dueDate" | "termsDays" | "description" | "qty" | "amount" | "note" | "paidAt" | "paidMethod"
>;

export interface PortalEmails {
  emailOnStart: boolean;
  emailOnDelivered: boolean;
}

export interface PortalAccount extends PortalEmails {
  company: string;
  email: string;
  contactName: string;
  phone: string;
  address: string;
  lastSignInAt: string | null;
  passwordChangedAt: string | null;
  /** True after the first sign-in or an office reset, until they choose their own password. */
  mustSetPassword: boolean;
}

export interface PortalRepo {
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
  forgot(email: string): Promise<void>;
  reset(token: string, password: string): Promise<void>;
  setPassword(password: string): Promise<PortalAccount>;
  changePassword(current: string, next: string): Promise<PortalAccount>;
  account(): Promise<PortalAccount>;
  setEmails(emails: PortalEmails): Promise<PortalAccount>;
  jobs(): Promise<PortalJob[]>;
  job(id: string): Promise<PortalJobDetail | null>;
  consignments(): Promise<PortalConsignment[]>;
  consignment(id: string): Promise<PortalConsignment | null>;
  invoices(): Promise<PortalInvoice[]>;
  invoice(id: string): Promise<PortalInvoice | null>;
}
