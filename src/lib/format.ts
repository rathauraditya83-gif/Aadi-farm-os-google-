/**
 * Display formatters for INR currency, dates, and time.
 * All functions are safe for SSR (no Intl locale data dependency at runtime).
 */

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const INR_PRECISE = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export function formatINR(amount: number, precise = false): string {
  if (!Number.isFinite(amount)) return "₹0";
  const clean = Object.is(amount, -0) ? 0 : amount;
  const hasFraction = Math.abs(clean - Math.round(clean)) > 1e-6;
  return (precise || hasFraction ? INR_PRECISE : INR).format(clean);
}

const DATE = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const DATE_SHORT = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
});

const TIME = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

export function formatDate(ts: number | null | undefined): string {
  if (!ts) return "—";
  return DATE.format(new Date(ts));
}

export function formatDateShort(ts: number | null | undefined): string {
  if (!ts) return "—";
  return DATE_SHORT.format(new Date(ts));
}

export function formatTime(ts: number | null | undefined): string {
  if (!ts) return "—";
  return TIME.format(new Date(ts));
}

export function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Returns yyyy-mm-dd suitable for <input type="date">. */
export function toDateInputValue(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Parse yyyy-mm-dd into a local-midnight epoch. */
export function fromDateInputValue(v: string): number {
  const [y, m, d] = v.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 0, 0, 0, 0).getTime();
}

/** Returns HH:MM (24h) for <input type="time">. */
export function toTimeInputValue(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Compose a date-input value + time-input value into a ms timestamp. */
export function combineDateAndTime(dateStr: string, timeStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = (timeStr || "00:00").split(":").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, hh ?? 0, mm ?? 0, 0, 0).getTime();
}
