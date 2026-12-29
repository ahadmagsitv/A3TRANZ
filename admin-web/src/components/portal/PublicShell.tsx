import type { ReactNode } from "react";
import Image from "next/image";
import { Building2, ShieldCheck } from "lucide-react";
import mark from "@/assets/a3-mark.png";
import { COMPANY } from "@/lib/company";

/** The portal before sign-in. */
export function PublicShell({ title, sub, note, children }: { title: string; sub: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div className="pub">
      <div className="pubbar">
        <div className="pl"><Image src={mark} alt="" width={32} height={32} unoptimized style={{ borderRadius: 9, background: "#fff" }} />A3TRANZ</div>
        <div className="pd">Customer portal</div>
        <div className="pr">Need help? Dispatch {COMPANY.dispatchPhone}</div>
      </div>
      <div className="pubbody">
        <div style={{ width: "100%", maxWidth: 480 }}>
          <div className="card" style={{ padding: "40px clamp(20px, 6vw, 44px) 34px" }}>
            <div style={{ width: 64, height: 64, borderRadius: 16, background: "var(--navy)", color: "#fff", display: "grid", placeItems: "center", margin: "0 auto 18px" }}>
              <Building2 style={{ width: 28, height: 28 }} />
            </div>
            <h1 className="portal-t" style={{ textAlign: "center" }}>{title}</h1>
            <p style={{ font: "500 14px var(--f)", color: "var(--text-2)", lineHeight: 1.6, margin: "8px 0 26px", textAlign: "center" }}>{sub}</p>
            {children}
          </div>
          {note && <div style={{ font: "500 12px var(--f)", color: "var(--text-2)", textAlign: "center", marginTop: 16, lineHeight: 1.6 }}>{note}</div>}
        </div>
      </div>
      <div className="pubfoot">
        <span><b style={{ color: "var(--text)" }}>{COMPANY.name}</b> · {COMPANY.city} · dispatch {COMPANY.dispatchPhone}</span>
        <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6 }}><ShieldCheck style={{ width: 14 }} />One login per company · set up by A 3 Transport</span>
      </div>
    </div>
  );
}
