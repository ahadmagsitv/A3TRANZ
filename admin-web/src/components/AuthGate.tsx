"use client";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { viewAs } from "@/data/repos/portal";
import { useRestoredSession } from "@/lib/useSession";

export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user, checked } = useRestoredSession();

  // Back in the office: stop viewing as a customer.
  useEffect(() => viewAs.clear(), []);

  useEffect(() => {
    if (checked && !user) router.replace("/login");
  }, [checked, user, router]);

  if (!user) return null;
  return <>{children}</>;
}
