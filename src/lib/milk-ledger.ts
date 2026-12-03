/**
 * Pure ledger and monthly summary calculations for Doodh (Milk) Hisab.
 *
 * Balance formula:
 *   Balance = (value of milk OUT sent to party)
 *           - (value of milk IN received from party)
 *           + (payments paid to party)
 *           - (payments received from party)
 *
 * Interpretation:
 *   balance > 0 => "Party se lena hai"
 *   balance < 0 => "Party ko dena hai"
 *   balance = 0 => "Hisab clear hai"
 */

import type {
  MilkEntry,
  MilkParty,
  MilkPayment,
  Timestamp,
  UUID,
} from "@/lib/db/types";

export type MilkLedgerItem =
  | {
      id: string;
      kind: "entry";
      occurredAt: Timestamp;
      delta: number;
      runningBalance: number;
      entry: MilkEntry;
    }
  | {
      id: string;
      kind: "payment";
      occurredAt: Timestamp;
      delta: number;
      runningBalance: number;
      payment: MilkPayment;
    };

export interface MilkPartySummary {
  totalLitresIn: number;
  totalLitresOut: number;
  totalAmountIn: number;
  totalAmountOut: number;
  totalPaidToParty: number;
  totalReceivedFromParty: number;
  balance: number;
  entriesCount: number;
  paymentsCount: number;
}

export interface MilkBalanceLabel {
  status: "lena" | "dena" | "clear";
  label: string;
  absAmount: number;
}

export interface MilkMonthlyPartyRow {
  party: MilkParty;
  summary: MilkPartySummary;
}

export interface MilkMonthlySummary {
  monthKey: string;
  monthLabel: string;
  totals: MilkPartySummary;
  partyRows: MilkMonthlyPartyRow[];
}

function normalizeZero(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function describeMilkBalance(balance: number): MilkBalanceLabel {
  const clean = normalizeZero(balance);
  if (clean > 0) {
    return {
      status: "lena",
      label: "Party se lena hai",
      absAmount: clean,
    };
  }
  if (clean < 0) {
    return {
      status: "dena",
      label: "Party ko dena hai",
      absAmount: Math.abs(clean),
    };
  }
  return {
    status: "clear",
    label: "Hisab clear hai",
    absAmount: 0,
  };
}

export function buildMilkLedger(
  entries: MilkEntry[],
  payments: MilkPayment[],
): { items: MilkLedgerItem[]; summary: MilkPartySummary } {
  const raw: (
    | Omit<Extract<MilkLedgerItem, { kind: "entry" }>, "runningBalance">
    | Omit<Extract<MilkLedgerItem, { kind: "payment" }>, "runningBalance">
  )[] = [];

  let totalLitresIn = 0;
  let totalLitresOut = 0;
  let totalAmountIn = 0;
  let totalAmountOut = 0;
  let totalPaidToParty = 0;
  let totalReceivedFromParty = 0;

  const seenEntryIds = new Set<UUID>();
  for (const e of entries) {
    if (e.deletedAt !== null) continue;
    if (seenEntryIds.has(e.id)) continue;
    seenEntryIds.add(e.id);

    if (e.direction === "OUT") {
      totalLitresOut += e.quantityLitres;
      totalAmountOut += e.amount;
    } else {
      totalLitresIn += e.quantityLitres;
      totalAmountIn += e.amount;
    }

    raw.push({
      id: `entry:${e.id}`,
      kind: "entry",
      occurredAt: e.entryDate,
      delta: e.direction === "OUT" ? e.amount : -e.amount,
      entry: e,
    });
  }

  const seenPaymentIds = new Set<UUID>();
  for (const p of payments) {
    if (p.deletedAt !== null) continue;
    if (seenPaymentIds.has(p.id)) continue;
    seenPaymentIds.add(p.id);

    if (p.direction === "paid") {
      totalPaidToParty += p.amount;
    } else {
      totalReceivedFromParty += p.amount;
    }

    raw.push({
      id: `payment:${p.id}`,
      kind: "payment",
      occurredAt: p.occurredAt,
      delta: p.direction === "paid" ? p.amount : -p.amount,
      payment: p,
    });
  }

  // Stable sort chronologically by (timestamp, id) to compute running balance, then reverse for display.
  raw.sort((a, b) => a.occurredAt - b.occurredAt || a.id.localeCompare(b.id));

  let running = 0;
  const items: MilkLedgerItem[] = raw.map((item) => {
    running = normalizeZero(running + item.delta);
    return { ...item, runningBalance: running };
  });
  items.reverse();

  const summary: MilkPartySummary = {
    totalLitresIn: normalizeZero(totalLitresIn),
    totalLitresOut: normalizeZero(totalLitresOut),
    totalAmountIn: normalizeZero(totalAmountIn),
    totalAmountOut: normalizeZero(totalAmountOut),
    totalPaidToParty: normalizeZero(totalPaidToParty),
    totalReceivedFromParty: normalizeZero(totalReceivedFromParty),
    balance: normalizeZero(
      totalAmountOut - totalAmountIn + totalPaidToParty - totalReceivedFromParty,
    ),
    entriesCount: seenEntryIds.size,
    paymentsCount: seenPaymentIds.size,
  };

  return { items, summary };
}

export function getCurrentMonthKey(ts = Date.now()): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function monthKeyToRange(monthKey: string): {
  startMs: number;
  endMs: number;
  label: string;
} {
  const [yStr, mStr] = monthKey.split("-");
  const year = Number(yStr) || new Date().getFullYear();
  const month = (Number(mStr) || 1) - 1;
  const start = new Date(year, month, 1, 0, 0, 0, 0);
  const end = new Date(year, month + 1, 1, 0, 0, 0, 0);
  const label = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
  }).format(start);
  return { startMs: start.getTime(), endMs: end.getTime(), label };
}

