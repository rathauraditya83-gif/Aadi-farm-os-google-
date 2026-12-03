/**
 * Aadi FarmOS — Business Intelligence engine.
 *
 * All aggregations run against live IndexedDB data via dexie-react-hooks.
 * Pure derivations only; no fake data, no side effects.
 */

import { useLiveQuery } from "dexie-react-hooks";
import { getDb } from "@/lib/db/client";
import { buildLedger } from "@/lib/ledger";
import type {
  Attendance,
  Expense,
  Farmer,
  Irrigation,
  Motor,
  Payment,
  SiteType,
  UUID,
  Village,
  Worker,
  WorkerPayment,
} from "@/lib/db/types";
import {
  buildWorkerLedger,
  resolveAttendanceFields,
  roundWageAmount,
  siteTypeLabel,
} from "@/lib/services/labour";

// ─────────────────────────────────────────────────────────────────────────────
// Date range helpers
// ─────────────────────────────────────────────────────────────────────────────
export type RangePreset =
  | "today"
  | "yesterday"
  | "this-week"
  | "this-month"
  | "last-month"
  | "quarter"
  | "year"
  | "custom";

export interface DateRange {
  from: number;
  to: number;
  label: string;
}

export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
export function endOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export function resolveRange(preset: RangePreset, custom?: { from: number; to: number }): DateRange {
  const now = Date.now();
  const today = startOfDay(now);
  switch (preset) {
    case "today":
      return { from: today, to: endOfDay(now), label: "Today" };
    case "yesterday": {
      const y = today - 86_400_000;
      return { from: y, to: y + 86_399_999, label: "Yesterday" };
    }
    case "this-week": {
      const d = new Date(today);
      const dow = (d.getDay() + 6) % 7; // Mon=0
      const from = today - dow * 86_400_000;
      return { from, to: endOfDay(now), label: "This week" };
    }
    case "this-month": {
      const d = new Date(now);
      const from = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
      return { from, to: endOfDay(now), label: "This month" };
    }
    case "last-month": {
      const d = new Date(now);
      const from = new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime();
      const to = new Date(d.getFullYear(), d.getMonth(), 0, 23, 59, 59, 999).getTime();
      return { from, to, label: "Last month" };
    }
    case "quarter": {
      const d = new Date(now);
      const q = Math.floor(d.getMonth() / 3);
      const from = new Date(d.getFullYear(), q * 3, 1).getTime();
      return { from, to: endOfDay(now), label: "This quarter" };
    }
    case "year": {
      const d = new Date(now);
      const from = new Date(d.getFullYear(), 0, 1).getTime();
      return { from, to: endOfDay(now), label: "This year" };
    }
    case "custom":
      if (!custom) return { from: today, to: endOfDay(now), label: "Custom" };
      return { from: startOfDay(custom.from), to: endOfDay(custom.to), label: "Custom" };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Raw dataset — one live query, then everything derives from it.
// ─────────────────────────────────────────────────────────────────────────────
export interface RawDataset {
  farmers: Farmer[];
  villages: Village[];
  motors: Motor[];
  irrigations: Irrigation[];
  payments: Payment[];
  workers: Worker[];
  attendance: Attendance[];
  workerPayments: WorkerPayment[];
  expenses: Expense[];
}

export function useRawDataset(): RawDataset | undefined {
  return useLiveQuery(async () => {
    const db = getDb();
    const [
      farmers,
      villages,
      motors,
      irrigations,
      payments,
      workers,
      attendance,
      workerPayments,
      expenses,
    ] = await Promise.all([
      db.farmers.filter((r) => r.deletedAt === null).toArray(),
      db.villages.filter((r) => r.deletedAt === null).toArray(),
      db.motors.filter((r) => r.deletedAt === null).toArray(),
      db.irrigations.filter((r) => r.deletedAt === null).toArray(),
      db.payments.filter((r) => r.deletedAt === null).toArray(),
      db.workers.filter((r) => r.deletedAt === null).toArray(),
      db.attendance.filter((r) => r.deletedAt === null).toArray(),
      db.workerPayments.filter((r) => r.deletedAt === null).toArray(),
      db.expenses.filter((r) => r.deletedAt === null).toArray(),
    ]);
    return {
      farmers,
      villages,
      motors,
      irrigations,
      payments,
      workers,
      attendance,
      workerPayments,
      expenses,
    };
  }, []);
}

// ─────────────────────────────────────────────────────────────────────────────
// Filters
// ─────────────────────────────────────────────────────────────────────────────
export interface ReportFilters {
  range: DateRange;
  villageId?: UUID;
  farmerId?: UUID;
  motorId?: UUID;
  workerId?: UUID;
}

function inRange(ts: number, r: DateRange) {
  return ts >= r.from && ts <= r.to;
}

export function applyFilters(raw: RawDataset, f: ReportFilters) {
  const farmerIds = f.villageId
    ? new Set(raw.farmers.filter((x) => x.villageId === f.villageId).map((x) => x.id))
    : null;

  const irrigations = raw.irrigations.filter((r) => {
    if (!inRange(r.entryDate ?? r.startedAt, f.range)) return false;
    if (f.farmerId && r.farmerId !== f.farmerId) return false;
    if (f.motorId && r.motorId !== f.motorId) return false;
    if (farmerIds && !farmerIds.has(r.farmerId)) return false;
    return true;
  });

  const payments = raw.payments.filter((p) => {
    if (!inRange(p.occurredAt, f.range)) return false;
    if (f.farmerId && p.farmerId !== f.farmerId) return false;
    if (farmerIds && !farmerIds.has(p.farmerId)) return false;
    return true;
  });

  const expenses = raw.expenses.filter((e) => {
    if (!inRange(e.occurredAt, f.range)) return false;
    if (f.motorId && e.motorId !== f.motorId) return false;
    return true;
  });

  const attendance = raw.attendance.filter((a) => {
    if (!inRange(a.date, f.range)) return false;
    if (f.workerId && a.workerId !== f.workerId) return false;
    return true;
  });

  const workerPayments = raw.workerPayments.filter((p) => {
    if (!inRange(p.date, f.range)) return false;
    if (f.workerId && p.workerId !== f.workerId) return false;
    return true;
  });

  return { irrigations, payments, expenses, attendance, workerPayments };
}

// ─────────────────────────────────────────────────────────────────────────────
// Summary metrics
// ─────────────────────────────────────────────────────────────────────────────
export interface KpiSummary {
  todayIncome: number;
  todayExpense: number;
  todayProfit: number;
  monthIncome: number;
  monthExpense: number;
  monthProfit: number;
  outstandingFarmerDues: number;
  outstandingLabourSalary: number;
  runningWorks: number;
  completedWorks: number;
}

export function computeKpis(raw: RawDataset): KpiSummary {
  const today = resolveRange("today");
  const month = resolveRange("this-month");

  const sumIncome = (r: DateRange) =>
    raw.payments
      .filter((p) => p.direction === "received" && inRange(p.occurredAt, r))
      .reduce((s, p) => s + p.amount, 0);
  const sumExpense = (r: DateRange) =>
    raw.expenses.filter((e) => inRange(e.occurredAt, r)).reduce((s, e) => s + e.amount, 0) +
    raw.attendance
      .filter((a) => inRange(a.date, r) && a.paid)
      .reduce((s, a) => s + a.amount, 0);

  const todayIncome = sumIncome(today);
  const todayExpense = sumExpense(today);
  const monthIncome = sumIncome(month);
  const monthExpense = sumExpense(month);

  // Outstanding farmer dues from full ledger.
  let outstandingFarmerDues = 0;
  const byFarmerIrr = new Map<UUID, Irrigation[]>();
  const byFarmerPay = new Map<UUID, Payment[]>();
  for (const r of raw.irrigations) {
    (byFarmerIrr.get(r.farmerId) ?? byFarmerIrr.set(r.farmerId, []).get(r.farmerId)!).push(r);
  }
  for (const p of raw.payments) {
    (byFarmerPay.get(p.farmerId) ?? byFarmerPay.set(p.farmerId, []).get(p.farmerId)!).push(p);
  }
  for (const f of raw.farmers) {
    const { summary } = buildLedger(
      f,
      byFarmerIrr.get(f.id) ?? [],
      byFarmerPay.get(f.id) ?? [],
    );
    if (summary.currentDue > 0) outstandingFarmerDues += summary.currentDue;
  }

  const { totalOwed } = baakiMazdooriAnalytics(raw);
  const outstandingLabourSalary = totalOwed;

  const runningWorks = raw.irrigations.filter((r) => !r.endedAt).length;
  const completedWorks = raw.irrigations.filter((r) => !!r.endedAt).length;

  return {
    todayIncome,
    todayExpense,
    todayProfit: todayIncome - todayExpense,
    monthIncome,
    monthExpense,
    monthProfit: monthIncome - monthExpense,
    outstandingFarmerDues,
    outstandingLabourSalary,
    runningWorks,
    completedWorks,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Time-series buckets
// ─────────────────────────────────────────────────────────────────────────────
export interface Bucket {
  key: string;
  ts: number;
  income: number;
  expense: number;
  profit: number;
  irrigations: number;
  bigha: number;
  attendance: number;
}

/** Build daily buckets between range.from and range.to. */
export function bucketByDay(
  range: DateRange,
  payments: Payment[],
  expenses: Expense[],
  irrigations: Irrigation[],
  attendance: Attendance[],
): Bucket[] {
  const days: Bucket[] = [];
  const start = startOfDay(range.from);
  const end = startOfDay(range.to);
  for (let t = start; t <= end; t += 86_400_000) {
    const d = new Date(t);
    days.push({
      key: `${d.getDate()}/${d.getMonth() + 1}`,
      ts: t,
      income: 0,
      expense: 0,
      profit: 0,
      irrigations: 0,
      bigha: 0,
      attendance: 0,
    });
  }
  const idx = (ts: number) => Math.floor((startOfDay(ts) - start) / 86_400_000);
  for (const p of payments) {
    if (p.direction !== "received") continue;
    const i = idx(p.occurredAt);
    if (i >= 0 && i < days.length) days[i].income += p.amount;
  }
  for (const e of expenses) {
    const i = idx(e.occurredAt);
    if (i >= 0 && i < days.length) days[i].expense += e.amount;
  }
  for (const r of irrigations) {
    const i = idx(r.entryDate ?? r.startedAt);
    if (i >= 0 && i < days.length) {
      days[i].irrigations += 1;
      days[i].bigha += r.bigha || 0;
    }
  }
  for (const a of attendance) {
    const i = idx(a.date);
    if (i >= 0 && i < days.length) days[i].attendance += a.status === "present" ? 1 : a.status === "half" ? 0.5 : 0;
    if (a.paid && i >= 0 && i < days.length) days[i].expense += a.amount;
  }
  for (const d of days) d.profit = d.income - d.expense;
  return days;
}

/** Group by month key YYYY-MM for last N months. */
export function bucketByMonth(
  months: number,
  payments: Payment[],
  expenses: Expense[],
  irrigations: Irrigation[],
  attendance: Attendance[],
): Bucket[] {
  const now = new Date();
  const buckets: Bucket[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({
      key: d.toLocaleString("en-IN", { month: "short" }),
      ts: d.getTime(),
      income: 0,
      expense: 0,
      profit: 0,
      irrigations: 0,
      bigha: 0,
      attendance: 0,
    });
  }
  const monthKey = (ts: number) => {
    const d = new Date(ts);
    return `${d.getFullYear()}-${d.getMonth()}`;
  };
  const map = new Map<string, Bucket>();
  for (const b of buckets) {
    const d = new Date(b.ts);
    map.set(`${d.getFullYear()}-${d.getMonth()}`, b);
  }
  for (const p of payments) {
    if (p.direction !== "received") continue;
    const b = map.get(monthKey(p.occurredAt));
    if (b) b.income += p.amount;
  }
  for (const e of expenses) {
    const b = map.get(monthKey(e.occurredAt));
    if (b) b.expense += e.amount;
  }
  for (const r of irrigations) {
    const b = map.get(monthKey(r.entryDate ?? r.startedAt));
    if (b) {
      b.irrigations += 1;
      b.bigha += r.bigha || 0;
    }
  }
  for (const a of attendance) {
    const b = map.get(monthKey(a.date));
    if (b) {
      b.attendance += a.status === "present" ? 1 : a.status === "half" ? 0.5 : 0;
      if (a.paid) b.expense += a.amount;
    }
  }
  for (const b of buckets) b.profit = b.income - b.expense;
  return buckets;
}

// ─────────────────────────────────────────────────────────────────────────────
// Farmer / Village / Motor analytics
// ─────────────────────────────────────────────────────────────────────────────
export interface FarmerRow {
  id: UUID;
  name: string;
  villageId?: UUID;
  totalBilled: number;
  totalPaid: number;
  currentDue: number;
  totalIrrigations: number;
  lastIrrigationAt: number | null;
}

export function farmerAnalytics(raw: RawDataset): FarmerRow[] {
  const byFarmerIrr = new Map<UUID, Irrigation[]>();
  const byFarmerPay = new Map<UUID, Payment[]>();
  for (const r of raw.irrigations) {
    (byFarmerIrr.get(r.farmerId) ?? byFarmerIrr.set(r.farmerId, []).get(r.farmerId)!).push(r);
  }
  for (const p of raw.payments) {
    (byFarmerPay.get(p.farmerId) ?? byFarmerPay.set(p.farmerId, []).get(p.farmerId)!).push(p);
  }
  return raw.farmers.map((f) => {
    const irrs = byFarmerIrr.get(f.id) ?? [];
    const pays = byFarmerPay.get(f.id) ?? [];
    const { summary } = buildLedger(f, irrs, pays);
    return {
      id: f.id,
      name: f.name,
      villageId: f.villageId,
      totalBilled: summary.totalBilled,
      totalPaid: summary.totalReceived,
      currentDue: summary.currentDue,
      totalIrrigations: summary.totalIrrigations,
      lastIrrigationAt: summary.lastIrrigationAt,
    };
  });
}

export interface VillageRow {
  id: UUID | "none";
  name: string;
  revenue: number;
  farmerCount: number;
  due: number;
}

export function villageRevenue(raw: RawDataset, rows: FarmerRow[]): VillageRow[] {
  const map = new Map<string, VillageRow>();
  const nameOf = (id?: UUID) =>
    id ? raw.villages.find((v) => v.id === id)?.name ?? "—" : "No village";
  for (const r of rows) {
    const id = r.villageId ?? "none";
    const entry =
      map.get(id) ?? { id: id as UUID | "none", name: nameOf(r.villageId), revenue: 0, farmerCount: 0, due: 0 };
    entry.revenue += r.totalPaid;
    entry.farmerCount += 1;
    entry.due += Math.max(0, r.currentDue);
    map.set(id, entry);
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue);
}

export interface MotorRow {
  id: UUID;
  name: string;
  runs: number;
  bigha: number;
  revenue: number;
}

export function motorUsage(raw: RawDataset, irrigations: Irrigation[]): MotorRow[] {
  const map = new Map<UUID, MotorRow>();
  for (const m of raw.motors) map.set(m.id, { id: m.id, name: m.name, runs: 0, bigha: 0, revenue: 0 });
  for (const r of irrigations) {
    const entry = map.get(r.motorId);
    if (!entry) continue;
    entry.runs += 1;
    entry.bigha += r.bigha || 0;
    entry.revenue += r.amount || 0;
  }
  return [...map.values()].sort((a, b) => b.runs - a.runs);
}

// ─────────────────────────────────────────────────────────────────────────────
// Labour analytics (cost comes strictly from attendance, never from expenses)
// ─────────────────────────────────────────────────────────────────────────────
export interface WorkerRow {
  id: UUID;
  name: string;
  daysWorked: number;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  attendancePct: number;
  totalEarned: number;
  totalAdvances: number;
  totalPayments: number;
  totalPaid: number;
  pending: number;
}

export function workerAnalytics(
  raw: RawDataset,
  attendance: Attendance[],
  workerPayments: WorkerPayment[] = [],
): WorkerRow[] {
  const workerMap = new Map<UUID, Worker>(raw.workers.map((w) => [w.id, w]));
  const map = new Map<UUID, WorkerRow>();
  for (const w of raw.workers) {
    if (w.deletedAt !== null) continue;
    map.set(w.id, {
      id: w.id,
      name: w.name,
      daysWorked: 0,
      presentDays: 0,
      halfDays: 0,
      absentDays: 0,
      attendancePct: 0,
      totalEarned: 0,
      totalAdvances: 0,
      totalPayments: 0,
      totalPaid: 0,
      pending: 0,
    });
  }

  const seenAtt = new Set<UUID>();
  for (const a of attendance) {
    if (a.deletedAt !== null) continue;
    if (seenAtt.has(a.id)) continue;
    seenAtt.add(a.id);

    const entry = map.get(a.workerId);
    const worker = workerMap.get(a.workerId);
    if (!entry || !worker) continue;

    const resolved = resolveAttendanceFields(a, worker);
    if (a.status === "present") entry.presentDays += 1;
    else if (a.status === "half") entry.halfDays += 1;
    else entry.absentDays += 1;
    entry.daysWorked = Math.round((entry.daysWorked + resolved.dayFraction) * 100) / 100;
    entry.totalEarned = roundWageAmount(entry.totalEarned + resolved.wageAmount);
  }

  const seenPay = new Set<UUID>();
  for (const p of workerPayments) {
    if (p.deletedAt !== null) continue;
    if (seenPay.has(p.id)) continue;
    seenPay.add(p.id);

    const entry = map.get(p.workerId);
    if (!entry) continue;
    if (p.type === "advance") {
      entry.totalAdvances = roundWageAmount(entry.totalAdvances + p.amount);
    } else {
      entry.totalPayments = roundWageAmount(entry.totalPayments + p.amount);
    }
    entry.totalPaid = roundWageAmount(entry.totalAdvances + entry.totalPayments);
  }

  for (const w of map.values()) {
    const total = w.presentDays + w.halfDays + w.absentDays;
    w.attendancePct = total
      ? Math.round(((w.presentDays + w.halfDays * 0.5) / total) * 100)
      : 0;
    w.pending = roundWageAmount(w.totalEarned - w.totalPaid);
  }
  return [...map.values()].sort(
    (a, b) => b.totalEarned - a.totalEarned || b.totalPaid - a.totalPaid || a.name.localeCompare(b.name),
  );
}

export interface SiteCostRow {
  siteType: SiteType;
  label: string;
  entriesCount: number;
  totalDays: number;
  totalCost: number;
}

export function labourCostBySite(
  raw: RawDataset,
  attendance: Attendance[],
): SiteCostRow[] {
  const workerMap = new Map<UUID, Worker>(
    raw.workers.filter((w) => w.deletedAt === null).map((w) => [w.id, w]),
  );
  const activeEntries = attendance.filter(
    (a) => a.deletedAt === null && workerMap.has(a.workerId),
  );
  if (activeEntries.length === 0) return [];

  const buckets = new Map<SiteType, SiteCostRow>();
  for (const site of ["khet", "ghar", "dukan", "other"] as SiteType[]) {
    buckets.set(site, {
      siteType: site,
      label: siteTypeLabel(site) || "Other",
      entriesCount: 0,
      totalDays: 0,
      totalCost: 0,
    });
  }

  const seen = new Set<UUID>();
  for (const a of activeEntries) {
    if (seen.has(a.id)) continue;
    seen.add(a.id);
    const worker = workerMap.get(a.workerId);
    const res = resolveAttendanceFields(a, worker);
    const site: SiteType = res.siteType ?? "other";
    const row = buckets.get(site)!;
    row.entriesCount += 1;
    row.totalDays = Math.round((row.totalDays + res.dayFraction) * 100) / 100;
    row.totalCost = roundWageAmount(row.totalCost + res.wageAmount);
  }

  return [...buckets.values()].sort((a, b) => b.totalCost - a.totalCost);
}

export interface WorkTypeCostRow {
  workType: string;
  entriesCount: number;
  totalDays: number;
  totalCost: number;
}

export function labourCostByWorkType(
  raw: RawDataset,
  attendance: Attendance[],
): WorkTypeCostRow[] {
  const workerMap = new Map<UUID, Worker>(
    raw.workers.filter((w) => w.deletedAt === null).map((w) => [w.id, w]),
  );
  const map = new Map<string, WorkTypeCostRow>();
  const seen = new Set<UUID>();

  for (const a of attendance) {
    if (a.deletedAt !== null) continue;
    if (seen.has(a.id)) continue;
    const worker = workerMap.get(a.workerId);
    if (!worker) continue;
    seen.add(a.id);

    const res = resolveAttendanceFields(a, worker);
    const rawLabel = res.workType?.trim();
    const key = rawLabel ? rawLabel.toLowerCase() : "__unspecified";
    const displayLabel = rawLabel || "Other / Unspecified";

    const existing = map.get(key) ?? {
      workType: displayLabel,
      entriesCount: 0,
      totalDays: 0,
      totalCost: 0,
    };
    existing.entriesCount += 1;
    existing.totalDays =
      Math.round((existing.totalDays + res.dayFraction) * 100) / 100;
    existing.totalCost = roundWageAmount(existing.totalCost + res.wageAmount);
    map.set(key, existing);
  }

  return [...map.values()].sort(
    (a, b) => b.totalCost - a.totalCost || a.workType.localeCompare(b.workType),
  );
}

export interface BaakiMazdooriRow {
  workerId: UUID;
  name: string;
  phone?: string;
  villageName?: string;
  totalEarned: number;
  totalAdvances: number;
  totalPayments: number;
  balance: number;
}

export function baakiMazdooriAnalytics(
  raw: RawDataset,
  filterWorkerId?: UUID,
): {
  owedWorkers: BaakiMazdooriRow[];
  advanceReceivableWorkers: BaakiMazdooriRow[];
  totalOwed: number;
  totalReceivable: number;
} {
  const villageMap = new Map(
    raw.villages.filter((v) => v.deletedAt === null).map((v) => [v.id, v.name]),
  );
  const attByWorker = new Map<UUID, Attendance[]>();
  for (const a of raw.attendance) {
    if (a.deletedAt !== null) continue;
    const list = attByWorker.get(a.workerId) ?? [];
    list.push(a);
    attByWorker.set(a.workerId, list);
  }
  const payByWorker = new Map<UUID, WorkerPayment[]>();
  for (const p of raw.workerPayments) {
    if (p.deletedAt !== null) continue;
    const list = payByWorker.get(p.workerId) ?? [];
    list.push(p);
    payByWorker.set(p.workerId, list);
  }

  const owedWorkers: BaakiMazdooriRow[] = [];
  const advanceReceivableWorkers: BaakiMazdooriRow[] = [];
  let totalOwed = 0;
  let totalReceivable = 0;

  for (const w of raw.workers) {
    if (w.deletedAt !== null) continue;
    if (filterWorkerId && w.id !== filterWorkerId) continue;

    const { summary } = buildWorkerLedger(
      w,
      attByWorker.get(w.id) ?? [],
      payByWorker.get(w.id) ?? [],
    );

    const row: BaakiMazdooriRow = {
      workerId: w.id,
      name: w.name,
      phone: w.phone,
      villageName: w.villageId ? villageMap.get(w.villageId) : undefined,
      totalEarned: summary.totalEarned,
      totalAdvances: summary.totalAdvances,
      totalPayments: summary.totalPayments,
      balance: summary.balance,
    };

    if (summary.balance > 0) {
      owedWorkers.push(row);
      totalOwed = roundWageAmount(totalOwed + summary.balance);
    } else if (summary.balance < 0) {
      advanceReceivableWorkers.push(row);
      totalReceivable = roundWageAmount(
        totalReceivable + Math.abs(summary.balance),
      );
    }
  }

  owedWorkers.sort(
    (a, b) => b.balance - a.balance || a.name.localeCompare(b.name),
  );
  advanceReceivableWorkers.sort(
    (a, b) => a.balance - b.balance || a.name.localeCompare(b.name),
  );

  return {
    owedWorkers,
    advanceReceivableWorkers,
    totalOwed,
    totalReceivable,
  };
}
