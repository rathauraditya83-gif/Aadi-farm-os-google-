import { getDb } from "@/lib/db/client";
import { newId } from "@/lib/db/repositories/base";
import type {
  MilkDirection,
  MilkEntry,
  MilkParty,
  MilkPayment,
  MilkPaymentDirection,
  UUID,
} from "@/lib/db/types";
import { startOfLocalDay } from "@/lib/format";

export interface MilkPartyInput {
  name: string;
  phone?: string;
  defaultRatePerLitre: number;
  defaultDailyLitres: number;
  defaultDirection?: MilkDirection;
  notes?: string;
}

export interface MilkEntryInput {
  partyId: UUID;
  entryDate: number;
  direction: MilkDirection;
  quantityLitres: number;
  ratePerLitre: number;
  notes?: string;
}

export interface MilkPaymentInput {
  partyId: UUID;
  direction: MilkPaymentDirection;
  amount: number;
  occurredAt: number;
  notes?: string;
}

export function roundMilkAmount(value: number): number {
  return Math.round(value * 100) / 100;
}

function validatePartyInput(input: MilkPartyInput): void {
  if (!input.name.trim()) {
    throw new Error("Party ka naam zaroori hai.");
  }
  if (!Number.isFinite(input.defaultRatePerLitre) || input.defaultRatePerLitre < 0) {
    throw new Error("Default rate negative nahi ho sakta.");
  }
  if (!Number.isFinite(input.defaultDailyLitres) || input.defaultDailyLitres < 0) {
    throw new Error("Default quantity negative nahi ho sakti.");
  }
}

function validateEntryInput(input: MilkEntryInput): number {
  if (!Number.isSafeInteger(input.entryDate) || input.entryDate < 0) {
    throw new Error("Sahi date chunein.");
  }
  if (input.direction !== "IN" && input.direction !== "OUT") {
    throw new Error("Direction IN ya OUT hona chahiye.");
  }
  if (!Number.isFinite(input.quantityLitres) || input.quantityLitres <= 0) {
    throw new Error("Quantity 0 litre se zyada honi chahiye.");
  }
  if (!Number.isFinite(input.ratePerLitre) || input.ratePerLitre < 0) {
    throw new Error("Rate negative nahi ho sakta.");
  }
  const amount = roundMilkAmount(input.quantityLitres * input.ratePerLitre);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("Amount sahi nahi hai.");
  }
  return amount;
}

function validatePaymentInput(input: MilkPaymentInput): void {
  if (input.direction !== "paid" && input.direction !== "received") {
    throw new Error("Payment direction paid ya received hona chahiye.");
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("Payment amount 0 se zyada hona chahiye.");
  }
  if (!Number.isSafeInteger(input.occurredAt) || input.occurredAt < 0) {
    throw new Error("Sahi payment date chunein.");
  }
}

export async function createMilkParty(input: MilkPartyInput): Promise<MilkParty> {
  validatePartyInput(input);
  const db = getDb();
  const ts = Date.now();
  const created: MilkParty = {
    id: newId(),
    name: input.name.trim(),
    phone: input.phone?.trim() || undefined,
    defaultRatePerLitre: input.defaultRatePerLitre,
    defaultDailyLitres: input.defaultDailyLitres,
    defaultDirection: input.defaultDirection ?? "IN",
    archived: false,
    notes: input.notes?.trim() || undefined,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null,
  };
  await db.milkParties.add(created);
  return created;
}

export async function updateMilkParty(id: UUID, input: MilkPartyInput): Promise<MilkParty> {
  validatePartyInput(input);
  const db = getDb();
  return db.transaction("rw", [db.milkParties], async () => {
    const current = await db.milkParties.get(id);
    if (!current || current.deletedAt !== null) {
      throw new Error("Yeh milk party active nahi hai.");
    }
    const updated: MilkParty = {
      ...current,
      id: current.id,
      name: input.name.trim(),
      phone: input.phone?.trim() || undefined,
      defaultRatePerLitre: input.defaultRatePerLitre,
      defaultDailyLitres: input.defaultDailyLitres,
      defaultDirection: input.defaultDirection ?? current.defaultDirection ?? "IN",
      notes: input.notes?.trim() || undefined,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
    };
    await db.milkParties.put(updated);
    return updated;
  });
}

