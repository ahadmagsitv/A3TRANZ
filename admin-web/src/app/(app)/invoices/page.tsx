"use client";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Download, FileText, Receipt, SearchX, Send } from "lucide-react";
import { Suspense } from "react";
import { Topbar } from "@/components/Topbar";
import { Button } from "@/components/Button";
import { DataTable, type Column } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { ChipSelect, FilterBar } from "@/components/FilterBar";
import { InvoicePill } from "@/components/InvoicePill";
import { Kpi } from "@/components/Kpi";
import { LoadError } from "@/components/LoadError";
import { Pager } from "@/components/Pager";
import { Skeleton } from "@/components/Skeleton";
import { Toast } from "@/components/Toast";
import { addDays, shortDay, usd, ymd } from "@/data/repos/format";
import { invoicesRepo } from "@/data/repos/invoices";
import type { Invoice } from "@/data/contracts/invoices";
import { downloadCsv } from "@/lib/csv";
import { daysLate, INVOICE_PILL, invoiceState, invoiceTotal, type InvoiceState } from "@/lib/invoice";
import { jobLabel } from "@/lib/jobLabel";
import { useLoad } from "@/lib/useLoad";

const PAGE_SIZE = 8;
const STATUS = [
  { value: "all", label: "All" },
  ...(Object.keys(INVOICE_PILL) as InvoiceState[]).map((value) => ({ value, label: INVOICE_PILL[value].label })),
];
const PERIOD = [
  { value: "30", label: "Last 30 days" },
  { value: "60", label: "Last 60 days" },
  { value: "all", label: "Any time" },
];
const plural = (n: number) => `${n} invoice${n === 1 ? "" : "s"}`;

export default function InvoicesPage() {
  return (
    <Suspense>
      <Invoices />
    </Suspense>
  );
}

