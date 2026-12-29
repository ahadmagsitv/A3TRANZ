"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import { Button } from "@/components/Button";
import { PublicShell } from "@/components/portal/PublicShell";
import { Toast } from "@/components/Toast";
import { message } from "@/data/repos/format";
import { portalRepo } from "@/data/repos/portal";
import { COMPANY } from "@/lib/company";

export default function PortalForgot() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setState("busy");
    setError(null);
    try {
      await portalRepo.forgot(email.trim());
      setState("sent");
    } catch (err) {
      setError(message(err));
      setState("idle");
    }
  }

  return (
    <PublicShell title={state === "sent" ? "Check your email" : "Reset your password"} sub={state === "sent" ? "The link works once, for the next 60 minutes." : "Enter your company email and we’ll send you a link to choose a new password."}>
      {state === "sent" ? (
        <div role="status"><Toast tone="ok"><span>If <b>{email.trim()}</b> has a portal login, a reset link is on its way. Nothing after a few minutes? Call dispatch on {COMPANY.dispatchPhone}.</span></Toast></div>
      ) : (
        <form onSubmit={submit}>
          {error && <div role="alert" style={{ marginBottom: 20 }}><Toast tone="err"><span>{error}</span></Toast></div>}
          <div className="field">
            <label htmlFor="f-email">Company email</label>
            <input id="f-email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <Button type="submit" disabled={state === "busy"} style={{ width: "100%", height: 46 }}><Send />{state === "busy" ? "Sending…" : "Send reset link"}</Button>
        </form>
      )}
      <div style={{ textAlign: "center", marginTop: 20 }}><Link href="/portal/login" style={{ font: "600 13px var(--f)", color: "var(--navy)" }}>Back to sign in</Link></div>
    </PublicShell>
  );
}
