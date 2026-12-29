import { can, slotLabels, stepOrder } from "@a3/domain";
import type { PortalConsignment, PortalEmails, PortalInvoice, PortalJob, PortalJobDetail, PortalJobStatus } from "@/data/contracts/portal";
import type { LivePosition, Trail } from "@/data/contracts/tracking";
import { ApiError } from "@/data/repos/api";
import type { DemoJob, State, Step } from "./demoApi";

const MIN = 60_000;
const LOCK_MIN = 15;
const TRIES = 5;
export const DEMO_PASSWORD = "a3transport";

interface Tools {
  live: (s: State) => LivePosition[];
  trail: (job: DemoJob, step: Step | undefined) => Trail;
  photo: string;
}
interface Ask {
  path: string;
  method: string;
  body: Record<string, unknown>;
  token: string | null;
  /** Set when an office user is viewing as this customer. */
  as?: string;
}

const deny = (status: number, code: string, message: string, extra = {}): never => {
  throw new ApiError(status, code, message, extra);
};
const now = () => new Date().toISOString();
const sha = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");

export async function answerPortal(s: State, ask: Ask, tools: Tools): Promise<unknown> {
  const { method, body = {} } = ask;
  const [root, rawId] = ask.path.split("?")[0]!.split("/").filter(Boolean) as [string, string?];
  const id = rawId && decodeURIComponent(rawId);

  if (root === "auth" && !ask.as) return auth(s, id!, ask, tools);

  const email = ask.token?.replace(/^demo:/, "");
  const customer = s.customers.find((c) => (ask.as ? c.id === ask.as : c.email?.toLowerCase() === email));
  if (!customer) return deny(ask.as ? 404 : 401, "unauthorized", "Please sign in again.");
  if (ask.as && !can(s.me.role, "viewTracking")) return deny(403, "forbidden", "You don’t have access to the customer view.");
  const x = (s.customerExtras[customer.id] ??= {});
  if (!ask.as && x.portalStatus === "disabled") return deny(401, "unauthorized", "This login is switched off.");

  const all = [...Object.values(s.jobs), ...Object.values(s.base)].filter((j) => j.customerId === customer.id);
  const live = new Map(tools.live(s).map((p) => [p.jobId, p]));
  const toJob = (j: DemoJob): PortalJob => portalJob(s, j, live.get(j.id), tools);

  if (root === "settings") {
    if (id === "password") {
      if ((await sha(String(body.current))) !== (await passwordOf(s, customer.email!))) return deny(422, "wrong_password", "The current password is not right.");
      await choose(s, customer.email!, String(body.next));
      x.passwordChangedAt = now();
    } else if (method === "PATCH") x.portalEmails = body;
    const emails = (x.portalEmails ?? { emailOnStart: true, emailOnDelivered: true }) as PortalEmails;
    return {
      account: {
        ...emails, company: customer.name, email: customer.email ?? "", contactName: customer.contactName ?? "", phone: customer.phone ?? "",
        address: x.address ?? "", lastSignInAt: x.portalLastSignInAt ?? null, passwordChangedAt: x.passwordChangedAt ?? null,
        mustSetPassword: !ask.as && Boolean(x.mustSetPassword),
      },
    };
  }

  if (root === "jobs") {
    if (!id) return { jobs: all.map(toJob) };
    const job = all.find((j) => j.id === id) ?? deny(404, "not_found", "Job not found.");
    const full = detail(s, job, toJob(job), live.get(id), customer.email ?? "", tools);
    return { job: ask.as && !can(s.me.role, "viewInvoices") ? { ...full, invoiceId: null } : full };
  }

  if (root === "consignments") {
    const list = s.batches.filter((b) => b.customerId === customer.id).map((b): PortalConsignment => ({
      id: b.id, title: b.title, type: b.type, bookingNo: b.bookingNo, pickupLocation: b.pickupLocation, deliveryLocation: b.deliveryLocation,
      dueAt: b.dueAt, jobs: b.containers.map((c) => toJob(s.jobs[c.jobId]!)),
    }));
    return id ? { consignment: list.find((c) => c.id === id) ?? deny(404, "not_found", "Consignment not found.") } : { consignments: list };
  }

  if (root === "invoices") {
    if (ask.as && !can(s.me.role, "viewInvoices")) return deny(403, "forbidden", "You don’t have access to invoices.");
    const list = s.invoices.filter((i) => i.customerId === customer.id && (i.status === "sent" || i.status === "paid")).map((i): PortalInvoice => ({
      id: i.id, status: i.status, customerName: i.customerName, customerAttn: i.customerAttn, customerAddress: i.customerAddress, billToEmail: i.billToEmail,
      jobId: i.jobId, jobType: i.jobType, containerNo: i.containerNo, route: i.route, deliveredAt: i.deliveredAt, issueDate: i.issueDate, dueDate: i.dueDate,
      termsDays: i.termsDays, description: i.description, qty: i.qty, amount: i.amount, note: i.note, paidAt: i.paidAt, paidMethod: i.paidMethod,
    }));
    return id ? { invoice: list.find((i) => i.id === id) ?? deny(404, "not_found", "Invoice not found.") } : { invoices: list };
  }
  return deny(404, "not_found", "Not found.");
}

