/**
 * Aadi FarmOS — Report template catalog.
 *
 * Each template turns the live RawDataset + a DateRange into a
 * PDF/CSV-friendly structure:
 *   { title, subtitle, sections: [{ heading, columns, rows }] }
 *
 * Pure functions, zero side effects, zero schema changes.
 */

import { formatDate, formatDateShort, formatINR } from "@/lib/format";
import { buildLedger } from "@/lib/ledger";
import type {
  Attendance,
  Expense,
  Irrigation,
  Motor,
  Payment,
  UUID,
  Village,
  Worker,
} from "@/lib/db/types";
import type { DateRange, RawDataset } from "./analytics";
import {
  baakiMazdooriAnalytics,
  labourCostBySite,
  labourCostByWorkType,
  resolveRange,
  workerAnalytics,
} from "./analytics";

export type ReportId =
  | "daily"
  | "weekly"
  | "monthly"
  | "yearly"
  | "farmer-wise"
  | "village-wise"
  | "irrigation"
  | "payment"
  | "expense"
  | "labour"
  | "dues";

export interface ReportSection {
  heading: string;
  columns: string[];
  rows: (string | number)[][];
}

export interface ReportOutput {
  id: ReportId;
  title: string;
  subtitle: string;
  range: DateRange;
  sections: ReportSection[];
  /** Flat rows for CSV. Mirrors the primary section. */
  csvRows: Record<string, unknown>[];
}

export interface TemplateMeta {
  id: ReportId;
  title: string;
  description: string;
  /** Ideal default preset when opened from the catalog. */
  defaultPreset:
    | "today"
    | "this-week"
    | "this-month"
    | "year"
    | "this-month"
    | "this-month";
}

export const TEMPLATES: TemplateMeta[] = [
  { id: "daily",        title: "Daily Report",       description: "Today's income, expenses, runs and salary.",    defaultPreset: "today" },
  { id: "weekly",       title: "Weekly Report",      description: "Rolling 7-day summary with day-wise totals.",   defaultPreset: "this-week" },
  { id: "monthly",      title: "Monthly Report",     description: "Complete P&L for the selected month.",          defaultPreset: "this-month" },
  { id: "yearly",       title: "Yearly Report",      description: "12-month view of income, expenses and profit.", defaultPreset: "year" },
  { id: "farmer-wise",  title: "Farmer-wise Report", description: "Every farmer's billed, paid and due totals.",   defaultPreset: "this-month" },
  { id: "village-wise", title: "Village-wise Report",description: "Revenue and dues grouped by village.",          defaultPreset: "this-month" },
  { id: "irrigation",   title: "Irrigation Report",  description: "All tube-well runs with bigha and amount.",     defaultPreset: "this-month" },
  { id: "payment",      title: "Payment Report",     description: "Every payment received or paid.",               defaultPreset: "this-month" },
  { id: "expense",      title: "Expense Report",     description: "All operating expenses by category.",           defaultPreset: "this-month" },
  { id: "labour",       title: "Labour Report",      description: "Attendance and salary per worker.",             defaultPreset: "this-month" },
  { id: "dues",         title: "Outstanding Dues",   description: "Farmers who currently owe money — highest first.", defaultPreset: "this-month" },
];

// ─────────────────────────────────────────────────────────────────────────────
// Lookup helpers
// ─────────────────────────────────────────────────────────────────────────────
function farmerName(raw: RawDataset, id: UUID): string {
  return raw.farmers.find((f) => f.id === id)?.name ?? "—";
}
function villageName(raw: RawDataset, id: UUID | undefined): string {
  if (!id) return "—";
  return raw.villages.find((v) => v.id === id)?.name ?? "—";
}
function motorName(raw: RawDataset, id: UUID | undefined): string {
  if (!id) return "—";
  return raw.motors.find((m) => m.id === id)?.name ?? "—";
}
function workerName(raw: RawDataset, id: UUID): string {
  return raw.workers.find((w) => w.id === id)?.name ?? "—";
}

