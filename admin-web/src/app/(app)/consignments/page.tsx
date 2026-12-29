"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Boxes, Download, Plus, SearchX } from "lucide-react";
import { Topbar } from "@/components/Topbar";
import { Button } from "@/components/Button";
import { ConsignmentBar } from "@/components/ConsignmentBar";
import { ConsignmentModal } from "@/components/ConsignmentModal";
import { DataTable, type Column } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { ChipSelect, FilterBar } from "@/components/FilterBar";
import { JobTypeChip } from "@/components/JobTypeChip";
import { LoadError } from "@/components/LoadError";
import { Money } from "@/components/Money";
import { Pager } from "@/components/Pager";
import { Skeleton } from "@/components/Skeleton";
import { StatusPill } from "@/components/StatusPill";
import { Toast } from "@/components/Toast";
import { consignmentsRepo } from "@/data/repos/consignments";
import { customersRepo } from "@/data/repos/customers";
import { dayTime, weekday } from "@/data/repos/format";
import type { Consignment } from "@/data/contracts/consignments";
import { consignmentStatus, consignmentValue, countBuckets } from "@/lib/consignment";
import { downloadCsv } from "@/lib/csv";
import { useLoad } from "@/lib/useLoad";

const PAGE_SIZE = 8;
const DAY = 86_400_000;
const STATUS = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "in_progress", label: "In progress" },
  { value: "awaiting_approval", label: "Awaiting approval" },
  { value: "done", label: "Done" },
  { value: "overdue", label: "Overdue" },
];
const TYPE = [{ value: "all", label: "All" }, { value: "import", label: "Import" }, { value: "export", label: "Export" }];
const DUE = [{ value: "all", label: "Any time" }, { value: "7", label: "Next 7 days" }, { value: "30", label: "Next 30 days" }];
const place = (s: string) => s.split(",")[0]!;

