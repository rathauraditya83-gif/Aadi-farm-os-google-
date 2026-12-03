import { SCHEMA_VERSION } from "@/lib/db/client";

export const BACKUP_TABLES = [
  "villages",
  "farmers",
  "motors",
  "irrigations",
  "payments",
  "workers",
  "attendance",
  "expenses",
  "notes",
  "meta",
  "milkParties",
  "milkEntries",
  "milkPayments",
  "workerPayments",
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];
const MILK_TABLES = new Set<BackupTable>(["milkParties", "milkEntries", "milkPayments"]);
const WORKER_PAYMENT_TABLES = new Set<BackupTable>(["workerPayments"]);

export interface ValidatedBackup {
  app: "aadi-farmos";
  schemaVersion: number;
  exportedAt: number;
  counts: Record<BackupTable, number>;
  data: Record<BackupTable, Record<string, unknown>[]>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ENUMS: Record<string, readonly string[]> = {
  powerSource: ["electric", "diesel", "solar"],
  direction: ["received", "paid"],
  method: ["cash", "upi", "bank", "cheque", "other"],
  wageType: ["daily", "hourly", "contract"],
  status: ["present", "half", "absent"],
  category: ["diesel", "electricity", "repair", "seeds", "fertilizer", "transport", "labour", "other"],
  currency: ["INR"],
  language: ["hi", "en"],
};

const BASE_FIELDS = ["id", "createdAt", "updatedAt", "deletedAt"] as const;
const RECORD_FIELDS: Record<BackupTable, readonly string[]> = {
  villages: ["name", "tehsil", "district", "state", "pincode"],
  farmers: [
    "name", "phone", "villageId", "address", "fatherName", "notes",
    "ratePerBigha", "photo", "openingBalance",
  ],
  motors: ["name", "villageId", "powerSource", "hp", "hourlyRate", "ownerId", "active"],
  irrigations: [
    "motorId", "farmerId", "entryDate", "startedAt", "endedAt", "durationMinutes",
    "bigha", "rateSnapshot", "amount", "paid", "remarks",
  ],
  payments: ["farmerId", "direction", "amount", "method", "occurredAt", "reference", "notes"],
  workers: ["name", "phone", "villageId", "skill", "wageType", "defaultWage", "linkedFarmerId", "active"],
  attendance: [
    "workerId",
    "date",
    "status",
    "hours",
    "wageSnapshot",
    "amount",
    "paid",
    "remarks",
    "dayFraction",
    "siteType",
    "workType",
    "payType",
    "quantity",
    "rate",
    "wageAmount",
    "notes",
    "batchId",
  ],
  expenses: ["category", "amount", "occurredAt", "motorId", "vendor", "notes"],
  notes: ["title", "body", "pinned", "remindAt"],
  meta: ["ownerName", "defaultVillageId", "defaultMotorId", "defaultRatePerBigha", "currency", "schemaVersion", "language"],
  milkParties: ["name", "phone", "defaultRatePerLitre", "defaultDailyLitres", "defaultDirection", "archived", "notes"],
  milkEntries: ["partyId", "entryDate", "direction", "quantityLitres", "ratePerLitre", "amount", "notes"],
  milkPayments: ["partyId", "direction", "amount", "occurredAt", "notes"],
  workerPayments: ["workerId", "date", "type", "amount", "note"],
};

function invalid(reason: string): never {
  throw new Error(`Backup rejected: ${reason}. The existing data was not changed.`);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(row: Record<string, unknown>, key: string, context: string): void {
  if (typeof row[key] !== "string") invalid(`${context}: “${key}” must be text`);
}

function optionalString(row: Record<string, unknown>, key: string, context: string): void {
  if (key in row && row[key] !== undefined && typeof row[key] !== "string") {
    invalid(`${context}: “${key}” must be text`);
  }
}

function requireId(row: Record<string, unknown>, key: string, context: string): void {
  const value = row[key];
  if (typeof value !== "string" || !UUID_RE.test(value)) {
    invalid(`${context}: “${key}” must be a UUID`);
  }
}

function optionalId(row: Record<string, unknown>, key: string, context: string): void {
  if (key in row && row[key] !== undefined) requireId(row, key, context);
}

function requireNumber(
  row: Record<string, unknown>,
  key: string,
  context: string,
  minimum = -Infinity,
  exclusive = false,
): void {
  const value = row[key];
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    (exclusive ? value <= minimum : value < minimum)
  ) {
    invalid(`${context}: “${key}” has an invalid number`);
  }
}

function optionalNumber(
  row: Record<string, unknown>,
  key: string,
  context: string,
  minimum = -Infinity,
  exclusive = false,
): void {
  if (key in row && row[key] !== undefined) {
    requireNumber(row, key, context, minimum, exclusive);
  }
}

function timestamp(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    Number.isFinite(new Date(value).getTime())
  );
}

