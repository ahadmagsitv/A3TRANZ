import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

export const metadata: Metadata = {
  title: "A3TRANZ — Customer portal",
  description: "Every job A 3 Transport runs for your company, live, in one place.",
  robots: { index: false },
};

export default function PortalRoot({ children }: { children: ReactNode }) {
  return <Suspense>{children}</Suspense>;
}
