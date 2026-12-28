import {
  can,
  checkContainers,
  containerCheckDigit,
  slotLabels,
  stepOrder,
  type ContainerEntry,
} from "@a3/domain";
import { legTotal } from "@/lib/consignment";
import type {
  Consignment,
  ConsignmentContainer,
  ConsignmentDetails,
  ConsignmentDraft,
  ContainerAssignment,
  LegAmounts,
  LegDrivers,
} from "@/data/contracts/consignments";
import type { ChatGroup, GroupDraft, GroupMember, GroupPerson } from "@/data/contracts/groups";
import type { Invoice, InvoiceFields, Payment } from "@/data/contracts/invoices";
import type { JobStatus, JobStep, JobType, TimelineEvent } from "@/data/contracts/jobs";
import type { LatLng, LivePosition, Trail } from "@/data/contracts/tracking";
import type { AuthUser, Role } from "@/data/contracts/auth";
import { ApiError, type ApiInit } from "@/data/repos/api";
import { addDays, shortName, ymd } from "@/data/repos/format";
import type { ApiMessage } from "@/data/repos/chat";

/**
 * Stand-in for the CR-02 backend, used only with NEXT_PUBLIC_V2_DEMO=1.
 * Anything it does not answer goes to the real API. State lives in this tab's sessionStorage.
 */

type Real = <T>(path: string, init?: ApiInit) => Promise<T>;
type Extras = Record<string, unknown>;
type Step = JobStep;

interface DemoJob {
  id: string;
  title: string;
  type: JobType;
  customerId: string;
  driverId: string | null;
  status: JobStatus;
  priority: string;
  price: number | null;
  legs: { kind: string; driverId: string | null; amount: number }[];
  containerNo: string | null;
  sealNo: string | null;
  truckId: string | null;
  chassisId: string | null;
  pickupLocation: string;
  deliveryLocation: string;
  mapQuery?: string | null;
  assignedAt: string | null;
  dueAt: string | null;
  timeline?: TimelineEvent[];
  [extra: string]: unknown;
}

type Batch = Omit<Consignment, "containers"> & {
  containers: Pick<ConsignmentContainer, "jobId" | "seq" | "size">[];
};

interface State {
  nextJob: number;
  nextInvoice: number;
  nextId: number;
  me: AuthUser;
  batches: Batch[];
  jobs: Record<string, DemoJob>;
  steps: Record<string, Step>;
  jobExtras: Record<string, Extras>;
  customerExtras: Record<string, Extras>;
  invoices: Invoice[];
  groups: ChatGroup[];
  groupMessages: Record<string, (ApiMessage & { authorId: string })[]>;
  people: GroupPerson[];
}

const KEY = "a3.v2-demo";
const MIN = 60_000;
const ISO = (ms: number) => new Date(ms).toISOString();
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

// Barbours Cut → I-10 → Clay St, Houston.
const ROUTE: LatLng[] = [
  [29.6826, -94.9985], [29.691, -95.021], [29.7055, -95.0375], [29.729, -95.052], [29.7575, -95.066],
  [29.772, -95.092], [29.771, -95.13], [29.7735, -95.172], [29.7725, -95.216], [29.7755, -95.258],
  [29.7735, -95.298], [29.766, -95.327], [29.7535, -95.341], [29.7455, -95.3495],
].map(([lat, lng]) => ({ lat: lat!, lng: lng! }));

const along = (t: number): LatLng => {
  const x = Math.min(1, Math.max(0, t)) * (ROUTE.length - 1);
  const i = Math.min(ROUTE.length - 2, Math.floor(x));
  const a = ROUTE[i]!;
  const b = ROUTE[i + 1]!;
  return { lat: a.lat + (b.lat - a.lat) * (x - i), lng: a.lng + (b.lng - a.lng) * (x - i) };
};

const containerNo = (serial: number) => {
  const body = `MSCU-${String(serial).padStart(6, "0")}`;
  return `${body}-${containerCheckDigit(body)}`;
};

const fail = (status: number, message: string): never => {
  throw new ApiError(status, "demo", message);
};

let state: State | null = null;
let seeding: Promise<State> | null = null;

const save = () => sessionStorage.setItem(KEY, JSON.stringify(state));