function requireTimestamp(row: Record<string, unknown>, key: string, context: string): void {
  if (!timestamp(row[key])) invalid(`${context}: “${key}” is not a valid date`);
}

function optionalTimestamp(row: Record<string, unknown>, key: string, context: string): void {
  if (key in row && row[key] !== undefined && !timestamp(row[key])) {
    invalid(`${context}: “${key}” is not a valid date`);
  }
}

function requireBoolean(row: Record<string, unknown>, key: string, context: string): void {
  if (typeof row[key] !== "boolean") invalid(`${context}: “${key}” must be true or false`);
}

function requireEnum(row: Record<string, unknown>, key: string, context: string): void {
  const values = ENUMS[key];
  if (!values || typeof row[key] !== "string" || !values.includes(row[key])) {
    invalid(`${context}: “${key}” is unsupported`);
  }
}

function requireEnumValues(
  row: Record<string, unknown>,
  key: string,
  values: readonly string[],
  context: string,
): void {
  if (typeof row[key] !== "string" || !values.includes(row[key])) {
    invalid(`${context}: “${key}” is unsupported`);
  }
}

function optionalEnumValues(
  row: Record<string, unknown>,
  key: string,
  values: readonly string[],
  context: string,
): void {
  if (key in row && row[key] !== undefined) {
    requireEnumValues(row, key, values, context);
  }
}

function validateBase(row: Record<string, unknown>, table: BackupTable, context: string): void {
  if (table === "meta") {
    if (row.id !== "singleton") invalid(`${context}: app settings ID must be “singleton”`);
  } else {
    requireId(row, "id", context);
  }
  requireTimestamp(row, "createdAt", context);
  requireTimestamp(row, "updatedAt", context);
  if (row.deletedAt !== null && !timestamp(row.deletedAt)) {
    invalid(`${context}: “deletedAt” is not a valid date or null`);
  }
}

function validateAllowedFields(row: Record<string, unknown>, table: BackupTable, context: string): void {
  const allowed = new Set<string>([...BASE_FIELDS, ...RECORD_FIELDS[table]]);
  for (const key of Object.keys(row)) {
    if (!allowed.has(key)) invalid(`${context}: “${key}” is not supported by this backup version`);
  }
}

