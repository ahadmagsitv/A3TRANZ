import type { LegAmounts } from "@/data/contracts/consignments";
import type { JobType } from "@/data/contracts/jobs";

export type LegKind = keyof LegAmounts;
export interface LegInput {
  amount: string;
  driverId: string;
}
export type LegInputs = Record<LegKind, LegInput>;

export const LEG_LABEL = { pickup: "Pickup", loading: "Loading", delivery: "Delivery" } as const;

/** An import arrives loaded, so it has no loading step and pays no loading leg. */
export const legKinds = (type: JobType): LegKind[] => (type === "export" ? ["pickup", "loading", "delivery"] : ["pickup", "delivery"]);

const cents = (v: string | number) => Math.round((Number(v) || 0) * 100);
export const dollars = (v: string) => cents(v) / 100;

/** Added up in cents, so 33.33 + 33.33 + 33.34 is exactly 100. */
export const legTotal = (amounts: (string | number)[]): number => amounts.reduce<number>((sum, a) => sum + cents(a), 0) / 100;

export function legInputs(amounts?: LegAmounts): LegInputs {
  const one = (n?: number) => ({ amount: n === undefined ? "" : n.toFixed(2), driverId: "" });
  return { pickup: one(amounts?.pickup), loading: one(amounts?.loading), delivery: one(amounts?.delivery) };
}

/** What is over (+) or under (-) the price. */
export const legDiff = (kinds: LegKind[], price: string, legs: LegInputs): number =>
  (cents(legTotal(kinds.map((k) => legs[k].amount))) - cents(price)) / 100;

/** Import/Export switched: the loading pay moves into pickup, and comes back as $0.00. The total never changes. */
export function switchLegs(legs: LegInputs, to: JobType): LegInputs {
  if (to === "export") return { ...legs, loading: { ...legs.loading, amount: legs.pickup.amount || legs.delivery.amount ? "0.00" : "" } };
  if (!cents(legs.loading.amount)) return { ...legs, loading: { amount: "", driverId: "" } };
  return {
    ...legs,
    pickup: { ...legs.pickup, amount: legTotal([legs.pickup.amount, legs.loading.amount]).toFixed(2) },
    loading: { amount: "", driverId: "" },
  };
}