async function load(real: Real): Promise<State> {
  if (state) return state;
  const stored = sessionStorage.getItem(KEY);
  if (stored) return (state = JSON.parse(stored) as State);
  seeding ??= seed(real).then((s) => {
    state = s;
    save();
    return s;
  }).finally(() => {
    seeding = null;
  });
  return seeding;
}

async function seed(real: Real): Promise<State> {
  const [{ user }, { customers }, { drivers }, { units }, { jobs }] = await Promise.all([
    real<{ user: AuthUser }>("/auth/me"),
    real<{ customers: { id: string; name: string; email: string }[] }>("/customers"),
    real<{ drivers: { id: string; name: string; initials: string; active: boolean }[] }>("/drivers"),
    real<{ units: { id: string; kind: string; outOfService: boolean }[] }>("/fleet"),
    real<{ jobs: DemoJob[] }>("/jobs"),
  ]);
  const crew = drivers.filter((d) => d.active);
  const trucks = units.filter((u) => u.kind === "truck" && !u.outOfService);
  const chassis = units.filter((u) => u.kind === "chassis" && !u.outOfService);
  const cust = (i: number) => customers[i % Math.max(1, customers.length)]?.id ?? "";
  const highest = Math.max(0, ...jobs.map((j) => Number(/(\d+)$/.exec(j.id)?.[1] ?? 0)));

  const s: State = {
    nextJob: highest + 1,
    nextInvoice: 1044,
    nextId: 1,
    me: user,
    batches: [],
    jobs: {},
    steps: {},
    jobExtras: {},
    customerExtras: {},
    invoices: [],
    groups: [],
    groupMessages: {},
    people: [
      ...drivers.map((d) => ({ id: d.id, name: d.name, initials: d.initials, role: "driver" as Role })),
      { id: user.id, name: user.name, initials: user.initials, role: user.role },
      ...(user.id === "demo-paul" ? [] : [{ id: "demo-paul", name: "Paul Vega", initials: "PV", role: "dispatcher" as Role }]),
      { id: "demo-elena", name: "Elena Novak", initials: "EN", role: "assistant_manager" as Role },
    ],
  };
  const now = Date.now();
  const today = ymd();

  const batch = (
    n: number,
    d: Partial<ConsignmentDraft> & { title: string; customerId: string },
    plan: [JobStatus, Step][],
    created: number,
  ) => {
    const draft: ConsignmentDraft = {
      type: "import", description: "", bookingNo: `BKG-${71000 + n * 7}`, customerRef: "",
      pickupLocation: "Barbours Cut Terminal B, La Porte, TX", deliveryLocation: "4200 Clay St, Houston, TX 77023",
      mapQuery: "29.7455,-95.3495", startAt: addDays(today, created), dueAt: `${addDays(today, created + 5)}T14:00:00`,
      priority: "med", rate: 120, legs: { pickup: 40, loading: 40, delivery: 40 }, customerRate: 175,
      notifyCustomer: true, ...d,
      containers: plan.map((_, i) => ({ containerNo: containerNo(440912 + n * 1000 + i * 37), size: "40HC" })),
    };
    const made = createBatch(s, draft, `CN-${String(n).padStart(4, "0")}`, ISO(now + created * 86_400_000));
    plan.forEach(([status, step], i) => {
      const job = s.jobs[made.containers[i]!.jobId]!;
      s.steps[job.id] = step;
      job.status = status;
      if (crew.length && !(status === "pending" && step === "delivery")) {
        const d2 = crew[i % crew.length]!;
        put(s, job, d2.id, trucks[i % Math.max(1, trucks.length)]?.id ?? null, chassis[i % Math.max(1, chassis.length)]?.id ?? null);
      } else {
        s.steps[job.id] = "pretrip";
      }
      if (status === "done") invoiceFor(s, job, customers.find((c) => c.id === job.customerId), created + 2);
    });
    return made;
  };

  customers.forEach((c, i) => {
    const portalStatus = (["active", "active", "invited", "disabled"] as const)[i % 4];
    s.customerExtras[c.id] = {
      portalStatus, portalInvitedAt: ISO(now - 60 * 86_400_000), portalInvitedBy: user.name,
      portalLastSignInAt: portalStatus === "active" ? ISO(now - 3 * 3_600_000) : null,
      paymentTermsDays: 30, billingEmail: c.email?.replace(/^[^@]+/, "billing") ?? "",
      address: "4200 Clay St, Houston, TX 77023", contactTitle: "Operations Manager",
    };
  });

  const none: [JobStatus, Step] = ["pending", "delivery"];
  const done: [JobStatus, Step] = ["done", "delivery"];
  batch(24, { title: "Bayport import — Navigation Blvd", customerId: cust(2), customerRate: 95 }, Array(5).fill(done), -40);
  batch(31, { title: "Terminal B import — Clay St DC", customerId: cust(0) }, [
    done, done, ["pending", "pretrip"], done, ["awaiting_approval", "delivery"], ["awaiting_approval", "delivery"],
    ["in_progress", "pickup"], ["in_progress", "delivery"], ["in_progress", "delivery"], ["pending", "pretrip"], none, none,
  ], -3);
  batch(34, {
    title: "Export run — Bayou yard to Barbours Cut", type: "export", customerId: cust(1), customerRate: null,
    pickupLocation: "Bayou Freight yard, 7700 Wallisville Rd", deliveryLocation: "Barbours Cut Terminal, La Porte, TX",
    rate: 95, legs: { pickup: 30, loading: 30, delivery: 35 },
  }, Array(10).fill(none), 2);

  const oldestFirst = [...s.invoices].reverse();
  const [i1, i2, i3] = oldestFirst;
  if (i1) Object.assign(i1, { status: "paid", sentAt: ISO(now - 36 * 86_400_000), sentBy: user.name, paidAt: addDays(today, -4), paidBy: user.name, paidMethod: "ach", paidReference: "ACH-55120" });
  if (i2) Object.assign(i2, { status: "sent", sentAt: ISO(now - 36 * 86_400_000), sentBy: user.name });
  if (i3) Object.assign(i3, { status: "sent", sentAt: ISO(now - 2 * 86_400_000), sentBy: user.name, dueDate: addDays(today, 12) });
  const last = s.invoices[0];
  if (last) Object.assign(last, { amount: null, customerRate: null });

  const members = s.people.slice(0, 5).concat(s.people.filter((p) => p.role !== "driver").slice(0, 2));
  const uniq = [...new Map(members.map((m) => [m.id, m])).values()];
  const group = makeGroup(s, { name: "Port runners — Barbours Cut", description: "Drivers on Barbours Cut pickups this week", memberIds: uniq.map((m) => m.id) }, now - 8 * 86_400_000);
  const say = (who: GroupPerson | undefined, body: string, agoMin: number) =>
    who && post(s, group, who, body, now - agoMin * MIN);
  const person = (pid?: string) => s.people.find((p) => p.id === pid);
  const boss = person("demo-paul") ?? person("demo-elena");
  say(boss, "Heads up: Terminal B gate 4 is closed until 11 AM. Use gate 2 for pickups this morning.", 240);
  say(person(crew[0]?.id), "Thanks. Gate 2 line is about 20 trucks deep right now.", 221);
  say(s.people.find((p) => p.id === user.id), "If you can’t get a 40’ chassis, message me before you leave the yard and I’ll swap your job.", 200);
  say(person((crew[1] ?? crew[0])?.id), "Gate 4 is open again, line is short.", 6);
  group.unread = 1;
  return s;
}