function inRange(ts: number, r: DateRange): boolean {
  return ts >= r.from && ts <= r.to;
}

function sumIncome(payments: Payment[], r: DateRange): number {
  return payments
    .filter((p) => p.direction === "received" && inRange(p.occurredAt, r))
    .reduce((s, p) => s + p.amount, 0);
}
function sumExpense(expenses: Expense[], attendance: Attendance[], r: DateRange): number {
  const e = expenses.filter((x) => inRange(x.occurredAt, r)).reduce((s, x) => s + x.amount, 0);
  const a = attendance.filter((x) => inRange(x.date, r) && x.paid).reduce((s, x) => s + x.amount, 0);
  return e + a;
}

// ─────────────────────────────────────────────────────────────────────────────
// Period reports (Daily / Weekly / Monthly / Yearly)
// ─────────────────────────────────────────────────────────────────────────────
function periodSummary(raw: RawDataset, r: DateRange): ReportSection {
  const income = sumIncome(raw.payments, r);
  const expense = sumExpense(raw.expenses, raw.attendance, r);
  const runs = raw.irrigations.filter((x) => inRange(x.entryDate ?? x.startedAt, r));
  const bigha = runs.reduce((s, x) => s + (x.bigha || 0), 0);
  const billed = runs.reduce((s, x) => s + (x.amount || 0), 0);
  return {
    heading: "Period summary",
    columns: ["Metric", "Value"],
    rows: [
      ["Income", formatINR(income)],
      ["Expense", formatINR(expense)],
      ["Profit", formatINR(income - expense)],
      ["Irrigation runs", runs.length],
      ["Total bigha", bigha.toFixed(2)],
      ["Total billed", formatINR(billed)],
    ],
  };
}

