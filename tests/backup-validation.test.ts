import { describe, expect, test } from "bun:test";
import { BACKUP_TABLES, parseBackupText, validateBackupPayload } from "../src/lib/backup-validation";

type BackupInput = {
  app: string;
  schemaVersion: number;
  exportedAt: number;
  counts: Record<string, number>;
  data: Record<string, Record<string, unknown>[]>;
};

const createdAt = 1_700_000_000_000;
const ids = {
  village: "00000000-0000-4000-8000-000000000001",
  farmer: "00000000-0000-4000-8000-000000000002",
  motor: "00000000-0000-4000-8000-000000000003",
  irrigation: "00000000-0000-4000-8000-000000000004",
  payment: "00000000-0000-4000-8000-000000000005",
  worker: "00000000-0000-4000-8000-000000000006",
  attendance: "00000000-0000-4000-8000-000000000007",
  expense: "00000000-0000-4000-8000-000000000008",
  note: "00000000-0000-4000-8000-000000000009",
  milkParty: "00000000-0000-4000-8000-000000000010",
  milkEntry: "00000000-0000-4000-8000-000000000011",
  milkPayment: "00000000-0000-4000-8000-000000000012",
  workerPayment: "00000000-0000-4000-8000-000000000013",
};

function entity(id: string, fields: Record<string, unknown>) {
  return { id, createdAt, updatedAt: createdAt, deletedAt: null, ...fields };
}

function validPayload(): BackupInput {
  const data: Record<string, Record<string, unknown>[]> = {
    villages: [entity(ids.village, { name: "Village", tehsil: "Tehsil", district: "District", state: "State", pincode: "111111" })],
    farmers: [entity(ids.farmer, { name: "Farmer", phone: "9000000000", villageId: ids.village, address: "Farm road", fatherName: "Parent", notes: "", ratePerBigha: 100, openingBalance: 0 })],
    motors: [entity(ids.motor, { name: "Motor", villageId: ids.village, powerSource: "electric", hp: 5, hourlyRate: 200, ownerId: ids.farmer, active: true })],
    irrigations: [entity(ids.irrigation, { motorId: ids.motor, farmerId: ids.farmer, entryDate: createdAt, startedAt: createdAt, endedAt: createdAt + 3_600_000, durationMinutes: 60, bigha: 2, rateSnapshot: 100, amount: 200, paid: false, remarks: "" })],
    payments: [entity(ids.payment, { farmerId: ids.farmer, direction: "received", amount: 50, method: "cash", occurredAt: createdAt, reference: "", notes: "" })],
    workers: [entity(ids.worker, { name: "Worker", phone: "", villageId: ids.village, wageType: "daily", defaultWage: 400, active: true })],
    attendance: [entity(ids.attendance, { workerId: ids.worker, date: createdAt, status: "present", hours: 8, wageSnapshot: 400, amount: 400, paid: false, remarks: "" })],
    expenses: [entity(ids.expense, { category: "diesel", amount: 10, occurredAt: createdAt, motorId: ids.motor, vendor: "", notes: "" })],
    notes: [entity(ids.note, { title: "Note", body: "Body", pinned: false, remindAt: createdAt })],
    meta: [entity("singleton", { ownerName: "Owner", defaultVillageId: ids.village, defaultMotorId: ids.motor, defaultRatePerBigha: 100, currency: "INR", schemaVersion: 4, language: "en" })],
    milkParties: [entity(ids.milkParty, { name: "Hakim Dairy", phone: "9876543210", defaultRatePerLitre: 60, defaultDailyLitres: 0.25, defaultDirection: "IN", archived: false, notes: "" })],
    milkEntries: [entity(ids.milkEntry, { partyId: ids.milkParty, entryDate: createdAt, direction: "IN", quantityLitres: 0.25, ratePerLitre: 60, amount: 15, notes: "" })],
    milkPayments: [entity(ids.milkPayment, { partyId: ids.milkParty, direction: "paid", amount: 15, occurredAt: createdAt, notes: "" })],
    workerPayments: [entity(ids.workerPayment, { workerId: ids.worker, date: createdAt, type: "advance", amount: 200, note: "Peshgi" })],
  };

  const counts = Object.fromEntries(BACKUP_TABLES.map((table) => [table, data[table]?.length ?? 0]));
  return { app: "aadi-farmos", schemaVersion: 4, exportedAt: createdAt, counts, data };
}

function row(payload: BackupInput, table: string): Record<string, unknown> {
  const value = payload.data[table]?.[0];
  if (!value) throw new Error(`Missing test record for ${table}`);
  return value;
}

function clonePayload(): BackupInput {
  return structuredClone(validPayload());
}