const stageLabel = (s: State, job: DemoJob): string => {
  const step = s.steps[job.id] ?? "pretrip";
  if (!job.driverId) return "No driver yet";
  if (job.status === "done") return "Closed · approved";
  if (step === "pretrip") return "Pre-trip not started";
  const total = slotLabels(job.type, step).length;
  const label = { pickup: "Pickup", load: "Load", delivery: "Delivery" }[step];
  return `${label} · ${job.status === "awaiting_approval" ? total : 0} of ${total} photos`;
};

const view = (s: State, b: Batch): Consignment => ({
  ...b,
  containers: b.containers.map((c) => {
    const j = s.jobs[c.jobId]!;
    return {
      ...c, containerNo: j.containerNo ?? "", driverId: j.driverId, truckId: j.truckId, chassisId: j.chassisId,
      driverIds: [...new Set(j.legs.flatMap((l) => l.driverId ?? []))],
      status: j.status, stage: stageLabel(s, j), price: j.price ?? 0, legs: Object.fromEntries(j.legs.map((l) => [l.kind, l.amount])) as unknown as LegAmounts, live: j.status === "in_progress",
    };
  }),
});

function log(b: Batch, title: string, meta: string, tone: TimelineEvent["tone"], at = Date.now()) {
  b.activity.unshift({ id: `${b.id}-${b.activity.length}`, title, meta, at: ISO(at), tone });
}

