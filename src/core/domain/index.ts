/**
 * Aadi OS — Generic domain types.
 *
 * These are the vertical-agnostic shapes the core operates on. Each vertical
 * maps its own vocabulary (Farmer, Patient, Customer …) onto these via
 * repository adapters. Fields common to today's Agriculture entities are
 * first-class; everything vertical-specific goes in `attributes`.
 */

export type UUID = string;
export type Timestamp = number;

export interface BaseEntity {
  id: UUID;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  deletedAt: Timestamp | null;
}

/** A person/organization the business transacts with. */
export interface Party extends BaseEntity {
  name: string;
  phone?: string;
  /** Optional grouping dimension (village, area, route, clinic …). */
  groupId?: UUID;
  address?: string;
  photo?: string;
  /** Opening balance carried from paper books. Positive = party owes us. */
  openingBalance: number;
  notes?: string;
  /** Vertical-specific fields (fatherName, ratePerBigha, dob …). */
  attributes: Record<string, unknown>;
}

/** A stocked / billable thing (Motor, Medicine, Product, Menu item …). */
export interface Item extends BaseEntity {
  name: string;
  groupId?: UUID;
  active: boolean;
  /** Default sale rate (per unit / per bigha / per hour — vertical defines). */
  rate: number;
  attributes: Record<string, unknown>;
}

/**
 * A billable event tying a Party (and optionally an Item) to an amount.
 * Ledger, reports, and inventory all read from this stream.
 */
export interface Transaction extends BaseEntity {
  /** Vertical-defined discriminator: 'irrigation' | 'sale' | 'visit' | … */
  kind: string;
  partyId: UUID;
  itemId?: UUID;
  entryDate: Timestamp;
  amount: number;
  /** Snapshot of the rate at time of entry, for audit. */
  rateSnapshot: number;
  /** Vertical-defined unit count (bigha, kg, hours, packs …). */
  quantity: number;
  paid: boolean;
  remarks?: string;
  attributes: Record<string, unknown>;
}

export type PaymentDirection = "received" | "paid";
export type PaymentMethod = "cash" | "upi" | "bank" | "cheque" | "other";

export interface Payment extends BaseEntity {
  partyId: UUID;
  direction: PaymentDirection;
  amount: number;
  method: PaymentMethod;
  occurredAt: Timestamp;
  reference?: string;
  notes?: string;
}

export interface Expense extends BaseEntity {
  category: string;
  amount: number;
  occurredAt: Timestamp;
  itemId?: UUID;
  vendor?: string;
  notes?: string;
}

export interface AttendanceRecord extends BaseEntity {
  workerId: UUID;
  date: Timestamp;
  status: "present" | "half" | "absent";
  hours?: number;
  wageSnapshot: number;
  amount: number;
  paid: boolean;
  remarks?: string;
}

/** Rendered ledger entry produced by the generic ledger engine. */
export interface LedgerEntry {
  id: UUID;
  at: Timestamp;
  kind: "opening" | "transaction" | "payment";
  label: string;
  debit: number;
  credit: number;
  balance: number;
  meta?: Record<string, unknown>;
}

export interface PartySummary {
  totalTransactions: number;
  totalQuantity: number;
  totalBilled: number;
  totalReceived: number;
  currentDue: number;
  lastTransactionAt: Timestamp | null;
}