const passwordOf = async (s: State, email: string) => s.portalLogins[email.toLowerCase()]?.hash ?? (await sha(DEMO_PASSWORD));

async function choose(s: State, email: string, password: string) {
  if (password.length < 10 || !/\d/.test(password)) deny(422, "weak_password", "Use at least 10 characters, with a number.");
  s.portalLogins[email.toLowerCase()] = { hash: await sha(password), failed: 0, lockedUntil: null };
}

async function auth(s: State, action: string, { body = {}, token }: Ask, tools: Tools): Promise<unknown> {
  if (action === "logout") return null;
  const email = String(body.email ?? "").trim().toLowerCase();
  const customerOf = (e: string) => s.customers.find((c) => c.email?.toLowerCase() === e);

  if (action === "login") {
    const login = (s.portalLogins[email] ??= { hash: null, failed: 0, lockedUntil: null });
    if (login.lockedUntil && Date.parse(login.lockedUntil) > Date.now()) return deny(423, "locked", "Too many attempts.", { lockedUntil: login.lockedUntil });
    const customer = customerOf(email);
    const x = customer && s.customerExtras[customer.id];
    const known = x && x.portalStatus !== "none" && x.portalStatus !== undefined;
    if (!known || (await sha(String(body.password))) !== (login.hash ?? (await sha(DEMO_PASSWORD)))) {
      if (login.lockedUntil) Object.assign(login, { failed: 0, lockedUntil: null });
      login.failed++;
      if (login.failed >= TRIES) {
        login.lockedUntil = new Date(Date.now() + LOCK_MIN * MIN).toISOString();
        return deny(423, "locked", "Too many attempts.", { lockedUntil: login.lockedUntil });
      }
      return deny(401, "invalid_credentials", "Email or password is incorrect.", { attemptsLeft: TRIES - login.failed });
    }
    if (x.portalStatus === "disabled") return deny(403, "disabled", "This login is switched off.");
    Object.assign(login, { failed: 0, lockedUntil: null });
    if (x.portalStatus === "invited") x.mustSetPassword = true;
    x.portalLastSignInAt = now();
    return { token: `demo:${email}` };
  }

  if (action === "forgot") {
    if (customerOf(email)) {
      const t = crypto.randomUUID();
      s.portalResets[t] = { email, until: Date.now() + 60 * MIN };
      console.info(`Demo reset link: ${window.location.origin}/portal/reset/?token=${t}`);
    }
    return { ok: true };
  }

  if (action === "reset") {
    const t = s.portalResets[String(body.token)];
    if (!t || t.until < Date.now()) return deny(410, "link_expired", "This link has expired or was already used.");
    await choose(s, t.email, String(body.password));
    delete s.portalResets[String(body.token)];
    const c = customerOf(t.email);
    if (c) settle(s, c.id);
    return { ok: true };
  }

  if (action === "set-password") {
    const customer = customerOf(token?.replace(/^demo:/, "") ?? "") ?? deny(401, "unauthorized", "Please sign in again.");
    await choose(s, customer.email!, String(body.password));
    settle(s, customer.id);
    return answerPortal(s, { path: "/settings", method: "GET", body: {}, token }, tools);
  }
  return deny(404, "not_found", "Not found.");
}

