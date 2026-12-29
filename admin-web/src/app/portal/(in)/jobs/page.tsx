"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Briefcase, Download, SearchX } from "lucide-react";
import { Button } from "@/components/Button";
import { DataTable, type Column } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { ChipSelect, FilterBar } from "@/components/FilterBar";
import { JobTypeChip } from "@/components/JobTypeChip";
import { LoadError } from "@/components/LoadError";
import { Pager } from "@/components/Pager";
import { Age, jobHref, place, PortalPill, useLive } from "@/components/portal/bits";
import { PortalTopbar } from "@/components/portal/PortalShell";
import { Skeleton } from "@/components/Skeleton";
import { Toast } from "@/components/Toast";
import type { PortalJob } from "@/data/contracts/portal";
import { addDays, clock, dayTime, weekday, ymd } from "@/data/repos/format";
import { portalRepo } from "@/data/repos/portal";
import { containerLabel } from "@/lib/jobLabel";
import { downloadCsv } from "@/lib/csv";
import { countJobs, isStale, PORTAL_STATUS } from "@/lib/portal";

const PAGE_SIZE = 10;
const ALL = { value: "all", label: "All" };
const STATUS = [ALL, ...Object.entries(PORTAL_STATUS).map(([value, { label }]) => ({ value, label }))];
const TYPE = [ALL, { value: "import", label: "Import" }, { value: "export", label: "Export" }];
const PERIOD = [{ value: "all", label: "Any time" }, { value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" }];
const ORDER = { in_transit: 0, loading: 1, at_pickup: 2, scheduled: 3, delivered: 4 };

const when = (j: PortalJob, now: number) =>
  j.status === "delivered" ? dayTime(j.deliveredAt)
  : j.status === "scheduled" ? weekday(j.scheduledFor)
  : j.position?.etaAt && !isStale(j.position, now) ? `ETA ${clock(j.position.etaAt)}` : "—";

export default function PortalJobs() {
  const router = useRouter();
  const { data: all, error, reload, now } = useLive(portalRepo.jobs);
  const [f, setF] = useState({ q: useSearchParams().get("q") ?? "", status: "all", type: "all", cn: "all", period: "all" });
  const [page, setPage] = useState(1);
  const set = (key: keyof typeof f) => (value: string) => {
    setF((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const q = f.q.trim().toLowerCase();
  const since = f.period === "all" ? "" : addDays(ymd(), -Number(f.period));
  const rows = (all ?? [])
    .filter((j) =>
      (f.status === "all" || j.status === f.status) && (f.type === "all" || j.type === f.type) && (f.cn === "all" || j.consignment?.id === f.cn) &&
      (j.deliveredAt ?? j.scheduledFor ?? "") >= since &&
      (!q || `${j.containerNo} ${j.id} ${j.bookingNo ?? ""} ${j.consignment?.id ?? ""}`.toLowerCase().includes(q)))
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] ||
      (a.status === "delivered" ? (b.deliveredAt ?? "").localeCompare(a.deliveredAt ?? "") : (a.scheduledFor ?? "").localeCompare(b.scheduledFor ?? "")));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const n = countJobs(all ?? []);
  const cns = [...new Set((all ?? []).flatMap((j) => j.consignment?.id ?? []))].sort();

  const columns: Column<PortalJob>[] = [
    { key: "c", header: "Container · job", render: (j) => <><span className="t-strong">{containerLabel(j.containerNo)}</span><div className="t-id">#{j.id}</div></> },
    { key: "t", header: "Type", render: (j) => <JobTypeChip type={j.type} /> },
    { key: "r", header: "Route", render: (j) => <div className="t-sub" style={{ whiteSpace: "normal", minWidth: 150 }}>{place(j.pickupLocation)} → {place(j.deliveryLocation)}</div> },
    { key: "cn", header: "Consignment", render: (j) => <span className="t-sub">{j.consignment?.id ?? "—"}</span> },
    { key: "s", header: "Status", render: (j) => <PortalPill job={j} /> },
    { key: "e", header: "ETA / delivered", render: (j) => when(j, now) },
    { key: "l", header: "Location", render: (j) => (j.position ? <Age position={j.position} now={now} /> : <span className="t-sub">—</span>) },
  ];

  const exportCsv = () =>
    downloadCsv("a3tranz-jobs.csv", [
      ["Job", "Container", "Type", "Pickup", "Delivery", "Consignment", "Booking", "Seal", "Status", "Scheduled", "Delivered"],
      ...rows.map((j) => [j.id, j.containerNo, j.type, j.pickupLocation, j.deliveryLocation, j.consignment?.id ?? "", j.bookingNo ?? "", j.sealNo ?? "", PORTAL_STATUS[j.status].label, j.scheduledFor ?? "", j.deliveredAt ?? ""]),
    ]);

  return (
    <>
      <PortalTopbar title="Jobs" search={{ value: f.q, onChange: set("q") }} />
      <div className="content">
        <div className="page-head">
          <div><h1>Jobs</h1><div className="sub">{all ? `${all.length} jobs · ${n.moving} in progress · ${n.scheduled} scheduled` : "Loading your jobs…"}</div></div>
          <div style={{ marginLeft: "auto" }}><Button variant="secondary" disabled={!rows.length} style={rows.length ? undefined : { opacity: 0.5 }} onClick={exportCsv}><Download />Export CSV</Button></div>
        </div>
        {error && !all ? <LoadError what="your jobs" error={error} onRetry={reload} /> : !all ? <Skeleton height={420} /> : all.length === 0 ? (
          <div className="card"><EmptyState icon={<Briefcase />} title="No jobs yet" description="A job appears here as soon as A 3 Transport books it for you." /></div>
        ) : (
          <>
            <FilterBar searchPlaceholder="Container, job or booking no." searchValue={f.q} onSearchChange={set("q")}>
              <ChipSelect label="Status" value={f.status} onChange={set("status")} options={STATUS} active={f.status !== "all"} />
              <ChipSelect label="Type" value={f.type} onChange={set("type")} options={TYPE} active={f.type !== "all"} />
              <ChipSelect label="Consignment" value={f.cn} onChange={set("cn")} options={[ALL, ...cns.map((value) => ({ value, label: value }))]} active={f.cn !== "all"} />
              <ChipSelect label="Date" value={f.period} onChange={set("period")} options={PERIOD} active={f.period !== "all"} />
            </FilterBar>
            <div className="card">
              {rows.length === 0 ? <EmptyState icon={<SearchX />} title="No jobs match" description="Try a different search or clear a filter." /> : (
                <>
                  <DataTable className="cntable" columns={columns} rows={rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)} rowKey={(j) => j.id} onRowClick={(j) => router.push(jobHref(j.id))} />
                  <Pager page={current} totalPages={pages} onChange={setPage} rangeLabel={`Showing ${(current - 1) * PAGE_SIZE + 1}–${Math.min(current * PAGE_SIZE, rows.length)} of ${rows.length}`} />
                </>
              )}
            </div>
            <div style={{ marginTop: 18 }}><Toast tone="info"><span>Location shows only while a truck is running your job. Delivered jobs keep every photo, ticket and number.</span></Toast></div>
          </>
        )}
      </div>
    </>
  );
}
