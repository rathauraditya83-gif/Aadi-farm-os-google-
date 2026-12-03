/**
 * Aadi FarmOS — Dexie (IndexedDB) database client.
 *
 * Schema versioning: never mutate an existing .version(n).stores(...) call.
 * Add a new .version(n) for each change and provide an .upgrade() if the row
 * shape changed.
 */

import Dexie, { type Table } from "dexie";
import type {
  AppMeta,
  Attendance,
  Expense,
  Farmer,
  Irrigation,
  MilkEntry,
  MilkParty,
  MilkPayment,
  Motor,
  Note,
  Payment,
  Village,
  Worker,
  WorkerPayment,
} from "./types";

export const DB_NAME = "aadi-farmos";
export const SCHEMA_VERSION = 4;

export class AadiFarmOSDatabase extends Dexie {
  villages!: Table<Village, string>;
  farmers!: Table<Farmer, string>;
  motors!: Table<Motor, string>;
  irrigations!: Table<Irrigation, string>;
  payments!: Table<Payment, string>;
  workers!: Table<Worker, string>;
  attendance!: Table<Attendance, string>;
  expenses!: Table<Expense, string>;
  notes!: Table<Note, string>;
  meta!: Table<AppMeta, string>;
  milkParties!: Table<MilkParty, string>;
  milkEntries!: Table<MilkEntry, string>;
  milkPayments!: Table<MilkPayment, string>;
  workerPayments!: Table<WorkerPayment, string>;

  constructor() {
    super(DB_NAME);

    // v1 — original schema (kept verbatim; never mutate).
    this.version(1).stores({
      villages: "id, name, deletedAt, updatedAt",
      farmers: "id, name, villageId, deletedAt, updatedAt",
      motors: "id, name, villageId, ownerId, active, deletedAt, updatedAt",
      irrigations:
        "id, motorId, farmerId, startedAt, endedAt, paid, deletedAt, updatedAt",
      payments: "id, farmerId, direction, occurredAt, deletedAt, updatedAt",
      workers: "id, name, villageId, active, deletedAt, updatedAt",
      attendance: "id, workerId, date, status, paid, deletedAt, updatedAt",
      expenses: "id, category, occurredAt, motorId, deletedAt, updatedAt",
      notes: "id, pinned, remindAt, deletedAt, updatedAt",
      meta: "id",
    });

    // v2 — Phase 2: farmers (ratePerBigha, phone index), irrigations (entryDate, bigha).
    this.version(2)
      .stores({
        farmers: "id, name, villageId, phone, deletedAt, updatedAt",
        irrigations:
          "id, motorId, farmerId, entryDate, startedAt, paid, deletedAt, updatedAt",
      })
      .upgrade(async (tx) => {
        await tx
          .table<Farmer>("farmers")
          .toCollection()
          .modify((row) => {
            if (typeof (row as Farmer).ratePerBigha !== "number") {
              (row as Farmer).ratePerBigha = 0;
            }
            if (typeof (row as Farmer).openingBalance !== "number") {
              (row as Farmer).openingBalance = 0;
            }
          });
        await tx
          .table<Irrigation>("irrigations")
          .toCollection()
          .modify((row) => {
            const r = row as Irrigation & { startedAt: number };
            if (typeof r.entryDate !== "number") {
              r.entryDate = startOfLocalDay(r.startedAt ?? Date.now());
            }
            if (typeof r.bigha !== "number") r.bigha = 0;
          });
      });

    // v3 — Doodh (Milk) Hisab: purely additive tables; existing tables/rows untouched.
    this.version(3).stores({
      milkParties: "id, name, phone, archived, deletedAt, updatedAt",
      milkEntries: "id, partyId, entryDate, direction, deletedAt, updatedAt",
      milkPayments: "id, partyId, direction, occurredAt, deletedAt, updatedAt",
    });

    // v4 — Labour advances & wage payments: purely additive table; existing tables/rows untouched.
    this.version(4).stores({
      workerPayments: "id, workerId, date, type, deletedAt, updatedAt",
    });
  }
}

function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

let _db: AadiFarmOSDatabase | null = null;

export function getDb(): AadiFarmOSDatabase {
  if (typeof indexedDB === "undefined") {
    throw new Error(
      "[aadi-farmos] IndexedDB unavailable — database accessed during SSR.",
    );
  }
  if (!_db) _db = new AadiFarmOSDatabase();
  return _db;
}

export function getDbOrNull(): AadiFarmOSDatabase | null {
  if (typeof indexedDB === "undefined") return null;
  return getDb();
}