describe("backup validation", () => {
  test("accepts a complete backup with all supported tables and relationships", () => {
    const result = validateBackupPayload(validPayload());
    expect(result.schemaVersion).toBe(4);
    expect(result.data.farmers).toHaveLength(1);
    expect(result.data.irrigations).toHaveLength(1);
    expect(result.data.milkParties).toHaveLength(1);
    expect(result.data.milkEntries).toHaveLength(1);
    expect(result.data.milkPayments).toHaveLength(1);
    expect(result.data.workerPayments).toHaveLength(1);
  });

  test("rejects malformed JSON before it can be imported", () => {
    expect(() => parseBackupText("{" )).toThrow("not valid JSON");
  });

  test("rejects a different application identifier", () => {
    const payload = clonePayload();
    payload.app = "another-app";
    expect(() => validateBackupPayload(payload)).toThrow("not an Aadi FarmOS backup");
  });

  test("rejects missing required fields", () => {
    const payload = clonePayload();
    delete row(payload, "farmers").ratePerBigha;
    expect(() => validateBackupPayload(payload)).toThrow("ratePerBigha");
  });

  test("rejects records with fields outside the declared schema", () => {
    const payload = clonePayload();
    row(payload, "farmers").unrecognizedField = "value";
    expect(() => validateBackupPayload(payload)).toThrow("not supported by this backup version");
  });

  test("rejects a missing table", () => {
    const payload = clonePayload();
    delete payload.data.notes;
    delete payload.counts.notes;
    expect(() => validateBackupPayload(payload)).toThrow("table is missing or is not a list");
  });

  test("rejects malformed record IDs", () => {
    const payload = clonePayload();
    row(payload, "farmers").id = "not-a-uuid";
    expect(() => validateBackupPayload(payload)).toThrow("must be a UUID");
  });

  test("rejects unsupported database schema versions", () => {
    const payload = clonePayload();
    payload.schemaVersion = 5;
    expect(() => validateBackupPayload(payload)).toThrow("schema version must be between 1 and 4");
  });

  test("rejects duplicate IDs across tables", () => {
    const payload = clonePayload();
    row(payload, "payments").id = ids.farmer;
    expect(() => validateBackupPayload(payload)).toThrow("duplicate record ID");
  });

  test("rejects invalid dates", () => {
    const payload = clonePayload();
    row(payload, "irrigations").entryDate = Number.NaN;
    expect(() => validateBackupPayload(payload)).toThrow("not a valid date");
  });

  test("rejects broken farmer, motor, and village references", () => {
    const payload = clonePayload();
    row(payload, "farmers").villageId = "00000000-0000-4000-8000-000000000099";
    expect(() => validateBackupPayload(payload)).toThrow("missing Village");

    const motorPayload = clonePayload();
    row(motorPayload, "irrigations").motorId = "00000000-0000-4000-8000-000000000099";
    expect(() => validateBackupPayload(motorPayload)).toThrow("missing Motor");
  });

  test("rejects a worker linked to a missing village", () => {
    const payload = clonePayload();
    row(payload, "workers").villageId = "00000000-0000-4000-8000-000000000099";
    expect(() => validateBackupPayload(payload)).toThrow("missing Village");
  });

  test("normalizes schema version 1 without changing the saved database", () => {
    const payload = clonePayload();
    payload.schemaVersion = 1;
    row(payload, "meta").schemaVersion = 1;
    delete row(payload, "farmers").ratePerBigha;
    delete row(payload, "farmers").openingBalance;
    delete row(payload, "irrigations").entryDate;
    delete row(payload, "irrigations").bigha;

    const result = validateBackupPayload(payload);
    expect(result.schemaVersion).toBe(4);
    expect(result.data.farmers[0]?.ratePerBigha).toBe(0);
    expect(result.data.farmers[0]?.openingBalance).toBe(0);
    expect(result.data.irrigations[0]?.bigha).toBe(0);
    expect(typeof result.data.irrigations[0]?.entryDate).toBe("number");
  });

  test("preserves soft-deleted irrigations, farmers, expenses, and milk records across JSON round trip", () => {
    const payload = clonePayload();
    const deletedAt = createdAt + 60_000;
    row(payload, "farmers").deletedAt = deletedAt;
    row(payload, "irrigations").deletedAt = deletedAt;
    row(payload, "expenses").deletedAt = deletedAt;
    row(payload, "milkParties").deletedAt = deletedAt;
    row(payload, "milkEntries").deletedAt = deletedAt;
    row(payload, "milkPayments").deletedAt = deletedAt;

    const roundTripped = parseBackupText(JSON.stringify(payload));
    expect(roundTripped.counts.farmers).toBe(1);
    expect(roundTripped.counts.irrigations).toBe(1);
    expect(roundTripped.counts.expenses).toBe(1);
    expect(roundTripped.counts.milkParties).toBe(1);
    expect(roundTripped.counts.milkEntries).toBe(1);
    expect(roundTripped.counts.milkPayments).toBe(1);
    expect(roundTripped.data.milkParties[0]?.deletedAt).toBe(deletedAt);
    expect(roundTripped.data.milkEntries[0]?.deletedAt).toBe(deletedAt);
    expect(roundTripped.data.milkPayments[0]?.deletedAt).toBe(deletedAt);
  });

  test("imports schema version 2 backup without milk or workerPayments tables", () => {
    const payload = clonePayload();
    payload.schemaVersion = 2;
    row(payload, "meta").schemaVersion = 2;
    delete payload.data.milkParties;
    delete payload.data.milkEntries;
    delete payload.data.milkPayments;
    delete payload.data.workerPayments;
    delete payload.counts.milkParties;
    delete payload.counts.milkEntries;
    delete payload.counts.milkPayments;
    delete payload.counts.workerPayments;

    const result = parseBackupText(JSON.stringify(payload));
    expect(result.schemaVersion).toBe(4);
    expect(result.counts.milkParties).toBe(0);
    expect(result.counts.milkEntries).toBe(0);
    expect(result.counts.milkPayments).toBe(0);
    expect(result.counts.workerPayments).toBe(0);
    expect(result.data.milkParties).toEqual([]);
    expect(result.data.milkEntries).toEqual([]);
    expect(result.data.milkPayments).toEqual([]);
    expect(result.data.workerPayments).toEqual([]);
  });

  test("rejects broken milk party references and duplicate milk IDs", () => {
    const brokenRef = clonePayload();
    row(brokenRef, "milkEntries").partyId = "00000000-0000-4000-8000-000000000099";
    expect(() => validateBackupPayload(brokenRef)).toThrow("missing Milk Party");

    const dupId = clonePayload();
    row(dupId, "milkPayments").id = ids.milkEntry;
    expect(() => validateBackupPayload(dupId)).toThrow("duplicate record ID");
  });

  test("preserves enriched & soft-deleted worker and attendance fields across JSON round trip", () => {
    const payload = clonePayload();
    const deletedAt = createdAt + 90_000;
    Object.assign(row(payload, "workers"), {
      skill: "Ganna katai",
      linkedFarmerId: ids.farmer,
      deletedAt,
    });
    Object.assign(row(payload, "attendance"), {
      dayFraction: 1.5,
      siteType: "khet",
      workType: "ganna katai",
      payType: "daily",
      quantity: 1,
      rate: 450,
      wageAmount: 675,
      amount: 675,
      notes: "Morning + evening",
      batchId: "00000000-0000-4000-8000-000000000098",
      deletedAt,
    });

    const roundTripped = parseBackupText(JSON.stringify(payload));
    expect(roundTripped.data.workers[0]?.skill).toBe("Ganna katai");
    expect(roundTripped.data.workers[0]?.linkedFarmerId).toBe(ids.farmer);
    expect(roundTripped.data.workers[0]?.deletedAt).toBe(deletedAt);
    expect(roundTripped.data.attendance[0]?.dayFraction).toBe(1.5);
    expect(roundTripped.data.attendance[0]?.siteType).toBe("khet");
    expect(roundTripped.data.attendance[0]?.workType).toBe("ganna katai");
    expect(roundTripped.data.attendance[0]?.deletedAt).toBe(deletedAt);
  });

  test("rejects worker linked to missing farmer and invalid attendance siteType", () => {
    const badWorker = clonePayload();
    row(badWorker, "workers").linkedFarmerId = "00000000-0000-4000-8000-000000000099";
    expect(() => validateBackupPayload(badWorker)).toThrow("missing Farmer");

    const badSite = clonePayload();
    row(badSite, "attendance").siteType = "mandi";
    expect(() => validateBackupPayload(badSite)).toThrow("siteType");
  });

  test("imports schema version 3 backup without workerPayments table", () => {
    const payload = clonePayload();
    payload.schemaVersion = 3;
    row(payload, "meta").schemaVersion = 3;
    delete payload.data.workerPayments;
    delete payload.counts.workerPayments;

    const result = parseBackupText(JSON.stringify(payload));
    expect(result.schemaVersion).toBe(4);
    expect(result.counts.workerPayments).toBe(0);
    expect(result.data.workerPayments).toEqual([]);
  });

  test("preserves soft-deleted workerPayments and rejects invalid workerPayments refs, dates, and duplicates", () => {
    const payload = clonePayload();
    const deletedAt = createdAt + 120_000;
    row(payload, "workerPayments").deletedAt = deletedAt;

    const roundTripped = parseBackupText(JSON.stringify(payload));
    expect(roundTripped.counts.workerPayments).toBe(1);
    expect(roundTripped.data.workerPayments[0]?.deletedAt).toBe(deletedAt);

    const brokenRef = clonePayload();
    row(brokenRef, "workerPayments").workerId = "00000000-0000-4000-8000-000000000099";
    expect(() => validateBackupPayload(brokenRef)).toThrow("missing Worker");

    const badDate = clonePayload();
    row(badDate, "workerPayments").date = -1;
    expect(() => validateBackupPayload(badDate)).toThrow("not a valid date");

    const dupId = clonePayload();
    row(dupId, "workerPayments").id = ids.attendance;
    expect(() => validateBackupPayload(dupId)).toThrow("duplicate record ID");
  });
});