function periodTransactions(raw: RawDataset, r: DateRange): ReportSection {
  type Row = { at: number; kind: string; who: string; note: string; amount: number };
  const rows: Row[] = [];
  for (const p of raw.payments) {
    if (!inRange(p.occurredAt, r)) continue;
    rows.push({
      at: p.occurredAt,
      kind: p.direction === "received" ? "Payment in" : "Payment out",
      who: farmerName(raw, p.farmerId),
      note: p.method.toUpperCase() + (p.reference ? ` · ${p.reference}` : ""),
      amount: p.direction === "received" ? p.amount : -p.amount,
    });
  }
  for (const e of raw.expenses) {
    if (!inRange(e.occurredAt, r)) continue;
    rows.push({
      at: e.occurredAt,
      kind: "Expense",
      who: e.vendor ?? "—",
      note: e.category,
      amount: -e.amount,
    });
  }
  for (const x of raw.irrigations) {
    const ts = x.entryDate ?? x.startedAt;
    if (!inRange(ts, r)) continue;
    rows.push({
      at: ts,
      kind: "Irrigation",
      who: farmerName(raw, x.farmerId),
      note: `${x.bigha} bigha × ₹${x.rateSnapshot}`,
      amount: x.amount,
    });
  }
  rows.sort((a, b) => a.at - b.at);
  return {
    heading: "Transactions",
    columns: ["Date", "Type", "Party", "Details", "Amount"],
    rows: rows.map((r0) => [
      formatDateShort(r0.at),
      r0.kind,
      r0.who,
      r0.note,
      formatINR(r0.amount),
    ]),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Entity reports
// ─────────────────────────────────────────────────────────────────────────────
function farmerWiseSection(raw: RawDataset, _r: DateRange): { section: ReportSection; csv: Record<string, unknown>[] } {
  const byFarmerIrr = new Map<UUID, Irrigation[]>();
  const byFarmerPay = new Map<UUID, Payment[]>();
  for (const x of raw.irrigations) (byFarmerIrr.get(x.farmerId) ?? byFarmerIrr.set(x.farmerId, []).get(x.farmerId)!).push(x);
  for (const p of raw.payments) (byFarmerPay.get(p.farmerId) ?? byFarmerPay.set(p.farmerId, []).get(p.farmerId)!).push(p);
  const rows = raw.farmers
    .map((f) => {
      const { summary } = buildLedger(f, byFarmerIrr.get(f.id) ?? [], byFarmerPay.get(f.id) ?? []);
      return {
        name: f.name,
        village: villageName(raw, f.villageId),
        phone: f.phone ?? "—",
        billed: summary.totalBilled,
        paid: summary.totalReceived,
        due: summary.currentDue,
        runs: summary.totalIrrigations,
      };
    })
    .sort((a, b) => b.due - a.due);
  return {
    section: {
      heading: "Farmers",
      columns: ["Farmer", "Village", "Phone", "Billed", "Paid", "Due", "Runs"],
      rows: rows.map((r) => [r.name, r.village, r.phone, formatINR(r.billed), formatINR(r.paid), formatINR(r.due), r.runs]),
    },
    csv: rows,
  };
}

function villageWiseSection(raw: RawDataset): { section: ReportSection; csv: Record<string, unknown>[] } {
  const byFarmerIrr = new Map<UUID, Irrigation[]>();
  const byFarmerPay = new Map<UUID, Payment[]>();
  for (const x of raw.irrigations) (byFarmerIrr.get(x.farmerId) ?? byFarmerIrr.set(x.farmerId, []).get(x.farmerId)!).push(x);
  for (const p of raw.payments) (byFarmerPay.get(p.farmerId) ?? byFarmerPay.set(p.farmerId, []).get(p.farmerId)!).push(p);

  type Agg = { name: string; farmers: number; billed: number; paid: number; due: number; runs: number };
  const map = new Map<string, Agg>();
  for (const f of raw.farmers) {
    const key = f.villageId ?? "__none";
    const name = villageName(raw, f.villageId);
    const { summary } = buildLedger(f, byFarmerIrr.get(f.id) ?? [], byFarmerPay.get(f.id) ?? []);
    const cur = map.get(key) ?? { name, farmers: 0, billed: 0, paid: 0, due: 0, runs: 0 };
    cur.farmers += 1;
    cur.billed += summary.totalBilled;
    cur.paid += summary.totalReceived;
    cur.due += Math.max(0, summary.currentDue);
    cur.runs += summary.totalIrrigations;
    map.set(key, cur);
  }
  const rows = [...map.values()].sort((a, b) => b.paid - a.paid);
  return {
    section: {
      heading: "Villages",
      columns: ["Village", "Farmers", "Runs", "Billed", "Paid", "Due"],
      rows: rows.map((r) => [r.name, r.farmers, r.runs, formatINR(r.billed), formatINR(r.paid), formatINR(r.due)]),
    },
    csv: rows,
  };
}

function irrigationSection(raw: RawDataset, r: DateRange): { section: ReportSection; csv: Record<string, unknown>[] } {
  const list = raw.irrigations
    .filter((x) => inRange(x.entryDate ?? x.startedAt, r))
    .sort((a, b) => (a.entryDate ?? a.startedAt) - (b.entryDate ?? b.startedAt));
  const csv = list.map((x) => ({
    date: formatDate(x.entryDate ?? x.startedAt),
    farmer: farmerName(raw, x.farmerId),
    motor: motorName(raw, x.motorId),
    bigha: x.bigha,
    rate: x.rateSnapshot,
    amount: x.amount,
    paid: x.paid ? "Yes" : "No",
  }));
  return {
    section: {
      heading: `Irrigations (${list.length})`,
      columns: ["Date", "Farmer", "Motor", "Bigha", "Rate", "Amount", "Paid"],
      rows: csv.map((r0) => [r0.date, r0.farmer, r0.motor, r0.bigha, formatINR(r0.rate), formatINR(r0.amount), r0.paid]),
    },
    csv,
  };
}

function paymentSection(raw: RawDataset, r: DateRange): { section: ReportSection; csv: Record<string, unknown>[] } {
  const list = raw.payments
    .filter((p) => inRange(p.occurredAt, r))
    .sort((a, b) => a.occurredAt - b.occurredAt);
  const csv = list.map((p) => ({
    date: formatDate(p.occurredAt),
    farmer: farmerName(raw, p.farmerId),
    direction: p.direction,
    method: p.method,
    reference: p.reference ?? "",
    amount: p.direction === "received" ? p.amount : -p.amount,
  }));
  return {
    section: {
      heading: `Payments (${list.length})`,
      columns: ["Date", "Farmer", "Type", "Method", "Reference", "Amount"],
      rows: csv.map((r0) => [r0.date, r0.farmer, r0.direction, r0.method, r0.reference, formatINR(r0.amount)]),
    },
    csv,
  };
}

function expenseSection(raw: RawDataset, r: DateRange): { section: ReportSection; csv: Record<string, unknown>[] } {
  const list = raw.expenses
    .filter((e) => inRange(e.occurredAt, r))
    .sort((a, b) => a.occurredAt - b.occurredAt);
  const csv = list.map((e) => ({
    date: formatDate(e.occurredAt),
    category: e.category,
    vendor: e.vendor ?? "",
    motor: motorName(raw, e.motorId),
    notes: e.notes ?? "",
    amount: e.amount,
  }));
  return {
    section: {
      heading: `Expenses (${list.length})`,
      columns: ["Date", "Category", "Vendor", "Motor", "Notes", "Amount"],
      rows: csv.map((r0) => [r0.date, r0.category, r0.vendor, r0.motor, r0.notes, formatINR(r0.amount)]),
    },
    csv,
  };
}

function labourSection(raw: RawDataset, r: DateRange): { sections: ReportSection[]; csv: Record<string, unknown>[] } {
  const rangeAtt = raw.attendance.filter((a) => inRange(a.date, r));
  const rangePay = raw.workerPayments.filter((p) => inRange(p.date, r));
  const rows = workerAnalytics(raw, rangeAtt, rangePay);
  const bySite = labourCostBySite(raw, rangeAtt);
  const byWork = labourCostByWorkType(raw, rangeAtt);
  const baaki = baakiMazdooriAnalytics(raw);

  return {
    sections: [
      {
        heading: "Labour (By Worker)",
        columns: ["Worker", "Days", "Earned", "Advance", "Payment", "Net"],
        rows: rows.map((r0) => [
          r0.name,
          r0.daysWorked,
          formatINR(r0.totalEarned),
          formatINR(r0.totalAdvances),
          formatINR(r0.totalPayments),
          formatINR(r0.pending),
        ]),
      },
      {
        heading: "Cost by Site (Attendance only)",
        columns: ["Site", "Entries", "Days", "Cost"],
        rows: bySite.map((s) => [s.label, s.entriesCount, s.totalDays, formatINR(s.totalCost)]),
      },
      {
        heading: "Cost by Work Type",
        columns: ["Work Type", "Entries", "Days", "Cost"],
        rows: byWork.map((w) => [w.workType, w.entriesCount, w.totalDays, formatINR(w.totalCost)]),
      },
      {
        heading: `Baaki Mazdoori (${baaki.owedWorkers.length})`,
        columns: ["Worker", "Earned", "Adv + Pay", "Balance Dena"],
        rows: baaki.owedWorkers.map((b) => [
          b.name,
          formatINR(b.totalEarned),
          formatINR(b.totalAdvances + b.totalPayments),
          formatINR(b.balance),
        ]),
      },
    ],
    csv: rows.map((r0) => ({
      worker: r0.name,
      daysWorked: r0.daysWorked,
      earned: r0.totalEarned,
      advances: r0.totalAdvances,
      payments: r0.totalPayments,
      net: r0.pending,
    })),
  };
}

function duesSection(raw: RawDataset): { section: ReportSection; csv: Record<string, unknown>[] } {
  const byFarmerIrr = new Map<UUID, Irrigation[]>();
  const byFarmerPay = new Map<UUID, Payment[]>();
  for (const x of raw.irrigations) (byFarmerIrr.get(x.farmerId) ?? byFarmerIrr.set(x.farmerId, []).get(x.farmerId)!).push(x);
  for (const p of raw.payments) (byFarmerPay.get(p.farmerId) ?? byFarmerPay.set(p.farmerId, []).get(p.farmerId)!).push(p);
  const rows = raw.farmers
    .map((f) => {
      const { summary } = buildLedger(f, byFarmerIrr.get(f.id) ?? [], byFarmerPay.get(f.id) ?? []);
      return {
        name: f.name,
        village: villageName(raw, f.villageId),
        phone: f.phone ?? "—",
        due: summary.currentDue,
        lastRun: summary.lastIrrigationAt,
      };
    })
    .filter((r) => r.due > 0)
    .sort((a, b) => b.due - a.due);
  return {
    section: {
      heading: `Outstanding dues (${rows.length})`,
      columns: ["Farmer", "Village", "Phone", "Last run", "Due"],
      rows: rows.map((r) => [
        r.name,
        r.village,
        r.phone,
        r.lastRun ? formatDateShort(r.lastRun) : "—",
        formatINR(r.due),
      ]),
    },
    csv: rows.map((r) => ({ ...r, lastRun: r.lastRun ? new Date(r.lastRun).toISOString() : "" })),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Main builder
// ─────────────────────────────────────────────────────────────────────────────
export function buildReport(id: ReportId, raw: RawDataset, range: DateRange): ReportOutput {
  const sub = `${formatDate(range.from)} — ${formatDate(range.to)}`;
  switch (id) {
    case "daily":
    case "weekly":
    case "monthly":
    case "yearly": {
      const summary = periodSummary(raw, range);
      const txns = periodTransactions(raw, range);
      const titleMap: Record<string, string> = {
        daily: "Daily Report",
        weekly: "Weekly Report",
        monthly: "Monthly Report",
        yearly: "Yearly Report",
      };
      return {
        id,
        title: titleMap[id],
        subtitle: sub,
        range,
        sections: [summary, txns],
        csvRows: txns.rows.map((r) => ({
          Date: r[0],
          Type: r[1],
          Party: r[2],
          Details: r[3],
          Amount: r[4],
        })),
      };
    }
    case "farmer-wise": {
      const { section, csv } = farmerWiseSection(raw, range);
      return { id, title: "Farmer-wise Report", subtitle: sub, range, sections: [section], csvRows: csv };
    }
    case "village-wise": {
      const { section, csv } = villageWiseSection(raw);
      return { id, title: "Village-wise Report", subtitle: sub, range, sections: [section], csvRows: csv };
    }
    case "irrigation": {
      const { section, csv } = irrigationSection(raw, range);
      return { id, title: "Irrigation Report", subtitle: sub, range, sections: [section], csvRows: csv };
    }
    case "payment": {
      const { section, csv } = paymentSection(raw, range);
      return { id, title: "Payment Report", subtitle: sub, range, sections: [section], csvRows: csv };
    }
    case "expense": {
      const { section, csv } = expenseSection(raw, range);
      return { id, title: "Expense Report", subtitle: sub, range, sections: [section], csvRows: csv };
    }
    case "labour": {
      const { sections, csv } = labourSection(raw, range);
      return { id, title: "Labour Report", subtitle: sub, range, sections, csvRows: csv };
    }
    case "dues": {
      const { section, csv } = duesSection(raw);
      return { id, title: "Outstanding Dues", subtitle: sub, range, sections: [section], csvRows: csv };
    }
  }
}

export function defaultRangeFor(id: ReportId): DateRange {
  const meta = TEMPLATES.find((t) => t.id === id);
  return resolveRange(meta?.defaultPreset ?? "this-month");
}

// Re-export for consumers that need entity types (avoids importing db/types).
export type {
  Attendance,
  Expense,
  Irrigation,
  Motor,
  Payment,
  Village,
  Worker,
};
