/**
 * Farmer ledger — derives a chronological transaction stream and running
 * balance from the irrigation + payment tables. Bills count positive,
 * payments received count negative against the farmer's due.
 *
 * Pure functions only; UI subscribes through `useFarmerLedger`.
 */

import type { Farmer, Irrigation, Payment, Timestamp, UUID } from "@/lib/db/types";

export type LedgerEntryKind = "opening" | "bill" | "payment";

export interface LedgerEntry {
  id: string;
  kind: LedgerEntryKind;
  /** Display timestamp. */
  occurredAt: Timestamp;
  /** Positive = increases due, negative = reduces due. */
  delta: number;
  label: string;
  /** Underlying record id, for navigation / undo. */
  refId?: UUID;
  meta?: Record<string, string | number>;
  /** Running balance after this entry. */
  runningBalance: number;
}

export interface FarmerSummary {
  totalIrrigations: number;
  totalBigha: number;
  totalBilled: number;
  totalReceived: number;
  /** Outstanding due. Positive = farmer owes us. */
  currentDue: number;
  lastIrrigationAt: Timestamp | null;
}

function normalizeZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

export function buildLedger(
  farmer: Farmer,
  irrigations: Irrigation[],
  payments: Payment[],
): { entries: LedgerEntry[]; summary: FarmerSummary } {
  const raw: Omit<LedgerEntry, "runningBalance">[] = [];

  if (farmer.openingBalance && farmer.openingBalance !== 0) {
    raw.push({
      id: `opening:${farmer.id}`,
      kind: "opening",
      occurredAt: farmer.createdAt,
      delta: farmer.openingBalance,
      label: "Opening balance",
    });
  }

  const activeIrrigations: Irrigation[] = [];
  const seenIrrigationIds = new Set<UUID>();
  for (const r of irrigations) {
    if (r.deletedAt !== null) continue;
    if (seenIrrigationIds.has(r.id)) continue;
    seenIrrigationIds.add(r.id);
    activeIrrigations.push(r);
    raw.push({
      id: `bill:${r.id}`,
      kind: "bill",
      occurredAt: r.startedAt ?? r.entryDate ?? r.createdAt,
      delta: r.amount,
      label: "Irrigation bill",
      refId: r.id,
      meta: {
        bigha: r.bigha,
        rate: r.rateSnapshot,
        ...(r.durationMinutes > 0 ? { durationMinutes: r.durationMinutes } : {}),
        ...(r.remarks ? { remarks: r.remarks } : {}),
      },
    });
  }

  const activePayments: Payment[] = [];
  const seenPaymentIds = new Set<UUID>();
  for (const p of payments) {
    if (p.deletedAt !== null) continue;
    if (seenPaymentIds.has(p.id)) continue;
    seenPaymentIds.add(p.id);
    activePayments.push(p);
    const signed = p.direction === "received" ? -p.amount : p.amount;
    raw.push({
      id: `payment:${p.id}`,
      kind: "payment",
      occurredAt: p.occurredAt,
      delta: signed,
      label: p.direction === "received" ? "Payment received" : "Payment paid",
      refId: p.id,
      meta: { method: p.method },
    });
  }

  // Oldest → newest (stable by timestamp, then id) for running balance, then reverse for display.
  raw.sort((a, b) => a.occurredAt - b.occurredAt || a.id.localeCompare(b.id));
  let running = 0;
  const entries: LedgerEntry[] = raw.map((e) => {
    running = normalizeZero(running + e.delta);
    return { ...e, runningBalance: running };
  });
  entries.reverse();

  const summary: FarmerSummary = {
    totalIrrigations: activeIrrigations.length,
    totalBigha: activeIrrigations.reduce((s, r) => s + (r.bigha || 0), 0),
    totalBilled: activeIrrigations.reduce((s, r) => s + (r.amount || 0), 0),
    totalReceived: activePayments
      .filter((p) => p.direction === "received")
      .reduce((s, p) => s + p.amount, 0),
    currentDue: normalizeZero(running),
    lastIrrigationAt:
      activeIrrigations.length === 0
        ? null
        : activeIrrigations.reduce((max, r) => Math.max(max, r.startedAt ?? r.entryDate), 0),
  };

  return { entries, summary };
}
