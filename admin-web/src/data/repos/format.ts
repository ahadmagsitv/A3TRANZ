const MIN = 60_000;

export function relative(iso: string | null | undefined): string {
  if (!iso) return "—";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "—";
  const diff = Date.now() - t;
  if (diff < 0) return "Today";
  if (diff < MIN) return "now";
  if (diff < 60 * MIN) return `${Math.floor(diff / MIN)} min ago`;
  if (diff < 24 * 60 * MIN) return `${Math.floor(diff / (60 * MIN))} h ago`;
  if (diff < 48 * 60 * MIN) return "Yesterday";
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function dayLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "—";
  const d = new Date(t);
  if (d.toDateString() === new Date().toDateString()) return "Today";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function monthYear(iso: string | null | undefined): string {
  if (!iso) return "—";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "—";
  return new Date(t).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

const label = (options: Intl.DateTimeFormatOptions) => (iso: string | null | undefined): string => {
  if (!iso) return "—";
  // A bare date is a calendar day, not UTC midnight.
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("en-US", options);
};

export const clock = label({ hour: "numeric", minute: "2-digit" });
export const shortDay = label({ month: "short", day: "numeric" });
export const weekday = label({ weekday: "short", month: "short", day: "numeric" });
export const longDay = label({ month: "short", day: "numeric", year: "numeric" });
export const dayTime = label({ month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)} h ago`;
}

export function duration(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

/** Local calendar day as YYYY-MM-DD. */
export function ymd(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** ISO timestamp → the value a datetime-local input wants, in local time. */
export const localInput = (iso: string): string => {
  const d = new Date(iso);
  return `${ymd(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00`);
  d.setDate(d.getDate() + days);
  return ymd(d);
}

export const usd = (n: number): string => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length < 2 ? name : `${parts[0]} ${parts[parts.length - 1]![0]}.`;
}

export const message = (e: unknown): string => (e instanceof Error ? e.message : "Something went wrong.");
