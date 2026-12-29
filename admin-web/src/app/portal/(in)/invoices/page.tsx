"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, ChevronRight, Download, Receipt, SearchX } from "lucide-react";
import { Button } from "@/components/Button";
import { DataTable, type Column } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { ChipSelect, FilterBar } from "@/components/FilterBar";
import { Kpi } from "@/components/Kpi";
import { LoadError } from "@/components/LoadError";
import { Pager } from "@/components/Pager";
import { PortalTopbar } from "@/components/portal/PortalShell";
import { Skeleton } from "@/components/Skeleton";
import { Toast } from "@/components/Toast";
import type { PortalInvoice } from "@/data/contracts/portal";
import { addDays, shortDay, usd, ymd } from "@/data/repos/format";
import { portalRepo } from "@/data/repos/portal";
import { downloadCsv } from "@/lib/csv";
import { INVOICE_PILL, invoiceState, invoiceTotal } from "@/lib/invoice";
import { portalInvoiceLabel } from "@/lib/portal";
import { useLoad } from "@/lib/useLoad";

const PAGE_SIZE = 10;
const STATUS = [{ value: "all", label: "All" }, { value: "sent", label: "Unpaid" }, { value: "overdue", label: "Overdue" }, { value: "paid", label: "Paid" }];
const PERIOD = [{ value: "all", label: "Any time" }, { value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" }];
const plural = (n: number) => `${n} invoice${n === 1 ? "" : "s"}`;
const sum = (rows: PortalInvoice[]) => usd(rows.reduce((n, i) => n + (invoiceTotal(i) ?? 0), 0));

export default function PortalInvoices() {
  const router = useRouter();
  const { data: all, error, reload } = useLoad(portalRepo.invoices);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [period, setPeriod] = useState("all");
  const [page, setPage] = useState(1);
  const today = ymd();
  const filter = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPage(1);
  };

  const group = (s: string) => (all ?? []).filter((i) => invoiceState(i, today) === s);
  const unpaid = group("sent");
  const overdue = group("overdue");
  const paid = group("paid").filter((i) => (i.paidAt ?? "") >= addDays(today, -90));
  const nextDue = unpaid.map((i) => i.dueDate).sort()[0];
  const q = query.trim().toLowerCase();
  const rows = (all ?? []).filter((i) =>
    (status === "all" || invoiceState(i, today) === status) && (period === "all" || i.issueDate >= addDays(today, -Number(period))) &&
    (!q || `${i.id} ${i.jobId} ${i.containerNo}`.toLowerCase().includes(q)));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const label = (i: PortalInvoice) => portalInvoiceLabel(invoiceState(i, today));

  const columns: Column<PortalInvoice>[] = [
    { key: "i", header: "Invoice", render: (i) => <span className="t-strong">{i.id}</span> },
    { key: "c", header: "Container · job", render: (i) => <><span className="t-strong">{i.containerNo || "—"}</span><div className="t-id">#{i.jobId}</div></> },
    { key: "d", header: "Delivered", render: (i) => <span className="t-sub">{shortDay(i.deliveredAt)}</span> },
    { key: "is", header: "Issued", render: (i) => <span className="t-sub">{shortDay(i.issueDate)}</span> },
    { key: "du", header: "Due", render: (i) => <span className="t-sub">{shortDay(i.dueDate)}</span> },
    { key: "a", header: "Amount", render: (i) => <span className="money">{usd(invoiceTotal(i) ?? 0)}</span> },
    { key: "s", header: "Status", render: (i) => <span className={`spill ${INVOICE_PILL[invoiceState(i, today)].tone}`}>{label(i)}</span> },
    { key: "o", header: "", render: () => <ChevronRight style={{ width: 17, color: "var(--text-2)" }} /> },
  ];

  return (
    <>
      <PortalTopbar title="Invoices" search={{ value: query, onChange: filter(setQuery), placeholder: "Search invoice, container or job no." }} />
      <div className="content">
        <div className="page-head">
          <div><h1>Invoices</h1><div className="sub">From A 3 Transport Inc · one invoice per delivered job</div></div>
          <div style={{ marginLeft: "auto" }}>
            <Button variant="secondary" disabled={!rows.length} style={rows.length ? undefined : { opacity: 0.5 }} onClick={() => downloadCsv("a3tranz-invoices.csv", [
              ["Invoice", "Job", "Container", "Delivered", "Issued", "Due", "Amount", "Status", "Paid on"],
              ...rows.map((i) => [i.id, i.jobId, i.containerNo, i.deliveredAt?.slice(0, 10) ?? "", i.issueDate, i.dueDate, (invoiceTotal(i) ?? 0).toFixed(2), label(i), i.paidAt?.slice(0, 10) ?? ""]),
            ])}><Download />Export CSV</Button>
          </div>
        </div>
        {error && !all ? <LoadError what="your invoices" error={error} onRetry={reload} /> : !all ? <Skeleton height={420} /> : all.length === 0 ? (
          <div className="card"><EmptyState icon={<Receipt />} title="No invoices yet" description="An invoice appears here once A 3 Transport has sent it to you." /></div>
        ) : (
          <>
            <div className="kpi-row" style={{ gridTemplateColumns: "repeat(3,1fr)" }}>
              <Kpi label="Unpaid" icon={<Receipt />} iconBg="rgba(37,99,235,.12)" iconColor="var(--st-progress)" value={sum(unpaid)} delta={nextDue ? `${plural(unpaid.length)} · next due ${shortDay(nextDue)}` : "Nothing to pay"} />
              <Kpi label="Overdue" icon={overdue.length ? <AlertTriangle /> : <CheckCircle2 />} iconBg={overdue.length ? "rgba(220,38,38,.10)" : "rgba(22,163,74,.12)"} iconColor={overdue.length ? "var(--st-overdue)" : "var(--st-done)"} value={sum(overdue)} delta={overdue.length ? plural(overdue.length) : "Nothing overdue"} deltaTone={overdue.length ? "down" : undefined} />
              <Kpi label="Paid, last 90 days" icon={<CheckCircle2 />} iconBg="rgba(22,163,74,.12)" iconColor="var(--st-done)" value={sum(paid)} delta={plural(paid.length)} />
            </div>
            <FilterBar searchPlaceholder="Invoice, container or job no." searchValue={query} onSearchChange={filter(setQuery)}>
              <ChipSelect label="Status" value={status} onChange={filter(setStatus)} options={STATUS} active={status !== "all"} />
              <ChipSelect label="Issued" value={period} onChange={filter(setPeriod)} options={PERIOD} active={period !== "all"} />
            </FilterBar>
            <div className="card">
              {rows.length === 0 ? <EmptyState icon={<SearchX />} title="No invoices match" description="Try a different search or clear a filter." /> : (
                <>
                  <DataTable className="cntable" columns={columns} rows={rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)} rowKey={(i) => i.id} onRowClick={(i) => router.push(`/portal/invoices/${encodeURIComponent(i.id)}`)} />
                  <Pager page={current} totalPages={pages} onChange={setPage} rangeLabel={`Showing ${(current - 1) * PAGE_SIZE + 1}–${Math.min(current * PAGE_SIZE, rows.length)} of ${rows.length}`} />
                </>
              )}
            </div>
            <div style={{ marginTop: 18 }}><Toast tone="info"><span>Payments can’t be made here. Pay by ACH or check using the details on each invoice. It shows as Paid once A 3 Transport records your payment.</span></Toast></div>
          </>
        )}
      </div>
    </>
  );
}
