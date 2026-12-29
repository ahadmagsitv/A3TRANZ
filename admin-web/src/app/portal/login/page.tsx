"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, LogIn } from "lucide-react";
import { Button } from "@/components/Button";
import { PublicShell } from "@/components/portal/PublicShell";
import { Toast } from "@/components/Toast";
import { ApiError } from "@/data/repos/api";
import { clock, message } from "@/data/repos/format";
import { portalRepo } from "@/data/repos/portal";
import { COMPANY } from "@/lib/company";
import { safeNext } from "@/lib/portal";

type Problem = { kind: "wrong"; left: number | null } | { kind: "locked"; until: string | null } | { kind: "other"; text: string };

function problemOf(e: unknown): Problem {
  if (e instanceof ApiError && e.code === "locked") return { kind: "locked", until: e.body.lockedUntil ?? null };
  if (e instanceof ApiError && e.code === "invalid_credentials") return { kind: "wrong", left: e.body.attemptsLeft ?? null };
  if (e instanceof ApiError && e.code === "disabled") return { kind: "other", text: `This login is switched off. Call A 3 Transport dispatch on ${COMPANY.dispatchPhone}.` };
  return { kind: "other", text: message(e) };
}

export default function PortalLogin() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const wrong = problem?.kind === "wrong";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      await portalRepo.login(email.trim(), password);
      router.replace(safeNext(params.get("next")));
    } catch (err) {
      setProblem(problemOf(err));
      setBusy(false);
    }
  }

  return (
    <PublicShell
      title="Sign in to your portal"
      sub="Every job A 3 Transport runs for your company, live, in one place."
      note={<>Your login was emailed to you when A 3 Transport set up your account.<br />We never ask for a card, bank or payment detail.</>}
    >
      <form onSubmit={submit}>
        <div role="alert">
          {problem && !(problem.kind === "wrong" && problem.left === null) && (
            <div style={{ marginBottom: 20 }}>
              <Toast tone="err">
                <span>
                  {problem.kind === "wrong" && <><b>{problem.left} attempt{problem.left === 1 ? "" : "s"} left.</b> After that the portal locks for 15 minutes.</>}
                  {problem.kind === "locked" && <><b>Too many attempts.</b> The portal is locked{problem.until ? ` until ${clock(problem.until)}` : " for 15 minutes"}. You can still reset your password.</>}
                  {problem.kind === "other" && problem.text}
                </span>
              </Toast>
            </div>
          )}
        </div>
        {!problem && params.get("reset") && <div role="status" style={{ marginBottom: 20 }}><Toast tone="ok"><span>Your password is changed. Sign in with the new one.</span></Toast></div>}
        <div className="field">
          <label htmlFor="p-email">Company email</label>
          <input id="p-email" className={`input${wrong ? " bad" : ""}`} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="field" style={{ marginBottom: 8 }}>
          <label htmlFor="p-password">Password</label>
          <input id="p-password" className={`input${wrong ? " bad" : ""}`} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          {wrong && <div className="errmsg"><AlertCircle style={{ width: 14 }} />Email or password is incorrect.</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 22 }}>
          <Link href="/portal/forgot" style={{ font: "600 13px var(--f)", color: "var(--amber-ink)" }}>Forgot password?</Link>
        </div>
        <Button type="submit" disabled={busy} style={{ width: "100%", height: 46 }}><LogIn />{busy ? "Signing in…" : problem ? "Try again" : "Sign in"}</Button>
      </form>
    </PublicShell>
  );
}