export function buildMilkMonthlySummary(
  monthKey: string,
  parties: MilkParty[],
  entries: MilkEntry[],
  payments: MilkPayment[],
  partyIdFilter?: UUID,
): MilkMonthlySummary {
  const { startMs, endMs, label } = monthKeyToRange(monthKey);
  const activeParties = parties.filter(
    (p) => p.deletedAt === null && (!partyIdFilter || p.id === partyIdFilter),
  );
  const partyMap = new Map(activeParties.map((p) => [p.id, p]));

  const entriesByParty = new Map<UUID, MilkEntry[]>();
  const paymentsByParty = new Map<UUID, MilkPayment[]>();
  const filteredEntries: MilkEntry[] = [];
  const filteredPayments: MilkPayment[] = [];

  for (const e of entries) {
    if (e.deletedAt !== null) continue;
    if (!partyMap.has(e.partyId)) continue;
    if (e.entryDate < startMs || e.entryDate >= endMs) continue;
    filteredEntries.push(e);
    const list = entriesByParty.get(e.partyId) ?? [];
    list.push(e);
    entriesByParty.set(e.partyId, list);
  }

  for (const p of payments) {
    if (p.deletedAt !== null) continue;
    if (!partyMap.has(p.partyId)) continue;
    if (p.occurredAt < startMs || p.occurredAt >= endMs) continue;
    filteredPayments.push(p);
    const list = paymentsByParty.get(p.partyId) ?? [];
    list.push(p);
    paymentsByParty.set(p.partyId, list);
  }

  const { summary: totals } = buildMilkLedger(filteredEntries, filteredPayments);

  const partyRows: MilkMonthlyPartyRow[] = activeParties
    .map((party) => {
      const { summary } = buildMilkLedger(
        entriesByParty.get(party.id) ?? [],
        paymentsByParty.get(party.id) ?? [],
      );
      return { party, summary };
    })
    .filter(
      (row) => row.summary.entriesCount > 0 || row.summary.paymentsCount > 0,
    )
    .sort((a, b) => a.party.name.localeCompare(b.party.name));

  return {
    monthKey,
    monthLabel: label,
    totals,
    partyRows,
  };
}

export function formatLitres(litres: number): string {
  const clean = normalizeZero(litres);
  return `${Number(clean.toFixed(2))} L`;
}