function validateRow(
  row: Record<string, unknown>,
  table: BackupTable,
  context: string,
  backupSchemaVersion: number,
): void {
  validateAllowedFields(row, table, context);
  validateBase(row, table, context);
  switch (table) {
    case "villages":
      requireString(row, "name", context);
      for (const key of ["tehsil", "district", "state", "pincode"]) optionalString(row, key, context);
      break;
    case "farmers":
      requireString(row, "name", context);
      optionalString(row, "phone", context);
      optionalString(row, "address", context);
      optionalString(row, "fatherName", context);
      optionalString(row, "notes", context);
      optionalString(row, "photo", context);
      optionalId(row, "villageId", context);
      requireNumber(row, "ratePerBigha", context, 0);
      requireNumber(row, "openingBalance", context);
      break;
    case "motors":
      requireString(row, "name", context);
      optionalId(row, "villageId", context);
      optionalId(row, "ownerId", context);
      requireEnum(row, "powerSource", context);
      requireNumber(row, "hourlyRate", context, 0);
      if ("hp" in row && row.hp !== undefined) requireNumber(row, "hp", context, 0);
      requireBoolean(row, "active", context);
      break;
    case "irrigations":
      requireId(row, "motorId", context);
      requireId(row, "farmerId", context);
      requireTimestamp(row, "entryDate", context);
      requireTimestamp(row, "startedAt", context);
      if (row.endedAt !== null && !timestamp(row.endedAt)) invalid(`${context}: “endedAt” is invalid`);
      requireNumber(row, "durationMinutes", context, 0);
      requireNumber(row, "bigha", context, 0, backupSchemaVersion > 1);
      requireNumber(row, "rateSnapshot", context, 0);
      requireNumber(row, "amount", context, 0);
      requireBoolean(row, "paid", context);
      optionalString(row, "remarks", context);
      break;
    case "payments":
      requireId(row, "farmerId", context);
      requireEnum(row, "direction", context);
      requireNumber(row, "amount", context, 0, true);
      requireEnum(row, "method", context);
      requireTimestamp(row, "occurredAt", context);
      optionalString(row, "reference", context);
      optionalString(row, "notes", context);
      break;
    case "workers":
      requireString(row, "name", context);
      optionalString(row, "phone", context);
      optionalId(row, "villageId", context);
      optionalString(row, "skill", context);
      requireEnum(row, "wageType", context);
      requireNumber(row, "defaultWage", context, 0);
      optionalId(row, "linkedFarmerId", context);
      requireBoolean(row, "active", context);
      break;
    case "attendance":
      requireId(row, "workerId", context);
      requireTimestamp(row, "date", context);
      requireEnum(row, "status", context);
      if ("hours" in row && row.hours !== undefined) requireNumber(row, "hours", context, 0);
      requireNumber(row, "wageSnapshot", context, 0);
      requireNumber(row, "amount", context, 0);
      requireBoolean(row, "paid", context);
      optionalString(row, "remarks", context);
      optionalNumber(row, "dayFraction", context, 0);
      optionalEnumValues(row, "siteType", ["ghar", "khet", "dukan", "other"], context);
      optionalString(row, "workType", context);
      optionalEnumValues(row, "payType", ["daily", "piece"], context);
      optionalNumber(row, "quantity", context, 0);
      optionalNumber(row, "rate", context, 0);
      optionalNumber(row, "wageAmount", context, 0);
      optionalString(row, "notes", context);
      optionalString(row, "batchId", context);
      break;
    case "expenses":
      requireEnum(row, "category", context);
      requireNumber(row, "amount", context, 0, true);
      requireTimestamp(row, "occurredAt", context);
      optionalId(row, "motorId", context);
      optionalString(row, "vendor", context);
      optionalString(row, "notes", context);
      break;
    case "notes":
      requireString(row, "title", context);
      requireString(row, "body", context);
      requireBoolean(row, "pinned", context);
      optionalTimestamp(row, "remindAt", context);
      break;
    case "meta":
      optionalString(row, "ownerName", context);
      optionalId(row, "defaultVillageId", context);
      optionalId(row, "defaultMotorId", context);
      if ("defaultRatePerBigha" in row && row.defaultRatePerBigha !== undefined) requireNumber(row, "defaultRatePerBigha", context, 0);
      requireEnum(row, "currency", context);
      if (!Number.isInteger(row.schemaVersion) || (row.schemaVersion as number) < 1) {
        invalid(`${context}: app settings schema version is invalid`);
      }
      if ((row.schemaVersion as number) > backupSchemaVersion) {
        invalid(`${context}: app settings version does not match the backup`);
      }
      requireEnum(row, "language", context);
      break;
    case "milkParties":
      requireString(row, "name", context);
      optionalString(row, "phone", context);
      requireNumber(row, "defaultRatePerLitre", context, 0);
      requireNumber(row, "defaultDailyLitres", context, 0);
      optionalEnumValues(row, "defaultDirection", ["IN", "OUT"], context);
      requireBoolean(row, "archived", context);
      optionalString(row, "notes", context);
      break;
    case "milkEntries":
      requireId(row, "partyId", context);
      requireTimestamp(row, "entryDate", context);
      requireEnumValues(row, "direction", ["IN", "OUT"], context);
      requireNumber(row, "quantityLitres", context, 0, true);
      requireNumber(row, "ratePerLitre", context, 0);
      requireNumber(row, "amount", context, 0);
      optionalString(row, "notes", context);
      break;
    case "milkPayments":
      requireId(row, "partyId", context);
      requireEnum(row, "direction", context);
      requireNumber(row, "amount", context, 0, true);
      requireTimestamp(row, "occurredAt", context);
      optionalString(row, "notes", context);
      break;
    case "workerPayments":
      requireId(row, "workerId", context);
      requireTimestamp(row, "date", context);
      requireEnumValues(row, "type", ["advance", "payment"], context);
      requireNumber(row, "amount", context, 0, true);
      optionalString(row, "note", context);
      break;
  }
}

