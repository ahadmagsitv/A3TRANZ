"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Boxes, SearchX } from "lucide-react";
import { DataTable, type Column } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { ChipSelect, FilterBar } from "@/components/FilterBar";
import { JobTypeChip } from "@/components/JobTypeChip";
import { LoadError } from "@/components/LoadError";
import { DeliveryBar, place, useLive } from "@/components/portal/bits";
import { PortalTopbar } from "@/components/portal/PortalShell";
import { Skeleton } from "@/components/Skeleton";
import type { PortalConsignment } from "@/data/contracts/portal";
import { weekday } from "@/data/repos/format";
import { portalRepo } from "@/data/repos/portal";
import { consignmentState, countJobs } from "@/lib/portal";

const options = (...labels: string[]) => ["All", ...labels].map((label) => ({ value: label, label }));
const STATUS = options("In progress", "Scheduled", "Delivered");
const TYPE = options("Import", "Export");

export default function PortalConsignments() {
  const router = useRouter();
  const { data: all, error, reload } = useLive(portalRepo.consignments);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [type, setType] = useState("All");

  const q = query.trim().toLowerCase();
  const rows = (all ?? []).filter((c) =>
    (status === "All" || consignmentState(c.jobs).label === status) && (type === "All" || c.type === type.toLowerCase()) &&
    (!q || `${c.id} ${c.title} ${c.bookingNo} ${c.jobs.map((j) => `${j.containerNo} ${j.id}`).join(" ")}`.toLowerCase().includes(q)));
  const running = (all ?? []).filter((c) => consignmentState(c.jobs).label === "In progress").length;

  const columns: Column<PortalConsignment>[] = [
    { key: "c", header: "Consignment", render: (c) => <div style={{ whiteSpace: "normal", minWidth: 180 }}><span className="t-strong">{c.title} · {c.jobs.length} container{c.jobs.length === 1 ? "" : "s"}</span><div className="t-id">{c.id}</div></div> },
    { key: "t", header: "Type", render: (c) => <JobTypeChip type={c.type} /> },
    { key: "r", header: "Route", render: (c) => <div className="t-sub" style={{ whiteSpace: "normal", minWidth: 150 }}>{place(c.pickupLocation)} → {place(c.deliveryLocation)}</div> },
    { key: "d", header: "Delivered", render: (c) => <div style={{ display: "flex", alignItems: "center", gap: 10 }}><DeliveryBar jobs={c.jobs} small /><span className="t-sub">{countJobs(c.jobs).delivered} / {c.jobs.length}</span></div> },
    { key: "s", header: "Status", render: (c) => { const s = consignmentState(c.jobs); return <span className={`spill ${s.tone}`}>{s.label}</span>; } },
    { key: "due", header: "Due", render: (c) => weekday(c.dueAt) },
  ];

  return (
    <>
      <PortalTopbar title="Consignments" search={{ value: query, onChange: setQuery }} />
      <div className="content">
        <div className="page-head"><div><h1>Consignments</h1><div className="sub">{all ? `${all.length} consignment${all.length === 1 ? "" : "s"} · ${running} in progress` : "Loading…"}</div></div></div>
        {error && !all ? <LoadError what="your consignments" error={error} onRetry={reload} /> : !all ? <Skeleton height={320} /> : all.length === 0 ? (
          <div className="card"><EmptyState icon={<Boxes />} title="No consignments yet" description="When A 3 Transport moves several containers for you on one route, they are grouped here." /></div>
        ) : (
          <>
            <FilterBar searchPlaceholder="Consignment, container or booking no." searchValue={query} onSearchChange={setQuery}>
              <ChipSelect label="Status" value={status} onChange={setStatus} options={STATUS} active={status !== "All"} />
              <ChipSelect label="Type" value={type} onChange={setType} options={TYPE} active={type !== "All"} />
            </FilterBar>
            <div className="card">
              {rows.length === 0 ? <EmptyState icon={<SearchX />} title="No consignments match" description="Try a different search or clear a filter." /> : (
                <DataTable className="cntable" columns={columns} rows={rows} rowKey={(c) => c.id} onRowClick={(c) => router.push(`/portal/consignments/${encodeURIComponent(c.id)}`)} />
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