function addJobs(s: State, b: Batch, entries: ContainerEntry[]) {
  for (const e of entries) {
    const id = `A3-${String(s.nextJob++).padStart(4, "0")}`;
    s.jobs[id] = {
      id, title: b.title, type: b.type, customerId: b.customerId, driverId: null, status: "pending",
      priority: b.priority === "med" ? "medium" : b.priority, price: b.rate,
      legs: (["pickup", "loading", "delivery"] as const).map((kind) => ({ kind, driverId: null, amount: b.legs[kind] })),
      containerNo: e.containerNo, sealNo: null, truckId: null, chassisId: null,
      pickupLocation: b.pickupLocation, deliveryLocation: b.deliveryLocation, mapQuery: null,
      assignedAt: b.startAt, dueAt: b.dueAt, timeline: [], customerRate: b.customerRate, emailOnStart: true,
    };
    s.steps[id] = "pretrip";
    b.containers.push({ jobId: id, seq: b.containers.length + 1, size: e.size });
  }
}

const openContainers = (s: State) =>
  new Set(Object.values(s.jobs).filter((j) => j.status !== "done").map((j) => j.containerNo ?? ""));

function validated(s: State, entries: ContainerEntry[]): ContainerEntry[] {
  const rows = checkContainers(entries, openContainers(s));
  const bad = rows.find((r) => r.error);
  if (!rows.length) fail(422, "Add at least one container.");
  if (bad) fail(422, `Row ${bad.row}: ${bad.error}`);
  return rows;
}

function createBatch(s: State, d: ConsignmentDraft, id: string, createdAt: string): Batch {
  const { containers, notifyCustomer, mapQuery, ...rest } = d;
  void notifyCustomer;
  void mapQuery;
  const b: Batch = { ...rest, id, createdAt, containers: [], activity: [] };
  addJobs(s, b, containers);
  log(b, `Consignment created · ${containers.length} jobs generated`, s.me.name, "pending", Date.parse(createdAt));
  s.batches.unshift(b);
  return b;
}

function put(s: State, job: DemoJob, driver: string | LegDrivers, truckId: string | null, chassisId: string | null) {
  const legs = job.legs.map((l) => ({ ...l, driverId: typeof driver === "string" ? driver : driver[l.kind as keyof LegDrivers] }));
  Object.assign(job, { driverId: legs[0]?.driverId ?? null, truckId, chassisId, legs });
}

function invoiceFor(s: State, job: DemoJob, customer: { id: string; name: string } | undefined, day = 0): Invoice {
  const existing = s.invoices.find((i) => i.jobId === job.id && i.status !== "void");
  if (existing) return existing;
  const x = s.customerExtras[job.customerId] ?? {};
  const issueDate = addDays(ymd(), day);
  const termsDays = Number(x.paymentTermsDays ?? 30);
  const route = `${job.pickupLocation} → ${job.deliveryLocation}`;
  const inv: Invoice = {
    id: `INV-${s.nextInvoice++}`, status: "draft", customerId: job.customerId, customerName: customer?.name ?? job.customerId,
    customerAttn: "Operations", customerAddress: String(x.address ?? "4200 Clay St, Houston, TX 77023"),
    jobId: job.id, jobType: job.type, containerNo: job.containerNo ?? "",
    consignmentId: s.batches.find((b) => b.containers.some((c) => c.jobId === job.id))?.id ?? null,
    route, deliveredAt: `${issueDate}T15:00:00`, customerRate: (job.customerRate as number | null) ?? null,
    driverPay: job.price ?? 0, createdAt: ISO(Date.now() + day * 86_400_000), createdBy: s.me.name,
    sentAt: null, sentBy: null, editedAfterSent: false, paidAt: null, paidBy: null, paidMethod: null, paidReference: null,
    voidedAt: null, voidReason: null, issueDate, dueDate: addDays(issueDate, termsDays), termsDays,
    billToEmail: String(x.billingEmail ?? ""), qty: 1, amount: (job.customerRate as number | null) ?? null, note: "",
    description: `Drayage — ${job.type === "import" ? "Import" : "Export"} · ${route}${job.containerNo ? ` · ${job.containerNo}` : ""}`,
  };
  s.invoices.unshift(inv);
  return inv;
}

