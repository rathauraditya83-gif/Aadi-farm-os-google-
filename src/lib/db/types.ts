/**
 * Aadi FarmOS — Domain Entity Types
 *
 * Every entity carries id / createdAt / updatedAt / deletedAt (ms epoch).
 * Soft-delete is the default; hard purge is opt-in.
 */

export type UUID = string;
export type Timestamp = number;

export interface BaseEntity {
  id: UUID;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  deletedAt: Timestamp | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Village
// ─────────────────────────────────────────────────────────────────────────────
export interface Village extends BaseEntity {
  name: string;
  tehsil?: string;
  district?: string;
  state?: string;
  pincode?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Farmer
// ─────────────────────────────────────────────────────────────────────────────
export interface Farmer extends BaseEntity {
  name: string;
  phone?: string;
  villageId?: UUID;
  /** Free-text address (street / landmark). */
  address?: string;
  fatherName?: string;
  notes?: string;
  /** Default rate per bigha (INR). Used as seed for irrigation entries. */
  ratePerBigha: number;
  /** Optional photo as data URL (base64). Stored offline-first. */
  photo?: string;
  /** Opening balance carried from paper books, in INR. */
  openingBalance: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Motor (tube well / pump unit)
// ─────────────────────────────────────────────────────────────────────────────
export type MotorPowerSource = "electric" | "diesel" | "solar";

export interface Motor extends BaseEntity {
  name: string;
  villageId?: UUID;
  powerSource: MotorPowerSource;
  hp?: number;
  /** Default rate per bigha (INR). */
  hourlyRate: number;
  ownerId?: UUID;
  active: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Irrigation — one billable run for a farmer
// ─────────────────────────────────────────────────────────────────────────────
export interface Irrigation extends BaseEntity {
  motorId: UUID;
  farmerId: UUID;
  /** Calendar date of the irrigation (ms epoch, local midnight). */
  entryDate: Timestamp;
  /** Start time of run (ms epoch). */
  startedAt: Timestamp;
  /** End time (ms epoch). Null while in progress. */
  endedAt: Timestamp | null;
  durationMinutes: number;
  /** Bigha irrigated (decimal allowed, > 0). */
  bigha: number;
  /** Rate per bigha snapshot at time of entry. */
  rateSnapshot: number;
  /** Total amount = bigha * rateSnapshot. */
  amount: number;
  paid: boolean;
  remarks?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Payment
// ─────────────────────────────────────────────────────────────────────────────
export type PaymentDirection = "received" | "paid";
export type PaymentMethod = "cash" | "upi" | "bank" | "cheque" | "other";

export interface Payment extends BaseEntity {
  farmerId: UUID;
  direction: PaymentDirection;
  amount: number;
  method: PaymentMethod;
  occurredAt: Timestamp;
  reference?: string;
  notes?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Worker
// ─────────────────────────────────────────────────────────────────────────────
export type WageType = "daily" | "hourly" | "contract";

export interface Worker extends BaseEntity {
  name: string;
  phone?: string;
  villageId?: UUID;
  skill?: string;
  wageType: WageType;
  defaultWage: number;
  linkedFarmerId?: UUID;
  active: boolean;
}

export type WorkerPaymentType = "advance" | "payment";

export interface WorkerPayment extends BaseEntity {
  workerId: UUID;
  date: Timestamp;
  type: WorkerPaymentType;
  amount: number;
  note?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Attendance
// ─────────────────────────────────────────────────────────────────────────────
export type AttendanceStatus = "present" | "half" | "absent";
export type SiteType = "ghar" | "khet" | "dukan" | "other";
export type AttendancePayType = "daily" | "piece";

export interface Attendance extends BaseEntity {
  workerId: UUID;
  date: Timestamp;
  status: AttendanceStatus;
  hours?: number;
  wageSnapshot: number;
  amount: number;
  paid: boolean;
  remarks?: string;
  /** Optional non-indexed enriched fields; legacy entries omit them. */
  dayFraction?: number;
  siteType?: SiteType;
  workType?: string;
  payType?: AttendancePayType;
  quantity?: number;
  rate?: number;
  wageAmount?: number;
  notes?: string;
  batchId?: UUID;
}

// ─────────────────────────────────────────────────────────────────────────────
// Expense
// ─────────────────────────────────────────────────────────────────────────────
export type ExpenseCategory =
  | "diesel"
  | "electricity"
  | "repair"
  | "seeds"
  | "fertilizer"
  | "transport"
  | "labour"
  | "other";

export interface Expense extends BaseEntity {
  category: ExpenseCategory;
  amount: number;
  occurredAt: Timestamp;
  motorId?: UUID;
  vendor?: string;
  notes?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Note
// ─────────────────────────────────────────────────────────────────────────────
export interface Note extends BaseEntity {
  title: string;
  body: string;
  pinned: boolean;
  remindAt?: Timestamp;
}

// ─────────────────────────────────────────────────────────────────────────────
// App meta
// ─────────────────────────────────────────────────────────────────────────────
export interface AppMeta extends BaseEntity {
  id: "singleton";
  ownerName?: string;
  defaultVillageId?: UUID;
  defaultMotorId?: UUID;
  defaultRatePerBigha?: number;
  currency: "INR";
  schemaVersion: number;
  language: "hi" | "en";
}

// ─────────────────────────────────────────────────────────────────────────────
// Doodh (Milk) Hisab
// ─────────────────────────────────────────────────────────────────────────────
export type MilkDirection = "IN" | "OUT";
export type MilkPaymentDirection = "paid" | "received";

export interface MilkParty extends BaseEntity {
  name: string;
  phone?: string;
  defaultRatePerLitre: number;
  defaultDailyLitres: number;
  defaultDirection?: MilkDirection;
  archived: boolean;
  notes?: string;
}

export interface MilkEntry extends BaseEntity {
  partyId: UUID;
  /** Calendar date of the entry (ms epoch, local midnight). */
  entryDate: Timestamp;
  direction: MilkDirection;
  /** Quantity in litres (decimals allowed, e.g. 0.25). */
  quantityLitres: number;
  ratePerLitre: number;
  amount: number;
  notes?: string;
}

export interface MilkPayment extends BaseEntity {
  partyId: UUID;
  /** "paid" = paid to party, "received" = received from party. */
  direction: MilkPaymentDirection;
  amount: number;
  occurredAt: Timestamp;
  notes?: string;
}
