"use client";
import { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, Receipt } from "lucide-react";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { InfoRow } from "@/components/InfoRow";
import { InvoiceDoc } from "@/components/InvoiceDoc";
import { LoadError } from "@/components/LoadError";
import { jobHref } from "@/components/portal/bits";
import { PortalTopbar } from "@/components/portal/PortalShell";
import { Skeleton } from "@/components/Skeleton";
import { Toast } from "@/components/Toast";
import { dayTime, shortDay, usd, weekday, ymd } from "@/data/repos/format";
import { portalRepo } from "@/data/repos/portal";
import { COMPANY } from "@/lib/company";
import { INVOICE_PILL, invoiceState, invoiceTotal, METHOD_LABEL, termsLabel } from "@/lib/invoice";
import { portalInvoiceLabel } from "@/lib/portal";
import { printPage } from "@/lib/print";
import { useLoad } from "@/lib/useLoad";

export default function PortalInvoicePage({ params }: PageProps<"/portal/invoices/[id]">) {
  const { id } = use(params);
  const router = useRouter();
  const { data: i, error, reload } = useLoad(() => portalRepo.invoice(decodeURIComponent(id)), id);

  if (!i) {
    return (
      <>
        <PortalTopbar title="Invoices" />
        <div className="content">
          {error ? <LoadError what="this invoice" error={error} onRetry={reload} /> : i === null ? <EmptyState icon={<Receipt />} title="Invoice not found" description="Check the number, or look for it in your list." /> : <Skeleton height={420} />}
        </div>
      </>
    );
  }

  const state = invoiceState(i, ymd());
  const pill = <span className={`spill ${INVOICE_PILL[state].tone}`}>{portalInvoiceLabel(state)}</span>;
  return (
    <>
      <PortalTopbar title="Invoices" />
      <div className="content">
        <div className="page-head noprint">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}><h1>{i.id}</h1>{pill}</div>
            <div className="sub">Job #{i.jobId}{i.containerNo && ` · ${i.containerNo}`} · {i.status === "paid" ? `paid ${shortDay(i.paidAt)}` : `${state === "overdue" ? "was due" : "due"} ${weekday(i.dueDate)}`}</div>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
            <Button variant="secondary" onClick={() => router.push("/portal/invoices")}><ArrowLeft />All invoices</Button>
            <Button onClick={() => printPage(i.id)}><Download />Download PDF</Button>
          </div>
        </div>
        <div className="invgrid" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 340px", gap: 20, alignItems: "start" }}>
          <InvoiceDoc invoice={i} />
          <div className="noprint">
            <div className="card" style={{ marginBottom: 20 }}>
              <div className="card-h"><h3>Payment</h3><span style={{ marginLeft: "auto" }}>{pill}</span></div>
              <div style={{ padding: "8px 20px 16px" }}>
                <InfoRow label="Amount">{usd(invoiceTotal(i) ?? 0)}</InfoRow>
                {i.status === "paid" ? (
                  <InfoRow label="Paid">{shortDay(i.paidAt)}{i.paidMethod && ` · ${METHOD_LABEL[i.paidMethod]}`}</InfoRow>
                ) : (
                  <>
                    <InfoRow label="Due">{weekday(i.dueDate)} · {termsLabel(i.termsDays)}</InfoRow>
                    <InfoRow label="Pay by">ACH or check</InfoRow>
                    <InfoRow label="Quote">{i.id}</InfoRow>
                  </>
                )}
              </div>
            </div>
            <div className="card" style={{ marginBottom: 20 }}>
              <div className="card-h"><h3>Delivered job</h3><Link className="link" href={jobHref(i.jobId)}>Open job</Link></div>
              <div style={{ padding: "8px 20px 16px" }}>
                <InfoRow label="Container">{i.containerNo || "—"}</InfoRow>
                <InfoRow label="Route">{i.route.split(" → ").map((x) => x.split(",")[0]).join(" → ")}</InfoRow>
                <InfoRow label="Delivered">{dayTime(i.deliveredAt)}</InfoRow>
              </div>
            </div>
            <Toast tone="info"><span>Questions about this invoice? Email {COMPANY.billingEmail} and quote {i.id}.</span></Toast>
          </div>
        </div>
      </div>
    </>
  );
}