export default function ConsignmentsPage() {
  const router = useRouter();
  const { data, error, reload } = useLoad(() => Promise.all([consignmentsRepo.list(), customersRepo.list()]));
  const [now] = useState(() => Date.now());
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("all");
  const [customer, setCustomer] = useState("all");
  const [due, setDue] = useState("all");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);

  const all = data?.[0];
  const names = useMemo(() => new Map((data?.[1] ?? []).map((c) => [c.id, c.name])), [data]);
  const q = query.trim().toLowerCase();
  const rows = (all ?? []).filter((c) => {
    const left = Date.parse(c.dueAt) - now;
    return (
      (status === "all" || consignmentStatus(c) === status) &&
      (type === "all" || c.type === type) &&
      (customer === "all" || c.customerId === customer) &&
      (due === "all" || (left >= 0 && left <= Number(due) * DAY)) &&
      (!q || [c.id, c.title, c.bookingNo, names.get(c.customerId), ...c.containers.map((x) => x.containerNo)].join(" ").toLowerCase().includes(q))
    );
  });
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const overdue = (all ?? []).filter((c) => consignmentStatus(c) === "overdue").length;
  const total = (all ?? []).reduce((n, c) => n + c.containers.length, 0);
  const onFilter = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPage(1);
  };

  const columns: Column<Consignment>[] = [
    { key: "cn", header: "Consignment", render: (c) => <div style={{ whiteSpace: "normal", minWidth: 150 }}><span className="t-strong">{c.title}</span><div className="t-id">{c.id}</div></div> },
    { key: "customer", header: "Customer", render: (c) => <div className="t-sub" style={{ whiteSpace: "normal" }}>{names.get(c.customerId) ?? c.customerId}</div> },
    { key: "type", header: "Type", render: (c) => <JobTypeChip type={c.type} /> },
    { key: "route", header: "Route", render: (c) => <div style={{ font: "600 12px/1.5 var(--f)", whiteSpace: "normal", minWidth: 150 }}>{place(c.pickupLocation)} <ArrowRight aria-label="to" style={{ width: 13, height: 13, verticalAlign: -2 }} /> {place(c.deliveryLocation)}</div> },
    {
      key: "containers", header: "Jobs", render: (c) => {
        const n = countBuckets(c);
        return (
          <>
            <ConsignmentBar consignment={c} small />
            <div className="t-sub" style={{ marginTop: 6, whiteSpace: "normal" }}>{n.done} / {c.containers.length} closed{n.open ? ` · ${n.open} unassigned` : ""}</div>
          </>
        );
      },
    },
    { key: "status", header: "Status", render: (c) => <StatusPill status={consignmentStatus(c)} /> },
    { key: "value", header: "Value", render: (c) => <Money amount={consignmentValue(c)} /> },
    { key: "due", header: "Due by", render: (c) => <span style={consignmentStatus(c) === "overdue" ? { color: "var(--st-overdue-ink)" } : undefined}>{weekday(c.dueAt)}</span> },
  ];

  function exportCsv() {
    downloadCsv("a3tranz-consignments.csv", [
      ["Consignment", "Title", "Customer", "Type", "Booking no.", "Pickup", "Delivery", "Jobs", "Closed", "Unassigned", "Status", "Value", "Due by"],
      ...rows.map((c) => {
        const n = countBuckets(c);
        return [c.id, c.title, names.get(c.customerId) ?? c.customerId, c.type, c.bookingNo, c.pickupLocation, c.deliveryLocation, c.containers.length, n.done, n.open, consignmentStatus(c), consignmentValue(c).toFixed(2), dayTime(c.dueAt)];
      }),
    ]);
  }

  return (
    <>
      <Topbar title="Consignments" searchPlaceholder="Search consignments, containers…" searchValue={query} onSearchChange={onFilter(setQuery)} />
      <div className="content">
        <div className="page-head">
          <div>
            <h1>Consignments</h1>
            <div className="sub">
              {!all ? "Loading…" : all.length === 0 ? "No consignments yet" : `${all.length} consignment${all.length === 1 ? "" : "s"} · ${total} jobs · ${overdue} overdue`}
            </div>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
            <Button variant="secondary" onClick={exportCsv} disabled={!rows.length} style={rows.length ? undefined : { opacity: 0.5 }}>
              <Download />
              Export CSV
            </Button>
            <Button variant="amber" onClick={() => setCreating(true)}>
              <Plus />
              Create consignment
            </Button>
          </div>
        </div>

        {error && !all ? (
          <LoadError what="consignments" error={error} onRetry={reload} />
        ) : !all ? (
          <div className="card" style={{ padding: 20, display: "grid", gap: 18 }}>{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} height={28} />)}</div>
        ) : all.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<Boxes />}
              title="No consignments yet"
              description="Moving a batch of containers on one route? Create a consignment, say how many jobs it needs, and A3TRANZ creates them all, one per container."
              action={<Button variant="amber" style={{ marginTop: 16 }} onClick={() => setCreating(true)}><Plus />Create consignment</Button>}
            />
          </div>
        ) : (
          <>
            <FilterBar searchPlaceholder="Search by CN, customer or container no.…" searchValue={query} onSearchChange={onFilter(setQuery)}>
              <ChipSelect label="Status" value={status} onChange={onFilter(setStatus)} options={STATUS} active={status !== "all"} />
              <ChipSelect label="Type" value={type} onChange={onFilter(setType)} options={TYPE} active={type !== "all"} />
              <ChipSelect label="Customer" value={customer} onChange={onFilter(setCustomer)} options={[{ value: "all", label: "All" }, ...[...names].map(([value, label]) => ({ value, label }))]} active={customer !== "all"} />
              <ChipSelect label="Due" value={due} onChange={onFilter(setDue)} options={DUE} active={due !== "all"} />
            </FilterBar>
            <div className="card">
              {rows.length === 0 ? (
                <EmptyState icon={<SearchX />} title="No consignments match" description="Try a different search or clear a filter." />
              ) : (
                <>
                  <DataTable className="cntable" columns={columns} rows={rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)} rowKey={(c) => c.id} onRowClick={(c) => router.push(`/consignments/${c.id}`)} />
                  <Pager page={current} totalPages={pages} onChange={setPage} rangeLabel={`Showing ${(current - 1) * PAGE_SIZE + 1}–${Math.min(current * PAGE_SIZE, rows.length)} of ${rows.length}`} />
                </>
              )}
            </div>
            <div style={{ marginTop: 18 }}>
              <Toast tone="info"><span>A consignment is one move of many containers on one route. Each container runs as its own job, with its own driver, pre-trip and photos (6 for import, 9 for export).</span></Toast>
            </div>
          </>
        )}
      </div>
      {creating && <ConsignmentModal onClose={() => setCreating(false)} onSaved={(c) => router.push(`/consignments/${c.id}?created=1`)} />}
    </>
  );
}
