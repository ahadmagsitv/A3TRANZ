import type { Customer, CustomerInput, CustomersRepo, PortalStatus } from "@/data/contracts/customers";
import { api, maybe } from "./api";
import { dayLabel, monthYear } from "./format";

interface ApiCustomer {
  id: string;
  name: string;
  email: string | null;
  contactName: string | null;
  phone: string | null;
  notifyOnCompletion: boolean;
  ccEmails?: string[];
  customerSince: string | null;
  activeJobs: number;
  lastJobAt: string | null;
  contactTitle?: string | null;
  address?: string | null;
  deliveryNotes?: string | null;
  paymentTermsDays?: number;
  billingEmail?: string | null;
  portalStatus?: PortalStatus;
  portalInvitedAt?: string | null;
  portalInvitedBy?: string | null;
  portalLastSignInAt?: string | null;
}

const toCustomer = (c: ApiCustomer): Customer => ({
  id: c.id,
  name: c.name,
  email: c.email ?? "",
  contactName: c.contactName ?? "",
  phone: c.phone ?? "",
  activeJobs: c.activeJobs,
  lastJobAt: dayLabel(c.lastJobAt),
  notifyOnComplete: c.notifyOnCompletion,
  ccEmails: c.ccEmails ?? [],
  customerSince: monthYear(c.customerSince),
  contactTitle: c.contactTitle ?? "",
  address: c.address ?? "",
  deliveryNotes: c.deliveryNotes ?? "",
  paymentTermsDays: c.paymentTermsDays ?? 30,
  billingEmail: c.billingEmail ?? "",
  portalStatus: c.portalStatus ?? "none",
  portalInvitedAt: c.portalInvitedAt ?? null,
  portalInvitedBy: c.portalInvitedBy ?? null,
  portalLastSignInAt: c.portalLastSignInAt ?? null,
});

export const customersRepo: CustomersRepo = {
  async list(): Promise<Customer[]> {
    const { customers } = await api<{ customers: ApiCustomer[] }>("/customers");
    return customers.map(toCustomer);
  },

  async get(id: string): Promise<Customer | null> {
    const r = await maybe(api<{ customer: ApiCustomer }>(`/customers/${id}`));
    return r ? toCustomer(r.customer) : null;
  },

  async add(input: CustomerInput): Promise<Customer> {
    const { customer } = await api<{ customer: ApiCustomer }>("/customers", {
      method: "POST",
      body: input,
    });
    return toCustomer(customer);
  },

  async remove(id: string): Promise<void> {
    await api(`/customers/${id}`, { method: "DELETE" });
  },

  async portal(id, action): Promise<Customer> {
    const { customer } = await api<{ customer: ApiCustomer }>(`/customers/${id}/portal/${action}`, {
      method: "POST",
    });
    return toCustomer(customer);
  },

  async update(id: string, patch: Partial<Customer>): Promise<Customer> {
    const { customer } = await api<{ customer: ApiCustomer }>(`/customers/${id}`, {
      method: "PATCH",
      body: {
        name: patch.name,
        email: patch.email,
        contactName: patch.contactName,
        phone: patch.phone,
        notifyOnCompletion: patch.notifyOnComplete,
        ccEmails: patch.ccEmails,
        contactTitle: patch.contactTitle,
        address: patch.address,
        deliveryNotes: patch.deliveryNotes,
        paymentTermsDays: patch.paymentTermsDays,
        billingEmail: patch.billingEmail,
      },
    });
    return toCustomer(customer);
  },
};
