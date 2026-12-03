/**
 * Aadi OS — Repository interfaces.
 *
 * The core operates against these interfaces. A vertical supplies adapters
 * that fulfill them (Agriculture's PartyRepo reads/writes the legacy `farmers`
 * Dexie table; a future Kirana PartyRepo would read a generic `parties` table).
 */

import type {
  AttendanceRecord,
  Expense,
  Item,
  Party,
  Payment,
  Transaction,
  UUID,
} from "../domain";

export interface ListOptions {
  includeDeleted?: boolean;
  limit?: number;
  offset?: number;
}

export interface Repository<T> {
  create(input: Omit<T, "id" | "createdAt" | "updatedAt" | "deletedAt"> & { id?: UUID }): Promise<T>;
  update(id: UUID, patch: Partial<T>): Promise<T | null>;
  put(entity: T): Promise<T>;
  getById(id: UUID, opts?: { includeDeleted?: boolean }): Promise<T | undefined>;
  list(opts?: ListOptions): Promise<T[]>;
  count(opts?: { includeDeleted?: boolean }): Promise<number>;
  remove(id: UUID): Promise<boolean>;
  restore(id: UUID): Promise<boolean>;
  purge(id: UUID): Promise<void>;
}

export type PartyRepo = Repository<Party>;
export type ItemRepo = Repository<Item>;
export type PaymentRepo = Repository<Payment>;
export type ExpenseRepo = Repository<Expense>;
export type AttendanceRepo = Repository<AttendanceRecord>;

export interface TransactionRepo extends Repository<Transaction> {
  listByParty(partyId: UUID): Promise<Transaction[]>;
}

export interface CoreRepositories {
  parties: PartyRepo;
  items: ItemRepo;
  transactions: TransactionRepo;
  payments: PaymentRepo;
  expenses: ExpenseRepo;
  attendance: AttendanceRepo;
}
