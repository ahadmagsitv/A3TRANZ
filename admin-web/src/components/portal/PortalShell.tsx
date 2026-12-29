"use client";
import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Boxes, Briefcase, Eye, LayoutDashboard, LogOut, Receipt, Search, Settings } from "lucide-react";
import mark from "@/assets/a3-mark.png";
import { Button } from "@/components/Button";
import { LoadError } from "@/components/LoadError";
import { NewPassword } from "@/components/portal/NewPassword";
import { PublicShell } from "@/components/portal/PublicShell";
import type { PortalAccount } from "@/data/contracts/portal";
import { portalToken } from "@/data/repos/api";
import { authRepo } from "@/data/repos/auth";
import { portalRepo, viewAs, type ViewAs } from "@/data/repos/portal";
import { can } from "@/lib/rbac";
import { useLoad } from "@/lib/useLoad";

const NAV = [
  { href: "/portal", label: "Dashboard", icon: LayoutDashboard },
  { href: "/portal/jobs", label: "Jobs", icon: Briefcase },
  { href: "/portal/consignments", label: "Consignments", icon: Boxes },
  { href: "/portal/invoices", label: "Invoices", icon: Receipt },
  { href: "/portal/settings", label: "Settings", icon: Settings },
];

interface Portal {
  account: PortalAccount;
  setAccount: (a: PortalAccount) => void;
  viewing: ViewAs | null;
  /** False when an office role without invoice access is viewing as the customer. */
  invoices: boolean;
  signOut: () => void;
}
const PortalContext = createContext<Portal | null>(null);
export const usePortal = (): Portal => useContext(PortalContext)!;

export const initialsOf = (company: string) => company.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

type Session = { account: PortalAccount; viewing: ViewAs | null; invoices: boolean } | "signed-out";

async function enter(): Promise<Session> {
  const viewing = viewAs.get();
  if (viewing) {
    const user = await authRepo.currentUser();
    return user ? { account: await portalRepo.account(), viewing, invoices: can(user.role, "viewInvoices") } : "signed-out";
  }
  return portalToken.get() ? { account: await portalRepo.account(), viewing: null, invoices: true } : "signed-out";
}

export function PortalShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { data, error, reload, setData } = useLoad(enter);

  useEffect(() => {
    if (data === "signed-out") {
      router.replace(viewAs.get() ? "/login" : `/portal/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }
  }, [data, router]);

  if (error && !data) return <div style={{ maxWidth: 560, margin: "12vh auto" }}><LoadError what="your portal" error={error} onRetry={reload} /></div>;
  if (!data || data === "signed-out") return null;

  const { account, viewing, invoices } = data;
  const setAccount = (next: PortalAccount) => setData({ ...data, account: next });
  const signOut = () => void portalRepo.logout().catch(() => {}).finally(() => router.replace("/portal/login"));

  if (account.mustSetPassword) {
    return (
      <PublicShell title="Choose your password" sub={`Welcome, ${account.company}. Set your own password to open the portal.`} note="Everyone at your company who uses this login will need it.">
        <NewPassword submitLabel="Save and open the portal" onSubmit={async (next) => setAccount(await portalRepo.setPassword(next))} />
      </PublicShell>
    );
  }

  return (
    <PortalContext.Provider value={{ account, setAccount, viewing, invoices, signOut }}>
      <div className="web portal">
        <aside className="side">
          <div className="side-logo">
            <span className="lm"><Image src={mark} alt="" width={34} height={34} unoptimized /></span>
            A3TRANZ
          </div>
          <div className="side-tag">Customer portal</div>
          {NAV.filter((n) => invoices || n.label !== "Invoices").map(({ href, label, icon: Icon }) => {
            const here = pathname.replace(/\/$/, "");
            return (
              <Link key={href} href={href} className={`nav-i${(href === "/portal" ? here === href : here.startsWith(href)) ? " on" : ""}`}>
                <Icon />
                {label}
              </Link>
            );
          })}
          <div className="side-user">
            <div className="av">{initialsOf(account.company)}</div>
            <div className="who" style={{ minWidth: 0 }}>
              <div className="u-n">{account.company}</div>
              <div className="u-r" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{account.email}</div>
            </div>
            {!viewing && <button type="button" className="side-out" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut /></button>}
          </div>
        </aside>
        <div className="main">
          {viewing && (
            <div className="viewas" role="status">
              <Eye />
              <span>You are seeing the portal as {account.company}. Read-only.</span>
              <Button variant="secondary" size="sm" style={{ marginLeft: "auto", whiteSpace: "nowrap" }} onClick={() => router.push(viewing.from)}><ArrowLeft />Back to office</Button>
            </div>
          )}
          {children}
        </div>
      </div>
    </PortalContext.Provider>
  );
}

/** Pass `search` on a list that filters itself. Elsewhere the box looks through all jobs. */
export function PortalTopbar({ title, search }: { title: string; search?: { value: string; onChange: (v: string) => void; placeholder?: string } }) {
  const router = useRouter();
  const { account } = usePortal();
  const [q, setQ] = useState("");
  const placeholder = search?.placeholder ?? "Search container, job or booking no.";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!search && q.trim()) router.push(`/portal/jobs?q=${encodeURIComponent(q.trim())}`);
  };
  return (
    <div className="tbar-w">
      <h2>{title}</h2>
      <form className="tbar-search" onSubmit={submit}>
        <Search />
        <input className="tbar-search-input" type="search" aria-label={placeholder} placeholder={placeholder} value={search ? search.value : q} onChange={(e) => (search ? search.onChange : setQ)(e.target.value)} />
      </form>
      <div className="tbar-r">
        <span className="role-badge">Customer</span>
        <div className="tb-av">{initialsOf(account.company)}</div>
      </div>
    </div>
  );
}
