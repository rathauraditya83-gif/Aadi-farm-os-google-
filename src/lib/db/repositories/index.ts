/**
 * Aadi FarmOS — Repository registry.
 *
 * One repository per entity. Components should import via the
 * `repos` accessor, never instantiate Dexie directly.
 */

import { getDb } from "../client";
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
} from "../types";
import { BaseRepository } from "./base";

class VillageRepository extends BaseRepository<Village> {}
class FarmerRepository extends BaseRepository<Farmer> {}
class MotorRepository extends BaseRepository<Motor> {}
class IrrigationRepository extends BaseRepository<Irrigation> {}
class PaymentRepository extends BaseRepository<Payment> {}
class WorkerRepository extends BaseRepository<Worker> {
  override async purge(): Promise<void> {
    throw new Error("Hard delete is blocked for workers; archive (soft delete) instead.");
  }
}
class AttendanceRepository extends BaseRepository<Attendance> {
  override async purge(): Promise<void> {
    throw new Error("Hard delete is blocked for attendance; use soft delete instead.");
  }
}
class ExpenseRepository extends BaseRepository<Expense> {}
class NoteRepository extends BaseRepository<Note> {}
class MetaRepository extends BaseRepository<AppMeta> {}
class MilkPartyRepository extends BaseRepository<MilkParty> {}
class MilkEntryRepository extends BaseRepository<MilkEntry> {}
class MilkPaymentRepository extends BaseRepository<MilkPayment> {}
class WorkerPaymentRepository extends BaseRepository<WorkerPayment> {
  override async purge(): Promise<void> {
    throw new Error("Hard delete is blocked for worker payments; use soft delete instead.");
  }
}

export interface Repositories {
  villages: VillageRepository;
  farmers: FarmerRepository;
  motors: MotorRepository;
  irrigations: IrrigationRepository;
  payments: PaymentRepository;
  workers: WorkerRepository;
  attendance: AttendanceRepository;
  expenses: ExpenseRepository;
  notes: NoteRepository;
  meta: MetaRepository;
  milkParties: MilkPartyRepository;
  milkEntries: MilkEntryRepository;
  milkPayments: MilkPaymentRepository;
  workerPayments: WorkerPaymentRepository;
}

let _repos: Repositories | null = null;

export function getRepositories(): Repositories {
  if (_repos) return _repos;
  const db = getDb();
  _repos = {
    villages: new VillageRepository(db.villages),
    farmers: new FarmerRepository(db.farmers),
    motors: new MotorRepository(db.motors),
    irrigations: new IrrigationRepository(db.irrigations),
    payments: new PaymentRepository(db.payments),
    workers: new WorkerRepository(db.workers),
    attendance: new AttendanceRepository(db.attendance),
    expenses: new ExpenseRepository(db.expenses),
    notes: new NoteRepository(db.notes),
    meta: new MetaRepository(db.meta),
    milkParties: new MilkPartyRepository(db.milkParties),
    milkEntries: new MilkEntryRepository(db.milkEntries),
    milkPayments: new MilkPaymentRepository(db.milkPayments),
    workerPayments: new WorkerPaymentRepository(db.workerPayments),
  };
  return _repos;
}

export { BaseRepository } from "./base";
