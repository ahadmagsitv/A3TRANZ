import { Suspense } from "react";
import LiveMapClient from "./LiveMapClient";

export default function LiveMapPage() {
  return (
    <Suspense>
      <LiveMapClient />
    </Suspense>
  );
}