export async function setMilkPartyArchived(id: UUID, archived: boolean): Promise<MilkParty> {
  const db = getDb();
  return db.transaction("rw", [db.milkParties], async () => {
    const current = await db.milkParties.get(id);
    if (!current || current.deletedAt !== null) {
      throw new Error("Yeh milk party active nahi hai.");
    }
    const updated: MilkParty = {
      ...current,
      archived,
      updatedAt: Date.now(),
    };
    await db.milkParties.put(updated);
    return updated;
  });
}

export async function softDeleteMilkParty(id: UUID): Promise<void> {
  const db = getDb();
  await db.transaction("rw", [db.milkParties], async () => {
    const current = await db.milkParties.get(id);
    if (!current || current.deletedAt !== null) {
      throw new Error("Yeh party pehle hi delete ho chuki hai.");
    }
    const ts = Date.now();
    await db.milkParties.update(id, { deletedAt: ts, updatedAt: ts });
  });
}

export async function restoreMilkParty(id: UUID): Promise<MilkParty> {
  const db = getDb();
  return db.transaction("rw", [db.milkParties], async () => {
    const current = await db.milkParties.get(id);
    if (!current || current.deletedAt === null) {
      throw new Error("Yeh milk party Trash me nahi hai.");
    }
    const restored: MilkParty = {
      ...current,
      id: current.id,
      deletedAt: null,
      updatedAt: Date.now(),
    };
    await db.milkParties.put(restored);
    return restored;
  });
}

export async function findDuplicateMilkEntry(
  partyId: UUID,
  entryDate: number,
  direction: MilkDirection,
  excludeId?: UUID,
): Promise<MilkEntry | null> {
  const targetDay = startOfLocalDay(entryDate);
  const rows = await getDb()
    .milkEntries.where("partyId")
    .equals(partyId)
    .filter(
      (r) =>
        r.deletedAt === null &&
        r.direction === direction &&
        r.id !== excludeId &&
        startOfLocalDay(r.entryDate) === targetDay,
    )
    .toArray();
  return rows[0] ?? null;
}

