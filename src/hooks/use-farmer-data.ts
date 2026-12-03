/**
 * Live-query hooks built on dexie-react-hooks.
 * Components read derived farmer state through these instead of touching
 * Dexie directly, so updates anywhere in the app are reflected instantly.
 */

import { useLiveQuery } from "dexie-react-hooks";
import { getDb } from "@/lib/db/client";
import { buildLedger, type FarmerSummary, type LedgerEntry } from "@/lib/ledger";
import type { Farmer, Irrigation, Payment, UUID, Village } from "@/lib/db/types";

const EMPTY_SUMMARY: FarmerSummary = {
  totalIrrigations: 0,
  totalBigha: 0,
  totalBilled: 0,
  totalReceived: 0,
  currentDue: 0,
  lastIrrigationAt: null,
};

export function useFarmers(): Farmer[] | undefined {
  return useLiveQuery(
    () =>
      getDb()
        .farmers.filter((f) => f.deletedAt === null)
        .toArray(),
    [],
  );
}

export function useFarmer(id: UUID | undefined): Farmer | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null;
    const row = await getDb().farmers.get(id);
    if (!row || row.deletedAt !== null) return null;
    return row;
  }, [id]);
}

export function useVillages(): Village[] | undefined {
  return useLiveQuery(
    () => getDb().villages.filter((v) => v.deletedAt === null).toArray(),
    [],
  );
}

export function useFarmerIrrigations(farmerId: UUID | undefined): Irrigation[] | undefined {
  return useLiveQuery(async () => {
    if (!farmerId) return [];
    return getDb()
      .irrigations.where("farmerId")
      .equals(farmerId)
      .filter((r) => r.deletedAt === null)
      .toArray();
  }, [farmerId]);
}

export function useFarmerPayments(farmerId: UUID | undefined): Payment[] | undefined {
  return useLiveQuery(async () => {
    if (!farmerId) return [];
    return getDb()
      .payments.where("farmerId")
      .equals(farmerId)
      .filter((p) => p.deletedAt === null)
      .toArray();
  }, [farmerId]);
}

export interface FarmerLedgerResult {
  entries: LedgerEntry[];
  summary: FarmerSummary;
  loading: boolean;
}

export function useFarmerLedger(farmerId: UUID | undefined): FarmerLedgerResult {
  const farmer = useFarmer(farmerId);
  const irrigations = useFarmerIrrigations(farmerId);
  const payments = useFarmerPayments(farmerId);

  if (!farmer || !irrigations || !payments) {
    return { entries: [], summary: EMPTY_SUMMARY, loading: true };
  }
  const { entries, summary } = buildLedger(farmer, irrigations, payments);
  return { entries, summary, loading: false };
}

/**
 * Build a Map<farmerId, FarmerSummary> across all farmers — used by the
 * farmer list to sort/show due amounts without N+1 queries.
 */
export function useFarmerSummaries(): Map<UUID, FarmerSummary> | undefined {
  return useLiveQuery(async () => {
    const db = getDb();
    const [farmers, irrigations, payments] = await Promise.all([
      db.farmers.filter((f) => f.deletedAt === null).toArray(),
      db.irrigations.filter((r) => r.deletedAt === null).toArray(),
      db.payments.filter((p) => p.deletedAt === null).toArray(),
    ]);
    const byFarmerIrrig = new Map<UUID, Irrigation[]>();
    for (const r of irrigations) {
      const list = byFarmerIrrig.get(r.farmerId) ?? [];
      list.push(r);
      byFarmerIrrig.set(r.farmerId, list);
    }
    const byFarmerPay = new Map<UUID, Payment[]>();
    for (const p of payments) {
      const list = byFarmerPay.get(p.farmerId) ?? [];
      list.push(p);
      byFarmerPay.set(p.farmerId, list);
    }
    const result = new Map<UUID, FarmerSummary>();
    for (const f of farmers) {
      const { summary } = buildLedger(
        f,
        byFarmerIrrig.get(f.id) ?? [],
        byFarmerPay.get(f.id) ?? [],
      );
      result.set(f.id, summary);
    }
    return result;
  }, []);
}
