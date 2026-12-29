"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { NewPassword } from "@/components/portal/NewPassword";
import { PublicShell } from "@/components/portal/PublicShell";
import { Toast } from "@/components/Toast";
import { portalRepo } from "@/data/repos/portal";

export default function PortalReset() {
  const router = useRouter();
  const token = useSearchParams().get("token");
  return (
    <PublicShell title="Choose a new password" sub="Everyone at your company who uses this login will need it.">
      {token ? (
        <NewPassword
          submitLabel="Save password"
          onSubmit={async (next) => {
            await portalRepo.reset(token, next);
            router.replace("/portal/login?reset=1");
          }}
        />
      ) : (
        <Toast tone="err"><span>This link is incomplete. Open it again from the email.</span></Toast>
      )}
      <div style={{ textAlign: "center", marginTop: 20 }}><Link href="/portal/forgot" style={{ font: "600 13px var(--f)", color: "var(--navy)" }}>Send me a new link</Link></div>
    </PublicShell>
  );
}