function makeGroup(s: State, d: GroupDraft, at = Date.now()): ChatGroup {
  const ids = [...new Set([s.me.id, ...d.memberIds])];
  const members = ids.flatMap((id): GroupMember[] => {
    const p = s.people.find((x) => x.id === id);
    return p ? [{ ...p, addedBy: null, addedAt: ISO(at) }] : [];
  });
  const g: ChatGroup = {
    id: `GRP-${s.nextId++}`, name: d.name.trim(), description: d.description.trim(), createdById: s.me.id,
    createdAt: ISO(at), members, unread: 0, preview: "No messages yet", lastAt: ISO(at),
  };
  s.groups.unshift(g);
  s.groupMessages[g.id] = [];
  system(s, g, `${shortName(s.me.name)} created the group`, at);
  return g;
}

const blank = { attachmentUri: null, attachmentName: null, attachmentType: null };

function system(s: State, g: ChatGroup, body: string, at = Date.now()) {
  s.groupMessages[g.id]!.push({ id: `GM-${s.nextId++}`, from: "them", body, at: ISO(at), ...blank, system: true, authorId: "" });
}

function post(s: State, g: ChatGroup, who: GroupPerson, body: string, at = Date.now()) {
  const mine = who.id === s.me.id;
  s.groupMessages[g.id]!.push({
    id: `GM-${s.nextId++}`, from: mine ? "me" : "them", body, at: ISO(at), ...blank, authorId: who.id,
    author: { name: who.name, initials: who.initials, office: who.role !== "driver" },
    ...(mine ? { seenBy: at > Date.now() - MIN ? 0 : g.members.length - 1 } : {}),
  });
  g.preview = `${mine ? "You" : shortName(who.name)}: ${body}`;
  g.lastAt = ISO(at);
}

function live(s: State): LivePosition[] {
  const moving = Object.values(s.jobs).filter((j) => j.status === "in_progress" && j.driverId);
  const drivers = new Set<string>();
  return moving.flatMap((j, i) => {
    if (drivers.has(j.driverId!)) return [];
    drivers.add(j.driverId!);
    const stale = i === 1;
    const t = stale ? 0.32 : 0.45 + i * 0.17 + ((Date.now() / 1000) % 900) / 9000;
    const steps = Array.from({ length: 24 }, (_, k) => along((t * k) / 23));
    return [{
      jobId: j.id, driverId: j.driverId!, truckId: j.truckId, chassisId: j.chassisId, ...along(t),
      speedMph: stale ? 0 : 38 + i * 4, at: ISO(Date.now() - (stale ? 7 * MIN : 8000 + i * 3000)), stale,
      since: ISO(Date.now() - (95 + i * 20) * MIN), etaAt: stale ? null : ISO(Date.now() + (1 - t) * 60 * MIN),
      distanceMi: stale ? null : Math.round((1 - t) * 270) / 10, path: steps,
      destination: { ...ROUTE.at(-1)!, label: j.deliveryLocation.split(",")[0]! }, portalViewsToday: 3 - i,
    }];
  });
}

