export const jobLabel = (id: string): string => (id.startsWith("#") ? id : `#${id}`);

/** The number may stay open until pickup. Older jobs hold a dash instead of nothing. */
export const containerLabel = (no: string | null | undefined): string => (no && no !== "—" ? no : "Container TBD");
