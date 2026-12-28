import { Suspense } from "react";
import ConsignmentDetailClient from "./ConsignmentDetailClient";

export default function ConsignmentPage(props: PageProps<"/consignments/[id]">) {
  return (
    <Suspense>
      <ConsignmentDetailClient params={props.params} />
    </Suspense>
  );
}
