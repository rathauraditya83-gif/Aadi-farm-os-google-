import { getDb } from "@/lib/db/client";
import { newId } from "@/lib/db/repositories/base";
import type {
  Attendance,
  AttendancePayType,
  AttendanceStatus,
  SiteType,
  UUID,
  Worker,
  WageType,
  WorkerPayment,
  WorkerPaymentType,
} from "@/lib/db/types";
import { startOfLocalDay } from "@/lib/format";
import { getCurrentMonthKey, monthKeyToRange } from "@/lib/milk-ledger";

export const SITE_TYPES: readonly { value: SiteType; label: string }[] = [
  { value: "khet", label: "Khet" },
  { value: "ghar", label: "Ghar" },
  { value: "dukan", label: "Dukan" },
  { value: "other", label: "Other" },
] as const;

export const DEFAULT_WORK_SUGGESTIONS: readonly string[] = [
  "ganna katai",
  "ganna bandhai",
  "sinchai",
  "nirai-gudai",
  "khet taiyari",
  "katai",
  "ghar ka kaam",
] as const;

export function siteTypeLabel(site?: SiteType): string {
  switch (site) {
    case "ghar":
      return "Ghar";
    case "khet":
      return "Khet";
    case "dukan":
      return "Dukan";
    case "other":
      return "Other";
    default:
      return "";
  }
}

export function roundWageAmount(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface ResolvedAttendance {
  dayFraction: number;
  rateSnapshot: number;
  payType: AttendancePayType;
  quantity?: number;
  wageAmount: number;
  siteType?: SiteType;
  workType?: string;
  notes: string;
  batchId?: UUID;
}

/**
 * Normalizes both legacy attendance records (missing optional fields) and
 * enriched attendance records cleanly. Old `present` entries default to full day (1)
 * at the recorded rate snapshot or worker's default wage.
 */
export function resolveAttendanceFields(
  entry: Attendance,
  worker?: Worker,
): ResolvedAttendance {
  const defaultFraction =
    entry.status === "half" ? 0.5 : entry.status === "absent" ? 0 : 1;
  const dayFraction =
    typeof entry.dayFraction === "number" && Number.isFinite(entry.dayFraction)
      ? entry.dayFraction
      : defaultFraction;

  const fallbackRate = worker?.defaultWage ?? 0;
  const rateSnapshot =
    typeof entry.rate === "number" && Number.isFinite(entry.rate)
      ? entry.rate
      : typeof entry.wageSnapshot === "number" &&
          Number.isFinite(entry.wageSnapshot) &&
          (entry.wageSnapshot > 0 || entry.status === "absent")
        ? entry.wageSnapshot
        : fallbackRate;

  const payType: AttendancePayType = entry.payType ?? "daily";
  const wageAmount =
    typeof entry.wageAmount === "number" && Number.isFinite(entry.wageAmount)
      ? entry.wageAmount
      : typeof entry.amount === "number" &&
          Number.isFinite(entry.amount) &&
          (entry.amount > 0 || entry.status === "absent" || dayFraction === 0)
        ? entry.amount
        : roundWageAmount(dayFraction * rateSnapshot);

  return {
    dayFraction,
    rateSnapshot,
    payType,
    quantity: entry.quantity,
    wageAmount,
    siteType: entry.siteType,
    workType: entry.workType,
    notes: entry.notes ?? entry.remarks ?? "",
    batchId: entry.batchId,
  };
}

export function deriveStatus(
  payType: AttendancePayType,
  dayFraction: number,
  wageAmount: number,
): AttendanceStatus {
  if (payType === "piece") {
    return wageAmount > 0 ? "present" : "absent";
  }
  if (dayFraction <= 0) return "absent";
  if (dayFraction > 0 && dayFraction <= 0.5) return "half";
  return "present";
}

export function collectWorkTypeSuggestions(entries: Attendance[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  const sorted = [...entries].sort((a, b) => b.updatedAt - a.updatedAt);
  for (const e of sorted) {
    const trimmed = e.workType?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      ordered.push(trimmed);
    }
  }
  for (const preset of DEFAULT_WORK_SUGGESTIONS) {
    const key = preset.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      ordered.push(preset);
    }
  }
  return ordered;
}

