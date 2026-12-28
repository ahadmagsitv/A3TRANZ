import { BUCKETS, countBuckets } from "@/lib/consignment";
import type { Consignment } from "@/data/contracts/consignments";

export function ConsignmentBar({ consignment, small = false }: { consignment: Consignment; small?: boolean }) {
  const counts = countBuckets(consignment);
  const total = consignment.containers.length || 1;
  return (
    <div
      className={`cnbar${small ? " sm" : ""}`}
      role="img"
      aria-label={BUCKETS.filter((b) => counts[b.key]).map((b) => `${counts[b.key]} ${b.label.toLowerCase()}`).join(", ")}
    >
      {BUCKETS.filter((b) => counts[b.key]).map((b) => (
        <i key={b.key} className={`c-${b.key}`} style={{ width: `${(counts[b.key] / total) * 100}%` }} />
      ))}
    </div>
  );
}