function localMidnight(timestampMs: number): number {
  const date = new Date(timestampMs);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function validateBackupPayload(value: unknown): ValidatedBackup {
  if (!isObject(value)) invalid("the JSON root must be an object");
  const allowedRootFields = new Set(["app", "schemaVersion", "exportedAt", "counts", "data"]);
  for (const key of Object.keys(value)) {
    if (!allowedRootFields.has(key)) invalid(`unexpected “${key}” field in the backup`);
  }
  if (value.app !== "aadi-farmos") invalid("the file is not an Aadi FarmOS backup");
  if (
    !Number.isInteger(value.schemaVersion) ||
    (value.schemaVersion as number) < 1 ||
    (value.schemaVersion as number) > SCHEMA_VERSION
  ) {
    invalid(`schema version must be between 1 and ${SCHEMA_VERSION}`);
  }
  if (!timestamp(value.exportedAt)) invalid("export time is invalid");
  const rawData = value.data;
  const rawCounts = value.counts;
  if (!isObject(rawData) || !isObject(rawCounts)) invalid("tables and record counts are required");

  const schemaVersion = value.schemaVersion as number;
  const data = {} as Record<BackupTable, Record<string, unknown>[]>;
  const counts = {} as Record<BackupTable, number>;
  const seenIds = new Set<string>();

  for (const table of BACKUP_TABLES) {
    if (
      schemaVersion < 3 &&
      MILK_TABLES.has(table) &&
      !(table in rawData) &&
      !(table in rawCounts)
    ) {
      data[table] = [];
      counts[table] = 0;
      continue;
    }
    if (
      schemaVersion < 4 &&
      WORKER_PAYMENT_TABLES.has(table) &&
      !(table in rawData) &&
      !(table in rawCounts)
    ) {
      data[table] = [];
      counts[table] = 0;
      continue;
    }
    const rawRows = rawData[table];
    const count = rawCounts[table];
    if (!Array.isArray(rawRows)) invalid(`the “${table}” table is missing or is not a list`);
    if (!Number.isSafeInteger(count) || count !== rawRows.length) {
      invalid(`the “${table}” record count does not match the file`);
    }
    const normalized: Record<string, unknown>[] = [];
    rawRows.forEach((rawRow, index) => {
      const context = `${table} record ${index + 1}`;
      if (!isObject(rawRow)) invalid(`${context} must be an object`);
      const row = { ...rawRow };
      if (schemaVersion === 1 && table === "farmers") {
        if (!("ratePerBigha" in row)) row.ratePerBigha = 0;
        if (!("openingBalance" in row)) row.openingBalance = 0;
      }
      if (schemaVersion === 1 && table === "irrigations") {
        if (!("entryDate" in row)) {
          if (!timestamp(row.startedAt)) invalid(`${context}: cannot derive a date from “startedAt”`);
          row.entryDate = localMidnight(row.startedAt);
        }
        if (!("bigha" in row)) row.bigha = 0;
      }
      validateRow(row, table, context, schemaVersion);
      const id = row.id;
      if (typeof id !== "string") invalid(`${context} has no ID`);
      if (table !== "meta") {
        if (seenIds.has(id)) invalid(`the backup contains duplicate record ID “${id}”`);
        seenIds.add(id);
      }
      normalized.push(row);
    });
    data[table] = normalized;
    counts[table] = normalized.length;
  }

  for (const key of Object.keys(rawData)) {
    if (!(BACKUP_TABLES as readonly string[]).includes(key)) invalid(`unexpected “${key}” entry in data`);
  }
  for (const key of Object.keys(rawCounts)) {
    if (!(BACKUP_TABLES as readonly string[]).includes(key)) invalid(`unexpected “${key}” entry in counts`);
  }

  if (data.meta.length > 1) invalid("the app settings table can contain only one singleton record");
  const ids = (table: BackupTable) => new Set(data[table].map((row) => row.id));
  const refs: [BackupTable, string, BackupTable, string][] = [
    ["farmers", "villageId", "villages", "Village"],
    ["motors", "villageId", "villages", "Village"],
    ["motors", "ownerId", "farmers", "Farmer"],
    ["irrigations", "farmerId", "farmers", "Farmer"],
    ["irrigations", "motorId", "motors", "Motor"],
    ["payments", "farmerId", "farmers", "Farmer"],
    ["attendance", "workerId", "workers", "Worker"],
    ["workers", "villageId", "villages", "Village"],
    ["workers", "linkedFarmerId", "farmers", "Farmer"],
    ["expenses", "motorId", "motors", "Motor"],
    ["meta", "defaultVillageId", "villages", "Village"],
    ["meta", "defaultMotorId", "motors", "Motor"],
    ["milkEntries", "partyId", "milkParties", "Milk Party"],
    ["milkPayments", "partyId", "milkParties", "Milk Party"],
    ["workerPayments", "workerId", "workers", "Worker"],
  ];
  for (const [table, key, parent, label] of refs) {
    const parentIds = ids(parent);
    for (const row of data[table]) {
      const id = row[key];
      if (typeof id === "string" && !parentIds.has(id)) {
        invalid(`${table} record refers to a missing ${label} (${id})`);
      }
    }
  }

  if (data.meta[0]) data.meta[0].schemaVersion = SCHEMA_VERSION;
  return {
    app: "aadi-farmos",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: value.exportedAt,
    counts,
    data,
  };
}

export function parseBackupText(text: string): ValidatedBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    invalid("the file is not valid JSON");
  }
  return validateBackupPayload(parsed);
}

export function totalBackupRows(backup: ValidatedBackup): number {
  return BACKUP_TABLES.reduce((total, table) => total + backup.counts[table], 0);
}