function settle(s: State, customerId: string) {
  const x = s.customerExtras[customerId]!;
  Object.assign(x, { mustSetPassword: false, passwordChangedAt: now(), portalStatus: x.portalStatus === "invited" ? "active" : x.portalStatus });
}

const stepOf = (s: State, j: DemoJob): Step => s.steps[j.id] ?? (j.step as Step | undefined) ?? "pickup";
const isDelivered = (j: DemoJob) => j.status === "awaiting_approval" || j.status === "done";

const statusOf = (s: State, j: DemoJob): PortalJobStatus =>
  isDelivered(j) ? "delivered" : j.status !== "in_progress" ? "scheduled" : { pretrip: "at_pickup" as const, pickup: "at_pickup" as const, load: "loading" as const, delivery: "in_transit" as const }[stepOf(s, j)];

function portalJob(s: State, j: DemoJob, p: LivePosition | undefined, tools: Tools): PortalJob {
  const b = s.batches.find((x) => x.containers.some((c) => c.jobId === j.id));
  const c = b?.containers.find((x) => x.jobId === j.id);
  const status = statusOf(s, j);
  const moving = status !== "scheduled" && status !== "delivered";
  return {
    id: j.id, type: j.type, status, containerNo: j.containerNo && j.containerNo !== "—" ? j.containerNo : "", sealNo: j.sealNo ?? null, bookingNo: b?.bookingNo ?? null,
    pickupLocation: j.pickupLocation, deliveryLocation: j.deliveryLocation,
    consignment: b && c ? { id: b.id, seq: c.seq, total: b.containers.length } : null,
    scheduledFor: j.dueAt, deliveredAt: isDelivered(j) ? (tools.trail(j, stepOf(s, j)).stages.at(-1)?.at ?? j.dueAt) : null,
    position: moving && p ? { lat: p.lat, lng: p.lng, at: p.at, stale: p.stale, etaAt: p.etaAt, distanceMi: p.distanceMi, destination: p.destination } : null,
  };
}

function detail(s: State, j: DemoJob, base: PortalJob, p: LivePosition | undefined, email: string, tools: Tools): PortalJobDetail {
  const steps = stepOrder(j.type);
  const marks = tools.trail(j, stepOf(s, j)).stages;
  const at = (label: string) => marks.find((m) => m.label.startsWith(label))?.at ?? null;
  const times = { pretrip: at("Pre-trip"), pickup: at("Pickup"), load: at("Load"), delivery: at("Delivery") };
  const reached = isDelivered(j) ? steps.length : j.status === "in_progress" ? steps.indexOf(stepOf(s, j)) : 0;
  const size = s.batches.flatMap((b) => b.containers).find((c) => c.jobId === j.id)?.size;
  return {
    ...base,
    containerSize: size ?? null,
    stages: steps.map((step, i) => ({ step, at: i < reached ? times[step] : null })),
    photos: steps.flatMap((step, i) =>
      step === "pretrip" ? [] : slotLabels(j.type, step).map((label) => ({ step, label: label.replace(/^\d+ · /, ""), url: i < reached ? tools.photo : null }))),
    path: base.position && p ? p.path : [],
    invoiceId: s.invoices.find((i) => i.jobId === j.id && (i.status === "sent" || i.status === "paid"))?.id ?? null,
    completionEmail: base.deliveredAt ? { to: email, at: base.deliveredAt } : null,
  };
}
