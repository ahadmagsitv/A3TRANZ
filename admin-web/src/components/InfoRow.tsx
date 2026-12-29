import type { ReactNode } from "react";

export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="legrow">
      <span className="ll" style={{ width: "auto" }}>{label}</span>
      <span className="lc" style={{ color: "var(--text)", textAlign: "right" }}>{children}</span>
    </div>
  );
}