export async function createMilkEntry(input: MilkEntryInput): Promise<MilkEntry> {
  const normalizedDate = startOfLocalDay(input.entryDate);
  const amount = validateEntryInput({ ...input, entryDate: normalizedDate });
  const db = getDb();
  return db.transaction("rw", [db.milkEntries, db.milkParties], async () => {
    const party = await db.milkParties.get(input.partyId);
    if (!party || party.deletedAt !== null) {
      throw new Error("Active milk party chunein.");
    }
    const ts = Date.now();
    const created: MilkEntry = {
      id: newId(),
      partyId: party.id,
      entryDate: normalizedDate,
      direction: input.direction,
      quantityLitres: input.quantityLitres,
      ratePerLitre: input.ratePerLitre,
      amount,
      notes: input.notes?.trim() || undefined,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    await db.milkEntries.add(created);
    return created;
  });
}

export async function quickAddDefaultMilkEntry(
  partyId: UUID,
  dateTs = Date.now(),
): Promise<MilkEntry> {
  const party = await getDb().milkParties.get(partyId);
  if (!party || party.deletedAt !== null) {
    throw new Error("Yeh milk party active nahi hai.");
  }
  if (!Number.isFinite(party.defaultDailyLitres) || party.defaultDailyLitres <= 0) {
    throw new Error("Is party ki default daily quantity 0 hai — pehle party edit karein.");
  }
  return createMilkEntry({
    partyId: party.id,
    entryDate: startOfLocalDay(dateTs),
    direction: party.defaultDirection ?? "IN",
    quantityLitres: party.defaultDailyLitres,
    ratePerLitre: party.defaultRatePerLitre,
    notes: "Default daily entry",
  });
}

export async function updateMilkEntry(id: UUID, input: MilkEntryInput): Promise<MilkEntry> {
  const normalizedDate = startOfLocalDay(input.entryDate);
  const amount = validateEntryInput({ ...input, entryDate: normalizedDate });
  const db = getDb();
  return db.transaction("rw", [db.milkEntries, db.milkParties], async () => {
    const current = await db.milkEntries.get(id);
    if (!current || current.deletedAt !== null) {
      throw new Error("Yeh milk entry active nahi hai.");
    }
    const party = await db.milkParties.get(input.partyId);
    if (!party || party.deletedAt !== null) {
      throw new Error("Active milk party chunein.");
    }
    const updated: MilkEntry = {
      ...current,
      id: current.id,
      partyId: party.id,
      entryDate: normalizedDate,
      direction: input.direction,
      quantityLitres: input.quantityLitres,
      ratePerLitre: input.ratePerLitre,
      amount,
      notes: input.notes?.trim() || undefined,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
    };
    await db.milkEntries.put(updated);
    return updated;
  });
}

export async function softDeleteMilkEntry(id: UUID): Promise<void> {
  const db = getDb();
  await db.transaction("rw", [db.milkEntries], async () => {
    const current = await db.milkEntries.get(id);
    if (!current || current.deletedAt !== null) {
      throw new Error("Yeh milk entry pehle hi delete ho chuki hai.");
    }
    const ts = Date.now();
    await db.milkEntries.update(id, { deletedAt: ts, updatedAt: ts });
  });
}

export async function restoreMilkEntry(id: UUID): Promise<MilkEntry> {
  const db = getDb();
  return db.transaction("rw", [db.milkEntries, db.milkParties], async () => {
    const current = await db.milkEntries.get(id);
    if (!current || current.deletedAt === null) {
      throw new Error("Yeh milk entry Trash me nahi hai.");
    }
    const party = await db.milkParties.get(current.partyId);
    if (!party) {
      throw new Error("Linked milk party nahi mili.");
    }
    if (party.deletedAt !== null) {
      throw new Error(
        `Is entry ko restore karne se pehle party (${party.name}) ko restore karein.`,
      );
    }
    const restored: MilkEntry = {
      ...current,
      id: current.id,
      deletedAt: null,
      updatedAt: Date.now(),
    };
    await db.milkEntries.put(restored);
    return restored;
  });
}

export async function createMilkPayment(input: MilkPaymentInput): Promise<MilkPayment> {
  const normalizedDate = startOfLocalDay(input.occurredAt);
  validatePaymentInput({ ...input, occurredAt: normalizedDate });
  const db = getDb();
  return db.transaction("rw", [db.milkPayments, db.milkParties], async () => {
    const party = await db.milkParties.get(input.partyId);
    if (!party || party.deletedAt !== null) {
      throw new Error("Active milk party chunein.");
    }
    const ts = Date.now();
    const created: MilkPayment = {
      id: newId(),
      partyId: party.id,
      direction: input.direction,
      amount: roundMilkAmount(input.amount),
      occurredAt: normalizedDate,
      notes: input.notes?.trim() || undefined,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    await db.milkPayments.add(created);
    return created;
  });
}

export async function updateMilkPayment(
  id: UUID,
  input: MilkPaymentInput,
): Promise<MilkPayment> {
  const normalizedDate = startOfLocalDay(input.occurredAt);
  validatePaymentInput({ ...input, occurredAt: normalizedDate });
  const db = getDb();
  return db.transaction("rw", [db.milkPayments, db.milkParties], async () => {
    const current = await db.milkPayments.get(id);
    if (!current || current.deletedAt !== null) {
      throw new Error("Yeh payment active nahi hai.");
    }
    const party = await db.milkParties.get(input.partyId);
    if (!party || party.deletedAt !== null) {
      throw new Error("Active milk party chunein.");
    }
    const updated: MilkPayment = {
      ...current,
      id: current.id,
      partyId: party.id,
      direction: input.direction,
      amount: roundMilkAmount(input.amount),
      occurredAt: normalizedDate,
      notes: input.notes?.trim() || undefined,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
    };
    await db.milkPayments.put(updated);
    return updated;
  });
}

export async function softDeleteMilkPayment(id: UUID): Promise<void> {
  const db = getDb();
  await db.transaction("rw", [db.milkPayments], async () => {
    const current = await db.milkPayments.get(id);
    if (!current || current.deletedAt !== null) {
      throw new Error("Yeh payment pehle hi delete ho chuka hai.");
    }
    const ts = Date.now();
    await db.milkPayments.update(id, { deletedAt: ts, updatedAt: ts });
  });
}

export async function restoreMilkPayment(id: UUID): Promise<MilkPayment> {
  const db = getDb();
  return db.transaction("rw", [db.milkPayments, db.milkParties], async () => {
    const current = await db.milkPayments.get(id);
    if (!current || current.deletedAt === null) {
      throw new Error("Yeh payment Trash me nahi hai.");
    }
    const party = await db.milkParties.get(current.partyId);
    if (!party) {
      throw new Error("Linked milk party nahi mili.");
    }
    if (party.deletedAt !== null) {
      throw new Error(
        `Is payment ko restore karne se pehle party (${party.name}) ko restore karein.`,
      );
    }
    const restored: MilkPayment = {
      ...current,
      id: current.id,
      deletedAt: null,
      updatedAt: Date.now(),
    };
    await db.milkPayments.put(restored);
    return restored;
  });
}
