export type PortalStatus = "none" | "invited" | "active" | "disabled";
export type PortalAction = "invite" | "resend" | "reset-password" | "disable" | "enable";

export interface Customer {
  id: string;
  name: string;
  email: string;
  contactName: string;
  phone: string;
  activeJobs: number;
  lastJobAt: string;
  notifyOnComplete: boolean;
  ccEmails: string[];
  customerSince: string;
  contactTitle: string;
  address: string;
  deliveryNotes: string;
  paymentTermsDays: number;
  billingEmail: string;
  portalStatus: PortalStatus;
  portalInvitedAt: string | null;
  portalInvitedBy: string | null;
  portalLastSignInAt: string | null;
}

export interface CustomerInput {
  name: string;
  email: string;
  contactName: string;
  phone: string;
  contactTitle: string;
  address: string;
  deliveryNotes: string;
  paymentTermsDays: number;
  billingEmail: string;
}

export interface CustomersRepo {
  list(): Promise<Customer[]>;
  get(id: string): Promise<Customer | null>;
  add(input: CustomerInput): Promise<Customer>;
  update(id: string, patch: Partial<Customer>): Promise<Customer>;
  remove(id: string): Promise<void>;
  portal(id: string, action: PortalAction): Promise<Customer>;
}