function trail(job: DemoJob, step: Step | undefined): Trail {
  const empty = { complete: false, points: [], stages: [], stops: [], gaps: [] };
  if (job.status === "pending" || job.status === "blocked") return { reason: "not_started", ...empty };
  if (!job.consignment && job.status === "done") return { reason: "predates_tracking", ...empty };
  const complete = job.status === "awaiting_approval" || job.status === "done";
  const start = Math.min(Date.parse(job.dueAt ?? ISO(Date.now())) - 26 * 3_600_000, Date.now() - 200 * MIN);
  // minute → share of the route covered; flat parts are stops, a hole is lost signal
  const plan: [number, number][] = [[0, 0], [15, 0.05], [23, 0.05], [34, 0.12], [56, 0.12], [94, 0.97], [94.5, 1], [108, 1]];
  const end = complete ? 108 : step === "pickup" ? 34 : 80;
  const share = (m: number) => {
    const k = Math.max(1, plan.findIndex(([at]) => at >= m));
    const [m0, p0] = plan[k - 1]!;
    const [m1, p1] = plan[k]!;
    return p0 + ((p1 - p0) * (m - m0)) / (m1 - m0);
  };
  const points = [];
  for (let m = 0; m <= end; m += 0.5) {
    if (m > 70 && m < 76) continue;
    const moving = share(Math.min(108, m + 0.5)) > share(m);
    points.push({ ...along(share(m)), at: ISO(start + m * MIN), speedMph: moving ? (m > 56 ? 45 + Math.round(12 * Math.sin(m)) : 22) : 0 });
  }
  const at = (m: number) => ISO(start + m * MIN);
  const marks: [number, string][] = [[0, "Pre-trip passed"], [23, "Pickup confirmed"], ...(stepOrder(job.type).includes("load") ? [[56, "Load confirmed"] as [number, string]] : []), [108, "Delivery submitted"]];
  const stops: [number, number, string][] = [[15, 23, "Yard — loading bay"], [34, 56, "Terminal B — gate queue"], [94.5, 108, `${job.deliveryLocation.split(",")[0]} — receiving`]];
  return {
    reason: null, complete, points,
    stages: marks.filter(([m]) => m <= end).map(([m, label]) => ({ label, at: at(m) })),
    stops: stops.filter(([, to]) => to <= end).map(([from, to, label]) => ({ ...along(share(from)), label, from: at(from), to: at(to) })),
    gaps: end > 76 ? [{ from: at(70), to: at(76) }] : [],
  };
}

const PHOTO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="220"><rect width="300" height="220" fill="#E7EDF3"/><text x="150" y="115" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#5F6A87">Demo photo</text></svg>')}`;

const decorate = (s: State, job: DemoJob): DemoJob => {
  const b = s.batches.find((x) => x.containers.some((c) => c.jobId === job.id));
  const c = b?.containers.find((x) => x.jobId === job.id);
  const started = job.status !== "pending" && job.status !== "blocked";
  const own = s.jobs[job.id];
  const reached = own ? (["pretrip", "pickup", "load", "delivery"] as Step[]).indexOf(s.steps[job.id] ?? "pretrip") : 0;
  const complete = job.status === "awaiting_approval" || job.status === "done";
  return {
    ...job,
    ...(own
      ? {
          evidence: Object.fromEntries(
            (["pickup", "load", "delivery"] as const).filter((st) => stepOrder(job.type).includes(st)).map((st, i) => [
              st,
              slotLabels(job.type, st).map((label, index) => ({ index, label, hint: "", uri: complete || i + 1 < reached ? PHOTO : null })),
            ]),
          ),
        }
      : {}),
    ...s.jobExtras[job.id],
    consignment: b && c ? { id: b.id, seq: c.seq, total: b.containers.length } : null,
    portal: started ? { views: 7, lastViewedAt: ISO(Date.now() - 34 * MIN), liveFrom: ISO(Date.now() - 200 * MIN), liveTo: complete ? ISO(Date.now() - 92 * MIN) : null } : null,
  };
};

export async function demoApi<T>(path: string, init: ApiInit, real: Real): Promise<T> {
  if (path.startsWith("/auth/")) {
    if (path === "/auth/login" || path === "/auth/logout") {
      sessionStorage.removeItem(KEY);
      state = null;
    }
    return real<T>(path, init);
  }
  const s = await load(real);
  const result = await answer(s, path, init, real);
  if (result === undefined) return real<T>(path, init);
  if ((init.method ?? "GET") !== "GET") save();
  return clone(result) as T;
}