export interface WorkerInput {
  name: string;
  phone?: string;
  villageId?: UUID;
  skill?: string;
  wageType: WageType;
  defaultWage: number;
  linkedFarmerId?: UUID;
}

function validateWorkerInput(input: WorkerInput): void {
  if (!input.name.trim()) {
    throw new Error("Majdoor ka naam zaroori hai.");
  }
  if (!Number.isFinite(input.defaultWage) || input.defaultWage < 0) {
    throw new Error("Sahi daily wage darj karein.");
  }
}

export async function createWorker(input: WorkerInput): Promise<Worker> {
  validateWorkerInput(input);
  const db = getDb();
  const ts = Date.now();
  return db.transaction("rw", [db.workers, db.villages, db.farmers], async () => {
    if (input.villageId) {
      const village = await db.villages.get(input.villageId);
      if (!village || village.deletedAt !== null) {
        throw new Error("Chuna gaya gaon maujood nahi hai.");
      }
    }
    if (input.linkedFarmerId) {
      const farmer = await db.farmers.get(input.linkedFarmerId);
      if (!farmer || farmer.deletedAt !== null) {
        throw new Error("Linked farmer active nahi hai.");
      }
    }
    const created: Worker = {
      id: newId(),
      name: input.name.trim(),
      phone: input.phone?.trim() || undefined,
      villageId: input.villageId || undefined,
      skill: input.skill?.trim() || undefined,
      wageType: input.wageType,
      defaultWage: input.defaultWage,
      linkedFarmerId: input.linkedFarmerId || undefined,
      active: true,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    await db.workers.add(created);
    return created;
  });
}

export async function updateWorker(id: UUID, input: WorkerInput): Promise<Worker> {
  validateWorkerInput(input);
  const db = getDb();
  return db.transaction("rw", [db.workers, db.villages, db.farmers], async () => {
    const current = await db.workers.get(id);
    if (!current || current.deletedAt !== null) {
      throw new Error("Yeh majdoor active nahi hai.");
    }
    if (input.villageId) {
      const village = await db.villages.get(input.villageId);
      if (!village || village.deletedAt !== null) {
        throw new Error("Chuna gaya gaon maujood nahi hai.");
      }
    }
    if (input.linkedFarmerId) {
      const farmer = await db.farmers.get(input.linkedFarmerId);
      if (!farmer || farmer.deletedAt !== null) {
        throw new Error("Linked farmer active nahi hai.");
      }
    }
    const updated: Worker = {
      ...current,
      id: current.id,
      name: input.name.trim(),
      phone: input.phone?.trim() || undefined,
      villageId: input.villageId || undefined,
      skill: input.skill?.trim() || undefined,
      wageType: input.wageType,
      defaultWage: input.defaultWage,
      linkedFarmerId: input.linkedFarmerId || undefined,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
    };
    await db.workers.put(updated);
    return updated;
  });
}

export async function softDeleteWorker(id: UUID): Promise<Worker> {
  const db = getDb();
  return db.transaction("rw", [db.workers], async () => {
    const current = await db.workers.get(id);
    if (!current) throw new Error("Majdoor record nahi mila.");
    if (current.deletedAt !== null) return current;
    const ts = Date.now();
    const updated: Worker = {
      ...current,
      deletedAt: ts,
      updatedAt: ts,
    };
    await db.workers.put(updated);
    return updated;
  });
}

export async function restoreWorker(id: UUID): Promise<Worker> {
  const db = getDb();
  return db.transaction("rw", [db.workers], async () => {
    const current = await db.workers.get(id);
    if (!current) throw new Error("Majdoor record nahi mila.");
    if (current.deletedAt === null) return current;
    const updated: Worker = {
      ...current,
      id: current.id,
      deletedAt: null,
      updatedAt: Date.now(),
    };
    await db.workers.put(updated);
    return updated;
  });
}

export async function hardDeleteLabourRecord(): Promise<never> {
  throw new Error(
    "Hard delete is blocked for Labour workers and attendance; use soft delete / Trash instead.",
  );
}

export interface AttendanceEntryInput {
  workerId: UUID;
  date: number;
  siteType?: SiteType;
  workType?: string;
  payType?: AttendancePayType;
  dayFraction?: number;
  quantity?: number;
  rate: number;
  wageAmount: number;
  paid?: boolean;
  notes?: string;
  batchId?: UUID;
}

function validateAttendanceInput(input: AttendanceEntryInput): void {
  if (!Number.isSafeInteger(input.date) || input.date < 0) {
    throw new Error("Sahi date chunein.");
  }
  if (!Number.isFinite(input.rate) || input.rate < 0) {
    throw new Error("Rate negative nahi ho sakta.");
  }
  if (!Number.isFinite(input.wageAmount) || input.wageAmount < 0) {
    throw new Error("Wage amount negative nahi ho sakta.");
  }
  if (
    input.dayFraction !== undefined &&
    (!Number.isFinite(input.dayFraction) || input.dayFraction < 0)
  ) {
    throw new Error("Day fraction negative nahi ho sakta.");
  }
  if (
    input.quantity !== undefined &&
    (!Number.isFinite(input.quantity) || input.quantity < 0)
  ) {
    throw new Error("Quantity negative nahi ho sakti.");
  }
}

export async function createAttendanceEntry(
  input: AttendanceEntryInput,
): Promise<Attendance> {
  validateAttendanceInput(input);
  const db = getDb();
  const normalizedDate = startOfLocalDay(input.date);
  return db.transaction("rw", [db.workers, db.attendance], async () => {
    const worker = await db.workers.get(input.workerId);
    if (!worker || worker.deletedAt !== null) {
      throw new Error("Yeh majdoor active nahi hai.");
    }
    const payType: AttendancePayType = input.payType ?? "daily";
    const dayFraction =
      input.dayFraction !== undefined
        ? input.dayFraction
        : payType === "piece"
          ? 1
          : 1;
    const wageAmount = roundWageAmount(input.wageAmount);
    const rateSnapshot = roundWageAmount(input.rate);
    const status = deriveStatus(payType, dayFraction, wageAmount);
    const ts = Date.now();
    const notes = input.notes?.trim() || undefined;

    const created: Attendance = {
      id: newId(),
      workerId: worker.id,
      date: normalizedDate,
      status,
      wageSnapshot: rateSnapshot,
      amount: wageAmount,
      paid: Boolean(input.paid),
      dayFraction,
      siteType: input.siteType,
      workType: input.workType?.trim() || undefined,
      payType,
      quantity: input.quantity,
      rate: rateSnapshot,
      wageAmount,
      notes,
      remarks: notes,
      batchId: input.batchId || undefined,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    await db.attendance.add(created);
    return created;
  });
}

export async function updateAttendanceEntry(
  id: UUID,
  input: AttendanceEntryInput,
): Promise<Attendance> {
  validateAttendanceInput(input);
  const db = getDb();
  const normalizedDate = startOfLocalDay(input.date);
  return db.transaction("rw", [db.workers, db.attendance], async () => {
    const current = await db.attendance.get(id);
    if (!current || current.deletedAt !== null) {
      throw new Error("Yeh hazri entry active nahi hai.");
    }
    const worker = await db.workers.get(input.workerId);
    if (!worker || worker.deletedAt !== null) {
      throw new Error("Chuna gaya majdoor active nahi hai.");
    }
    const payType: AttendancePayType = input.payType ?? current.payType ?? "daily";
    const dayFraction =
      input.dayFraction !== undefined
        ? input.dayFraction
        : resolveAttendanceFields(current, worker).dayFraction;
    const wageAmount = roundWageAmount(input.wageAmount);
    const rateSnapshot = roundWageAmount(input.rate);
    const status = deriveStatus(payType, dayFraction, wageAmount);
    const notes = input.notes?.trim() || undefined;

    const updated: Attendance = {
      ...current,
      id: current.id,
      workerId: worker.id,
      date: normalizedDate,
      status,
      wageSnapshot: rateSnapshot,
      amount: wageAmount,
      paid: Boolean(input.paid),
      dayFraction,
      siteType: input.siteType,
      workType: input.workType?.trim() || undefined,
      payType,
      quantity: input.quantity,
      rate: rateSnapshot,
      wageAmount,
      notes,
      remarks: notes,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
    };
    await db.attendance.put(updated);
    return updated;
  });
}

export async function setAttendancePaid(
  id: UUID,
  paid: boolean,
): Promise<Attendance> {
  const db = getDb();
  return db.transaction("rw", [db.attendance], async () => {
    const current = await db.attendance.get(id);
    if (!current || current.deletedAt !== null) {
      throw new Error("Hazri record nahi mila.");
    }
    const updated: Attendance = {
      ...current,
      paid,
      updatedAt: Date.now(),
    };
    await db.attendance.put(updated);
    return updated;
  });
}

export async function softDeleteAttendance(id: UUID): Promise<Attendance> {
  const db = getDb();
  return db.transaction("rw", [db.attendance], async () => {
    const current = await db.attendance.get(id);
    if (!current) throw new Error("Hazri record nahi mila.");
    if (current.deletedAt !== null) return current;
    const ts = Date.now();
    const updated: Attendance = {
      ...current,
      deletedAt: ts,
      updatedAt: ts,
    };
    await db.attendance.put(updated);
    return updated;
  });
}

export async function restoreAttendance(id: UUID): Promise<Attendance> {
  const db = getDb();
  return db.transaction("rw", [db.attendance, db.workers], async () => {
    const current = await db.attendance.get(id);
    if (!current) throw new Error("Hazri record nahi mila.");
    const worker = await db.workers.get(current.workerId);
    if (!worker || worker.deletedAt !== null) {
      throw new Error(
        `Is hazri ko restore karne se pehle majdoor "${worker?.name ?? "Unknown"}" ko Trash se restore karein.`,
      );
    }
    if (current.deletedAt === null) return current;
    const updated: Attendance = {
      ...current,
      id: current.id,
      deletedAt: null,
      updatedAt: Date.now(),
    };
    await db.attendance.put(updated);
    return updated;
  });
}

export interface QuickToggleResult {
  action: "created" | "updated" | "softDeleted";
  record: Attendance;
}

/**
 * Quick daily status toggle — NEVER hard-deletes.
 * - No entry on date -> creates a new entry snapshotting worker.defaultWage.
 * - Tapping a different status -> updates existing entry keeping its rate snapshot & bumping updatedAt.
 * - Tapping same active status -> soft-deletes (deletedAt) so history is kept and Undo restores original ID.
 */
export async function toggleQuickAttendance(
  worker: Worker,
  dateTs: number,
  targetStatus: AttendanceStatus,
  existingPrimary?: Attendance,
): Promise<QuickToggleResult> {
  const db = getDb();
  const dayStart = startOfLocalDay(dateTs);

  return db.transaction("rw", [db.workers, db.attendance], async () => {
    const liveWorker = await db.workers.get(worker.id);
    if (!liveWorker || liveWorker.deletedAt !== null) {
      throw new Error("Yeh majdoor active nahi hai.");
    }

    const current = existingPrimary
      ? await db.attendance.get(existingPrimary.id)
      : undefined;
    const activeExisting =
      current && current.deletedAt === null ? current : undefined;

    if (activeExisting) {
      if (activeExisting.status === targetStatus) {
        const ts = Date.now();
        const softDeleted: Attendance = {
          ...activeExisting,
          deletedAt: ts,
          updatedAt: ts,
        };
        await db.attendance.put(softDeleted);
        return { action: "softDeleted", record: softDeleted };
      }

      const resolved = resolveAttendanceFields(activeExisting, liveWorker);
      const nextFraction =
        targetStatus === "present" ? 1 : targetStatus === "half" ? 0.5 : 0;
      const rateSnapshot = resolved.rateSnapshot;
      const nextAmount = roundWageAmount(rateSnapshot * nextFraction);
      const updated: Attendance = {
        ...activeExisting,
        status: targetStatus,
        dayFraction: nextFraction,
        payType: activeExisting.payType ?? "daily",
        wageSnapshot: rateSnapshot,
        rate: activeExisting.rate ?? rateSnapshot,
        amount: nextAmount,
        wageAmount: nextAmount,
        updatedAt: Date.now(),
      };
      await db.attendance.put(updated);
      return { action: "updated", record: updated };
    }

    const dayFraction =
      targetStatus === "present" ? 1 : targetStatus === "half" ? 0.5 : 0;
    const rateSnapshot = liveWorker.defaultWage;
    const amount = roundWageAmount(rateSnapshot * dayFraction);
    const ts = Date.now();
    const created: Attendance = {
      id: newId(),
      workerId: liveWorker.id,
      date: dayStart,
      status: targetStatus,
      dayFraction,
      payType: "daily",
      wageSnapshot: rateSnapshot,
      rate: rateSnapshot,
      amount,
      wageAmount: amount,
      paid: false,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    await db.attendance.add(created);
    return { action: "created", record: created };
  });
}

export interface GroupWorkerSelection {
  workerId: UUID;
  dayFraction: number;
  rate: number;
}

export interface GroupFractionWarning {
  workerId: UUID;
  workerName: string;
  existingFraction: number;
  addingFraction: number;
  totalFraction: number;
}

export function findGroupFractionWarnings(
  selections: GroupWorkerSelection[],
  workersById: Map<UUID, Worker>,
  existingDayEntries: Attendance[],
): GroupFractionWarning[] {
  const existingSumByWorker = new Map<UUID, number>();
  for (const entry of existingDayEntries) {
    if (entry.deletedAt !== null) continue;
    const worker = workersById.get(entry.workerId);
    const frac = resolveAttendanceFields(entry, worker).dayFraction;
    existingSumByWorker.set(
      entry.workerId,
      (existingSumByWorker.get(entry.workerId) ?? 0) + frac,
    );
  }

  const warnings: GroupFractionWarning[] = [];
  for (const sel of selections) {
    const existingFraction =
      Math.round((existingSumByWorker.get(sel.workerId) ?? 0) * 100) / 100;
    const totalFraction =
      Math.round((existingFraction + sel.dayFraction) * 100) / 100;
    if (totalFraction > 1.5) {
      warnings.push({
        workerId: sel.workerId,
        workerName: workersById.get(sel.workerId)?.name ?? "Worker",
        existingFraction,
        addingFraction: sel.dayFraction,
        totalFraction,
      });
    }
  }
  return warnings;
}

export interface GroupBatchInput {
  date: number;
  siteType: SiteType;
  workType?: string;
  notes?: string;
  paid?: boolean;
  items: GroupWorkerSelection[];
}

export async function createGroupAttendanceBatch(
  input: GroupBatchInput,
): Promise<{ batchId: UUID; entries: Attendance[] }> {
  if (!Number.isSafeInteger(input.date) || input.date < 0) {
    throw new Error("Sahi date chunein.");
  }
  if (input.items.length === 0) {
    throw new Error("Kam se kam ek majdoor chunein.");
  }

  const db = getDb();
  const dayStart = startOfLocalDay(input.date);
  const batchId = newId();
  const workType = input.workType?.trim() || undefined;
  const notes = input.notes?.trim() || undefined;
  const ts = Date.now();

  return db.transaction("rw", [db.workers, db.attendance], async () => {
    const created: Attendance[] = [];
    for (const item of input.items) {
      const worker = await db.workers.get(item.workerId);
      if (!worker || worker.deletedAt !== null) {
        throw new Error("Chuna gaya majdoor active nahi hai.");
      }
      if (!Number.isFinite(item.dayFraction) || item.dayFraction <= 0) {
        throw new Error(`${worker.name} ka fraction 0 se zyada hona chahiye.`);
      }
      if (!Number.isFinite(item.rate) || item.rate < 0) {
        throw new Error(`${worker.name} ka rate valid nahi hai.`);
      }
      const rateSnapshot = roundWageAmount(item.rate);
      const wageAmount = roundWageAmount(item.dayFraction * rateSnapshot);
      const status = deriveStatus("daily", item.dayFraction, wageAmount);
      const row: Attendance = {
        id: newId(),
        workerId: worker.id,
        date: dayStart,
        status,
        wageSnapshot: rateSnapshot,
        amount: wageAmount,
        paid: Boolean(input.paid),
        dayFraction: item.dayFraction,
        siteType: input.siteType,
        workType,
        payType: "daily",
        rate: rateSnapshot,
        wageAmount,
        notes,
        remarks: notes,
        batchId,
        createdAt: ts,
        updatedAt: ts,
        deletedAt: null,
      };
      created.push(row);
    }
    await db.attendance.bulkAdd(created);
    return { batchId, entries: created };
  });
}

export interface WorkerMonthSummary {
  monthKey: string;
  monthLabel: string;
  entries: Attendance[];
  totalDays: number;
  totalEarned: number;
  paidAmount: number;
  pendingAmount: number;
  lifetimeEarned: number;
}

export function buildWorkerMonthSummary(
  worker: Worker,
  allWorkerEntries: Attendance[],
  monthKey: string | null = getCurrentMonthKey(),
): WorkerMonthSummary {
  const activeEntries = allWorkerEntries.filter((e) => e.deletedAt === null);

  let lifetimeEarned = 0;
  for (const e of activeEntries) {
    lifetimeEarned = roundWageAmount(
      lifetimeEarned + resolveAttendanceFields(e, worker).wageAmount,
    );
  }

  let scoped = activeEntries;
  let monthLabel = "All Time";
  const resolvedKey = monthKey ?? "";
  if (monthKey) {
    const range = monthKeyToRange(monthKey);
    monthLabel = range.label;
    scoped = activeEntries.filter(
      (e) => e.date >= range.startMs && e.date < range.endMs,
    );
  }

  const sorted = [...scoped].sort(
    (a, b) => b.date - a.date || b.createdAt - a.createdAt || a.id.localeCompare(b.id),
  );

  let totalDays = 0;
  let totalEarned = 0;
  let paidAmount = 0;
  let pendingAmount = 0;

  for (const e of sorted) {
    const r = resolveAttendanceFields(e, worker);
    totalDays = Math.round((totalDays + r.dayFraction) * 100) / 100;
    totalEarned = roundWageAmount(totalEarned + r.wageAmount);
    if (e.paid) paidAmount = roundWageAmount(paidAmount + r.wageAmount);
    else pendingAmount = roundWageAmount(pendingAmount + r.wageAmount);
  }

  return {
    monthKey: resolvedKey,
    monthLabel,
    entries: sorted,
    totalDays,
    totalEarned,
    paidAmount,
    pendingAmount,
    lifetimeEarned,
  };
}

export interface WorkerPaymentInput {
  workerId: UUID;
  date: number;
  type: WorkerPaymentType;
  amount: number;
  note?: string;
}

function validateWorkerPaymentInput(input: WorkerPaymentInput): void {
  if (!Number.isSafeInteger(input.date) || input.date < 0) {
    throw new Error("Sahi tarikh chunein.");
  }
  if (input.type !== "advance" && input.type !== "payment") {
    throw new Error("Payment type advance ya payment hona chahiye.");
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("Amount 0 se zyada hona chahiye.");
  }
}

export async function createWorkerPayment(
  input: WorkerPaymentInput,
): Promise<WorkerPayment> {
  validateWorkerPaymentInput(input);
  const db = getDb();
  const normalizedDate = startOfLocalDay(input.date);
  return db.transaction("rw", [db.workers, db.workerPayments], async () => {
    const worker = await db.workers.get(input.workerId);
    if (!worker || worker.deletedAt !== null) {
      throw new Error("Yeh majdoor active nahi hai.");
    }
    const ts = Date.now();
    const created: WorkerPayment = {
      id: newId(),
      workerId: worker.id,
      date: normalizedDate,
      type: input.type,
      amount: roundWageAmount(input.amount),
      note: input.note?.trim() || undefined,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    await db.workerPayments.add(created);
    return created;
  });
}

export async function updateWorkerPayment(
  id: UUID,
  input: WorkerPaymentInput,
): Promise<WorkerPayment> {
  validateWorkerPaymentInput(input);
  const db = getDb();
  const normalizedDate = startOfLocalDay(input.date);
  return db.transaction("rw", [db.workers, db.workerPayments], async () => {
    const current = await db.workerPayments.get(id);
    if (!current || current.deletedAt !== null) {
      throw new Error("Yeh payment / peshgi entry active nahi hai.");
    }
    const worker = await db.workers.get(input.workerId);
    if (!worker || worker.deletedAt !== null) {
      throw new Error("Chuna gaya majdoor active nahi hai.");
    }
    const updated: WorkerPayment = {
      ...current,
      id: current.id,
      workerId: worker.id,
      date: normalizedDate,
      type: input.type,
      amount: roundWageAmount(input.amount),
      note: input.note?.trim() || undefined,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
    };
    await db.workerPayments.put(updated);
    return updated;
  });
}

export async function softDeleteWorkerPayment(id: UUID): Promise<WorkerPayment> {
  const db = getDb();
  return db.transaction("rw", [db.workerPayments], async () => {
    const current = await db.workerPayments.get(id);
    if (!current) throw new Error("Payment record nahi mila.");
    if (current.deletedAt !== null) return current;
    const ts = Date.now();
    const updated: WorkerPayment = {
      ...current,
      deletedAt: ts,
      updatedAt: ts,
    };
    await db.workerPayments.put(updated);
    return updated;
  });
}

export async function restoreWorkerPayment(id: UUID): Promise<WorkerPayment> {
  const db = getDb();
  return db.transaction("rw", [db.workerPayments, db.workers], async () => {
    const current = await db.workerPayments.get(id);
    if (!current) throw new Error("Payment record nahi mila.");
    const worker = await db.workers.get(current.workerId);
    if (!worker || worker.deletedAt !== null) {
      throw new Error(
        `Is payment ko restore karne se pehle majdoor "${worker?.name ?? "Unknown"}" ko Trash se restore karein.`,
      );
    }
    if (current.deletedAt === null) return current;
    const updated: WorkerPayment = {
      ...current,
      id: current.id,
      deletedAt: null,
      updatedAt: Date.now(),
    };
    await db.workerPayments.put(updated);
    return updated;
  });
}

export type WorkerLedgerEntryKind = "earned" | "advance" | "payment";

export interface WorkerLedgerEntry {
  id: string;
  refId: UUID;
  kind: WorkerLedgerEntryKind;
  occurredAt: number;
  /** Positive = earned wage (owed to worker), negative = advance or payment. */
  delta: number;
  label: string;
  subtitle: string;
  runningBalance: number;
}

export interface WorkerLedgerSummary {
  totalEarned: number;
  totalAdvances: number;
  totalPayments: number;
  /** Positive = Majdoor ko dena hai; negative = Majdoor se lena hai (over-advance). */
  balance: number;
}

function normalizeZero(value: number): number {
  const rounded = roundWageAmount(value);
  return Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
}

export function buildWorkerLedger(
  worker: Worker,
  attendanceEntries: Attendance[],
  workerPayments: WorkerPayment[],
): { entries: WorkerLedgerEntry[]; summary: WorkerLedgerSummary } {
  const raw: Omit<WorkerLedgerEntry, "runningBalance">[] = [];

  let totalEarned = 0;
  const seenAttendanceIds = new Set<UUID>();
  for (const a of attendanceEntries) {
    if (a.deletedAt !== null) continue;
    if (a.workerId !== worker.id) continue;
    if (seenAttendanceIds.has(a.id)) continue;
    seenAttendanceIds.add(a.id);

    const res = resolveAttendanceFields(a, worker);
    totalEarned = roundWageAmount(totalEarned + res.wageAmount);

    if (res.wageAmount === 0 && a.status === "absent") continue;

    const parts = [
      siteTypeLabel(res.siteType),
      res.workType,
      res.payType === "piece" && res.quantity !== undefined
        ? `Piece ${res.quantity}`
        : `${res.dayFraction} din`,
      res.notes,
    ].filter(Boolean);

    raw.push({
      id: `att:${a.id}`,
      refId: a.id,
      kind: "earned",
      occurredAt: a.date,
      delta: res.wageAmount,
      label: "Hazri Kamai",
      subtitle: parts.join(" · "),
    });
  }

  let totalAdvances = 0;
  let totalPayments = 0;
  const seenPaymentIds = new Set<UUID>();
  for (const p of workerPayments) {
    if (p.deletedAt !== null) continue;
    if (p.workerId !== worker.id) continue;
    if (seenPaymentIds.has(p.id)) continue;
    seenPaymentIds.add(p.id);

    const amt = roundWageAmount(p.amount);
    if (p.type === "advance") {
      totalAdvances = roundWageAmount(totalAdvances + amt);
    } else {
      totalPayments = roundWageAmount(totalPayments + amt);
    }

    raw.push({
      id: `wpay:${p.id}`,
      refId: p.id,
      kind: p.type,
      occurredAt: p.date,
      delta: -amt,
      label: p.type === "advance" ? "Peshgi (Advance)" : "Payment (Majdoori)",
      subtitle: p.note?.trim() || "",
    });
  }

  // Chronological oldest -> newest, stable sort by (timestamp, then id)
  raw.sort((a, b) => a.occurredAt - b.occurredAt || a.id.localeCompare(b.id));

  let running = 0;
  const entries: WorkerLedgerEntry[] = raw.map((e) => {
    running = normalizeZero(running + e.delta);
    return { ...e, runningBalance: running };
  });
  entries.reverse();

  const balance = normalizeZero(totalEarned - totalAdvances - totalPayments);

  return {
    entries,
    summary: {
      totalEarned: normalizeZero(totalEarned),
      totalAdvances: normalizeZero(totalAdvances),
      totalPayments: normalizeZero(totalPayments),
      balance,
    },
  };
}

export function describeWorkerBalance(balance: number): {
  direction: "payable" | "receivable" | "settled";
  label: string;
  amount: number;
} {
  const clean = normalizeZero(balance);
  if (clean > 0) {
    return {
      direction: "payable",
      label: "Majdoor ko dena hai",
      amount: clean,
    };
  }
  if (clean < 0) {
    return {
      direction: "receivable",
      label: "Majdoor se lena hai",
      amount: Math.abs(clean),
    };
  }
  return {
    direction: "settled",
    label: "Hisab clear hai",
    amount: 0,
  };
}

export function computeLinkedFarmerNet(
  workerBalance: number,
  farmerDue: number,
): {
  /** Positive => farmer owes owner net; negative => owner owes worker/farmer net. */
  netReceivable: number;
  label: string;
  amount: number;
  direction: "receivable" | "payable" | "settled";
} {
  const net = normalizeZero(farmerDue - workerBalance);
  if (net > 0) {
    return {
      netReceivable: net,
      direction: "receivable",
      label: "Net: Kisan / Majdoor se lena hai",
      amount: net,
    };
  }
  if (net < 0) {
    return {
      netReceivable: net,
      direction: "payable",
      label: "Net: Majdoor / Kisan ko dena hai",
      amount: Math.abs(net),
    };
  }
  return {
    netReceivable: 0,
    direction: "settled",
    label: "Net Hisab Clear",
    amount: 0,
  };
}
