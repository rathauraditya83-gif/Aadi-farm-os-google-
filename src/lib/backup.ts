/**
 * Full-database JSON backup + restore. Runs entirely offline.
 * Backup history is stored in localStorage for quick auditing.
 */

import { getDb, SCHEMA_VERSION } from "@/lib/db/client";
import {
  BACKUP_TABLES,
  parseBackupText,
  type ValidatedBackup,
} from "@/lib/backup-validation";

const HISTORY_KEY = "aadi.backup.history";
const AUTO_KEY = "aadi.backup.auto";
const TABLES = BACKUP_TABLES;
const SAFETY_DB_NAME = "aadi-farmos-safety-copies";
const SAFETY_STORE_NAME = "snapshots";
const SAFETY_COPY_KEY = "before-replace";

export type BackupFile = ValidatedBackup;

export interface BackupHistoryEntry {
  at: number;
  size: number;
  totalRows: number;
  kind: "export" | "import";
  filename?: string;
}

export interface AutoBackupSettings {
  enabled: boolean;
  frequencyDays: number;
  lastReminderAt: number | null;
}

export function readHistory(): BackupHistoryEntry[] {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

function pushHistory(entry: BackupHistoryEntry) {
  try {
    const list = readHistory();
    list.unshift(entry);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    // History is optional; a completed data export/import must not be reported as failed.
  }
}

export function readAutoSettings(): AutoBackupSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(AUTO_KEY) || "null");
    if (raw && typeof raw === "object") return { ...defaults(), ...raw };
  } catch {
    /* ignore */
  }
  return defaults();
}

function defaults(): AutoBackupSettings {
  return { enabled: false, frequencyDays: 7, lastReminderAt: null };
}

export function writeAutoSettings(s: AutoBackupSettings) {
  localStorage.setItem(AUTO_KEY, JSON.stringify(s));
}

export async function computeStats(): Promise<Record<string, number>> {
  const db = getDb();
  const entries = await Promise.all(
    TABLES.map(async (t) => [t, await db.table(t).count()] as const),
  );
  return Object.fromEntries(entries);
}

export async function buildBackup(): Promise<BackupFile> {
  const db = getDb();
  const data = {} as BackupFile["data"];
  const counts = {} as BackupFile["counts"];
  await db.transaction("r", TABLES as unknown as string[], async () => {
    for (const t of TABLES) {
      // Read all rows, including soft-deleted records, so backups can recover them.
      const rows = await db.table(t).toArray();
      data[t] = rows;
      counts[t] = rows.length;
    }
  });
  return {
    app: "aadi-farmos",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: Date.now(),
    counts,
    data,
  };
}

function saveReplaceSafetyCopy(backup: BackupFile): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(SAFETY_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const safetyDb = request.result;
      if (!safetyDb.objectStoreNames.contains(SAFETY_STORE_NAME)) {
        safetyDb.createObjectStore(SAFETY_STORE_NAME, { keyPath: "key" });
      }
    };
    request.onerror = () => {
      reject(request.error ?? new Error("Could not open local safety storage."));
    };
    request.onsuccess = () => {
      const safetyDb = request.result;
      try {
        const transaction = safetyDb.transaction(SAFETY_STORE_NAME, "readwrite");
        transaction.objectStore(SAFETY_STORE_NAME).put({
          key: SAFETY_COPY_KEY,
          savedAt: Date.now(),
          backup,
        });
        transaction.oncomplete = () => {
          safetyDb.close();
          resolve();
        };
        transaction.onerror = () => {
          safetyDb.close();
          reject(transaction.error ?? new Error("Could not save the local safety copy."));
        };
        transaction.onabort = () => {
          safetyDb.close();
          reject(transaction.error ?? new Error("Could not save the local safety copy."));
        };
      } catch (error) {
        safetyDb.close();
        reject(error);
      }
    };
  });
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportBackup(): Promise<BackupHistoryEntry> {
  const backup = await buildBackup();
  const text = JSON.stringify(backup, null, 2);
  const bytes = new Blob([text], { type: "application/json" });
  const dt = new Date(backup.exportedAt);
  const stamp = `${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, "0")}${String(dt.getDate()).padStart(2, "0")}-${String(dt.getHours()).padStart(2, "0")}${String(dt.getMinutes()).padStart(2, "0")}`;
  const filename = `aadi-farmos-backup-${stamp}.json`;
  download(bytes, filename);
  const totalRows = Object.values(backup.counts).reduce((a, b) => a + b, 0);
  const entry: BackupHistoryEntry = {
    at: backup.exportedAt,
    size: bytes.size,
    totalRows,
    kind: "export",
    filename,
  };
  pushHistory(entry);
  const auto = readAutoSettings();
  if (auto.enabled) {
    try {
      writeAutoSettings({ ...auto, lastReminderAt: Date.now() });
    } catch {
      // A reminder timestamp must not invalidate an already-downloaded backup.
    }
  }
  return entry;
}

export async function importBackup(
  file: File,
  mode: "merge" | "replace" = "merge",
): Promise<BackupHistoryEntry> {
  const text = await file.text();
  const parsed = parseBackupText(text);
  const db = getDb();
  let safetySnapshot: BackupFile | null = null;

  if (mode === "replace") {
    safetySnapshot = await buildBackup();
    try {
      await saveReplaceSafetyCopy(safetySnapshot);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Unknown storage error.";
      throw new Error(
        `Replace was cancelled because a local safety copy could not be saved. No data was changed. ${detail}`,
        { cause: error },
      );
    }
  }

  let totalRows = 0;
  try {
    await db.transaction("rw", TABLES as unknown as string[], async () => {
      if (mode === "replace") {
        if (!safetySnapshot) throw new Error("The local safety copy is missing.");
        for (const t of TABLES) {
          const currentRows = await db.table(t).toArray();
          if (JSON.stringify(currentRows) !== JSON.stringify(safetySnapshot.data[t])) {
            throw new Error("Local data changed while preparing the safety copy. Please retry Replace.");
          }
        }
        for (const t of TABLES) await db.table(t).clear();
      }
      for (const t of TABLES) {
        const rows = parsed.data[t];
        totalRows += rows.length;
        if (rows.length) await db.table(t).bulkPut(rows);
      }
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown import error.";
    throw new Error(
      mode === "replace"
        ? `Replace failed. The database transaction was rolled back and your previous data is unchanged. The safety copy remains on this device. ${detail}`
        : `Merge failed. The database transaction was rolled back; no backup rows were applied. ${detail}`,
      { cause: error },
    );
  }

  const entry: BackupHistoryEntry = {
    at: Date.now(),
    size: new Blob([text]).size,
    totalRows,
    kind: "import",
    filename: file.name,
  };
  pushHistory(entry);
  return entry;
}

export async function clearAllData(): Promise<void> {
  const db = getDb();
  await db.transaction("rw", TABLES as unknown as string[], async () => {
    for (const t of TABLES) await db.table(t).clear();
  });
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}