async function answer(s: State, path: string, init: ApiInit, real: Real): Promise<unknown> {
  const [pathname, query] = path.split("?") as [string, string | undefined];
  const [root, rawId, action, sub] = pathname.split("/").slice(1) as [string, string?, string?, string?];
  const id = rawId ? decodeURIComponent(rawId) : undefined;
  const method = init.method ?? "GET";
  const body = init.body as Record<string, unknown>;

  if (root === "jobs") {
    if (!id) {
      if (method === "GET") {
        const qs = new URLSearchParams(query);
        const cn = qs.get("consignment_id");
        const { jobs } = await real<{ jobs: DemoJob[] }>(path);
        const q = qs.get("q")?.toLowerCase();
        const mine = Object.values(s.jobs).reverse().filter((j) =>
          (!qs.get("status") || j.status === qs.get("status")) && (!qs.get("driverId") || j.driverId === qs.get("driverId")) &&
          (!qs.get("priority") || j.priority === qs.get("priority")) &&
          (!q || `${j.title} ${j.id} ${j.containerNo}`.toLowerCase().includes(q)));
        return { jobs: [...mine, ...jobs].map((j) => decorate(s, j)).filter((j) => !cn || (j.consignment as { id: string } | null)?.id === cn) };
      }
      const { job } = await real<{ job: DemoJob }>(path, init);
      s.jobExtras[job.id] = { customerRate: body.customerRate, emailOnStart: body.emailOnStart };
      return { job: decorate(s, job) };
    }
    const own = s.jobs[id];
    if (action === "trail") return { trail: trail(decorate(s, own ?? (await real<{ job: DemoJob }>(`/jobs/${rawId}`)).job), s.steps[id]) };
    if (own) {
      if (action === "notes") return { notes: [] };
      if (method === "PUT") {
        const { startDate, dueDate, notifyCustomer, ...rest } = body as Record<string, unknown> & { startDate: string; dueDate: string };
        void notifyCustomer;
        Object.assign(own, rest, { assignedAt: startDate, dueAt: dueDate });
        own.driverId = own.legs.find((l) => l.driverId)?.driverId ?? null;
      } else if (action === "approve") {
        own.status = "done";
        invoiceFor(s, own, (await real<{ customer: { id: string; name: string } }>(`/customers/${own.customerId}`)).customer);
        const b = s.batches.find((x) => x.containers.some((c) => c.jobId === id));
        if (b) log(b, `#${id} approved & closed`, s.me.name, "done");
      } else if (action === "send-back") {
        own.status = "in_progress";
      } else if (action) {
        fail(501, "Demo mode cannot do that on a consignment job yet.");
      }
      return { job: decorate(s, own) };
    }
    if (action === "notes") return undefined;
    const r = await real<{ job: DemoJob }>(path, init);
    if (method === "PUT") s.jobExtras[id] = { customerRate: body.customerRate, emailOnStart: body.emailOnStart };
    if (action === "approve") {
      invoiceFor(s, { ...r.job, ...s.jobExtras[id] }, (await real<{ customer: { id: string; name: string } }>(`/customers/${r.job.customerId}`)).customer);
    }
    return r?.job ? { job: decorate(s, r.job) } : r;
  }

  if (root === "customers") {
    if (method === "DELETE") return undefined;
    const merge = (c: { id: string }) => ({ ...c, ...s.customerExtras[c.id] });
    if (!id && method === "GET") {
      const r = await real<{ customers: { id: string }[] }>(path);
      return { customers: r.customers.map(merge) };
    }
    if (action === "portal") {
      const next = { invite: "invited", resend: "invited", "reset-password": null, disable: "disabled", enable: "active" }[sub ?? ""];
      const x = (s.customerExtras[id!] ??= {});
      if (next && !(sub === "resend" && x.portalStatus === "active")) x.portalStatus = next;
      if (sub === "invite" || sub === "resend") Object.assign(x, { portalInvitedAt: ISO(Date.now()), portalInvitedBy: s.me.name });
      return { customer: merge((await real<{ customer: { id: string } }>(`/customers/${rawId}`)).customer) };
    }
    const { customer } = await real<{ customer: { id: string } }>(path, init);
    if (body) {
      const x = (s.customerExtras[customer.id] ??= {});
      for (const k of ["contactTitle", "address", "deliveryNotes", "paymentTermsDays", "billingEmail"]) {
        if (body[k] !== undefined) x[k] = body[k];
      }
    }
    return { customer: merge(customer) };
  }

  if (root === "consignments") {
    if (!id) {
      if (method === "GET") return { consignments: s.batches.map((b) => view(s, b)) };
      const d = body as unknown as ConsignmentDraft;
      if (Math.abs(d.legs.pickup + d.legs.loading + d.legs.delivery - d.rate) > 0.001) fail(422, "The three legs must add up to the rate.");
      const n = Math.max(0, ...s.batches.map((b) => Number(b.id.slice(3)))) + 1;
      return { consignment: view(s, createBatch(s, { ...d, containers: validated(s, d.containers) }, `CN-${String(n).padStart(4, "0")}`, ISO(Date.now()))) };
    }
    const b = s.batches.find((x) => x.id === id) ?? fail(404, "Consignment not found.");
    if (method === "PATCH") {
      const d = body as unknown as ConsignmentDetails;
      Object.assign(b, d);
      for (const c of b.containers) {
        const j = s.jobs[c.jobId]!;
        if (j.status === "pending") Object.assign(j, { title: d.title, dueAt: d.dueAt, assignedAt: d.startAt, priority: d.priority === "med" ? "medium" : d.priority });
      }
    } else if (action === "containers") {
      const entries = validated(s, body.containers as ContainerEntry[]);
      addJobs(s, b, entries);
      log(b, `${entries.length} container${entries.length === 1 ? "" : "s"} added`, s.me.name, "pending");
    } else if (action === "assign") {
      const list = body.assignments as ContainerAssignment[];
      for (const a of list) {
        const job = s.jobs[a.jobId] ?? fail(404, "Job not found.");
        put(s, job, a.legDrivers, a.truckId, a.chassisId);
        const pay = a.legAmounts;
        if (pay) Object.assign(job, { price: legTotal(pay), legs: job.legs.map((l) => ({ ...l, amount: pay[l.kind as keyof LegAmounts] })) });
      }
      log(b, `${list.length} container${list.length === 1 ? "" : "s"} assigned`, s.me.name, "progress");
    }
    return { consignment: view(s, b) };
  }

  if (root === "tracking" && id === "live") return { positions: live(s) };

  if (root === "invoices") {
    if (!can(s.me.role, method === "GET" ? "viewInvoices" : "manageInvoices")) fail(403, "You don’t have access to invoices.");
    if (!id) return { invoices: s.invoices };
    const inv = s.invoices.find((x) => x.id === id) ?? fail(404, "Invoice not found.");
    if (method !== "GET" && (inv.status === "void" || (inv.status === "paid" && action !== "void"))) fail(409, "This invoice is locked.");
    if (method === "PATCH") Object.assign(inv, body as unknown as InvoiceFields, inv.status === "sent" ? { editedAfterSent: true } : {});
    else if (action && action !== "void" && inv.amount === null) fail(422, "Add an amount first.");
    else if (action === "mark-sent") Object.assign(inv, { status: "sent", sentAt: ISO(Date.now()), sentBy: s.me.name, editedAfterSent: false });
    else if (action === "mark-paid") {
      const p = body as unknown as Payment;
      Object.assign(inv, { status: "paid", paidAt: p.paidAt, paidMethod: p.method, paidReference: p.reference, paidBy: s.me.name });
    } else if (action === "void") Object.assign(inv, { status: "void", voidedAt: ISO(Date.now()), voidReason: body.reason });
    return { invoice: inv };
  }

  if (root === "groups") {
    if (id === "people") return { people: s.people };
    if (!id) return method === "GET" ? { groups: s.groups } : { group: makeGroup(s, body as unknown as GroupDraft) };
    const g = s.groups.find((x) => x.id === id) ?? fail(404, "Group not found.");
    const me = s.people.find((p) => p.id === s.me.id)!;
    if (action === "messages") {
      if (method === "GET") return { messages: s.groupMessages[g.id] };
      if (body.attachmentKey) fail(501, "Demo mode cannot send files.");
      post(s, g, me, String(body.body));
    } else if (action === "read") g.unread = 0;
    else if (action === "members" && method === "POST") {
      for (const p of s.people.filter((x) => (body.userIds as string[]).includes(x.id) && !g.members.some((m) => m.id === x.id))) {
        g.members.push({ ...p, addedBy: s.me.name, addedAt: ISO(Date.now()) });
        system(s, g, `${shortName(s.me.name)} added ${p.name}`);
      }
    } else if (action === "members") {
      const gone = g.members.find((m) => m.id === decodeURIComponent(sub ?? ""));
      g.members = g.members.filter((m) => m !== gone);
      if (gone) system(s, g, `${shortName(s.me.name)} removed ${gone.name}`);
    } else if (method === "PATCH") {
      g.name = String(body.name).trim();
      system(s, g, `${shortName(s.me.name)} renamed the group`);
    } else if (method === "DELETE") {
      s.groups = s.groups.filter((x) => x !== g);
      return null;
    }
    return { group: g };
  }
  return undefined;
}