function Invoices() {
  const router = useRouter();
  const params = useSearchParams();
  const { data: all, error, reload } = useLoad(invoicesRepo.list);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [customer, setCustomer] = useState(params.get("customer") ?? "all");
  const [period, setPeriod] = useState("all");
  const [page, setPage] = useState(1);

  const today = ymd();
  const onFilter = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPage(1);
  };
  const customers = useMemo(() => [...new Map((all ?? []).map((i) => [i.customerId, i.customerName]))], [all]);
  const group = (s: InvoiceState) => (all ?? []).filter((i) => invoiceState(i, today) === s);
  const sum = (rows: Invoice[]) => usd(rows.reduce((n, i) => n + (invoiceTotal(i) ?? 0), 0));

  const draft = group("draft");
  const unpaid = group("sent");
  const overdue = group("overdue");
  const paid = group("paid").filter((i) => i.paidAt?.startsWith(today.slice(0, 7)));
  const noAmount = draft.filter((i) => i.amount === null).length;
  const dueSoon = unpaid.filter((i) => i.dueDate <= addDays(today, 7)).length;
  const latest = Math.max(0, ...overdue.map((i) => daysLate(i, today)));

  const q = query.trim().toLowerCase();
  const rows = (all ?? []).filter(
    (i) =>
      (status === "all" || invoiceState(i, today) === status) &&
      (customer === "all" || i.customerId === customer) &&
      (period === "all" || i.issueDate >= addDays(today, -Number(period))) &&
      (!q || `${i.id} ${i.jobId} ${i.containerNo} ${i.customerName}`.toLowerCase().includes(q)),
  );
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages);

  const columns: Column<Invoice>[] = [
    { key: "id", header: "Invoice", render: (i) => <span className="t-strong">{i.id}</span> },
    { key: "job", header: "Job", render: (i) => <span className="t-sub">{jobLabel(i.jobId)}</span> },
    { key: "customer", header: "Customer", render: (i) => i.customerName },
    { key: "container", header: "Container", render: (i) => <span className="t-sub">{i.containerNo || "—"}</span> },
    { key: "issued", header: "Issued", render: (i) => <span className="t-sub">{shortDay(i.issueDate)}</span> },
    { key: "due", header: "Due", render: (i) => <span className="t-sub">{shortDay(i.dueDate)}</span> },
    {
      key: "amount", header: "Amount", render: (i) => {
        const total = invoiceTotal(i);
        return total === null ? <span style={{ font: "600 12px var(--f)", color: "var(--amber-ink)" }}>Needs amount</span> : <span className="money">{usd(total)}</span>;
      },
    },
    { key: "status", header: "Status", render: (i) => <InvoicePill invoice={i} /> },
  ];

  function exportCsv() {
    downloadCsv("a3tranz-invoices.csv", [
      ["Invoice", "Job", "Customer", "Container", "Issued", "Due", "Amount", "Status", "Paid on", "Reference"],
      ...rows.map((i) => [
        i.id, i.jobId, i.customerName, i.containerNo, i.issueDate, i.dueDate, invoiceTotal(i)?.toFixed(2) ?? "",
        INVOICE_PILL[invoiceState(i, today)].label, i.paidAt ?? "", i.paidReference ?? "",
      ]),
    ]);
  }

  return (
    <>
      <Topbar title="Invoices" searchPlaceholder="Search invoice, job or customer…" searchValue={query} onSearchChange={onFilter(setQuery)} />
      <div className="content">
        <div className="page-head">
          <div>
            <h1>Invoices</h1>
            <div className="sub">One invoice per approved job · created as a Draft at the job’s customer rate</div>
          </div>
          <div style={{ marginLeft: "auto" }}>
            <Button variant="secondary" onClick={exportCsv} disabled={!rows.length} style={rows.length ? undefined : { opacity: 0.5 }}>
              <Download />
              Export CSV
            </Button>
          </div>
        </div>
        {error && !all ? (
          <LoadError what="invoices" error={error} onRetry={reload} />
        ) : !all ? (
          <>
            <div className="kpi-row">{Array.from({ length: 4 }, (_, i) => <div className="kpi" key={i}><Skeleton height={72} /></div>)}</div>
            <div className="card" style={{ padding: 20, display: "grid", gap: 18 }}>{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} height={24} />)}</div>
          </>
        ) : all.length === 0 ? (
          <div className="card">
            <EmptyState icon={<Receipt />} title="No invoices yet" description="Approve a job and its invoice appears here as a Draft, at the job’s customer rate." />
          </div>
        ) : (
          <>
            <div style={{ marginBottom: 20 }}>
              <Toast tone="info">
                <span>A3TRANZ doesn’t email invoices. Download the PDF, send it from your own email, then <b>Mark as sent</b>. That’s when it appears in the customer’s portal.</span>
              </Toast>
            </div>
            <div className="kpi-row">
              <Kpi label="Draft — to send" icon={<FileText />} iconBg="rgba(100,116,139,.12)" iconColor="var(--st-pending)" value={sum(draft)}
                delta={<span style={noAmount ? { color: "var(--amber-ink)" } : undefined}>{plural(draft.length)}{noAmount ? ` · ${noAmount} need${noAmount === 1 ? "s" : ""} an amount` : ""}</span>} />
              <Kpi label="Sent — unpaid" icon={<Send />} iconBg="rgba(37,99,235,.12)" iconColor="var(--st-progress)" value={sum(unpaid)}
                delta={`${plural(unpaid.length)} · ${dueSoon || "none"} due this week`} />
              <Kpi label="Overdue" icon={<AlertTriangle />} iconBg="rgba(220,38,38,.10)" iconColor="var(--st-overdue)" value={sum(overdue)}
                delta={overdue.length ? `${plural(overdue.length)} · up to ${latest} day${latest === 1 ? "" : "s"} late` : "None"} deltaTone={overdue.length ? "down" : undefined} />
              <Kpi label="Paid this month" icon={<CheckCircle2 />} iconBg="rgba(22,163,74,.12)" iconColor="var(--st-done)" value={sum(paid)} delta={plural(paid.length)} />
            </div>
            <FilterBar searchPlaceholder="Invoice, job or container no." searchValue={query} onSearchChange={onFilter(setQuery)}>
              <ChipSelect label="Status" value={status} onChange={onFilter(setStatus)} options={STATUS} active={status !== "all"} />
              <ChipSelect label="Customer" value={customer} onChange={onFilter(setCustomer)} options={[{ value: "all", label: "All" }, ...customers.map(([value, label]) => ({ value, label }))]} active={customer !== "all"} />
              <ChipSelect label="Issued" value={period} onChange={onFilter(setPeriod)} options={PERIOD} active={period !== "all"} />
            </FilterBar>
            <div className="card">
              {rows.length === 0 ? (
                <EmptyState icon={<SearchX />} title="No invoices match" description="Try a different search or clear a filter." />
              ) : (
                <>
                  <DataTable className="cntable" columns={columns} rows={rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)} rowKey={(i) => i.id} onRowClick={(i) => router.push(`/invoices/${i.id}`)} />
                  <Pager page={current} totalPages={pages} onChange={setPage} rangeLabel={`Showing ${(current - 1) * PAGE_SIZE + 1}–${Math.min(current * PAGE_SIZE, rows.length)} of ${rows.length}`} />
                </>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
