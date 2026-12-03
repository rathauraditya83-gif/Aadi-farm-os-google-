/**
 * Generic repository implementing the soft-delete-aware CRUD lifecycle
 * shared by every Aadi FarmOS entity.
 *
 * All writes:
 *   - assign a UUID v4 if missing
 *   - set createdAt / updatedAt automatically
 *   - never hard-delete by default (use `purge` for that)
 *
 * All reads:
 *   - exclude soft-deleted rows unless `{ includeDeleted: true }`
 */

import type { Table } from "dexie";
import type { BaseEntity, Timestamp, UUID } from "../types";

export interface ListOptions {
  includeDeleted?: boolean;
  limit?: number;
  offset?: number;
}

export function newId(): UUID {
  // crypto.randomUUID is available in all modern browsers + secure contexts.
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  // Deterministic RFC4122 v4 fallback.
  const bytes = new Uint8Array(16);
  (globalThis.crypto ?? require("crypto").webcrypto).getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function now(): Timestamp {
  return Date.now();
}

export class BaseRepository<T extends BaseEntity> {
  constructor(protected readonly table: Table<T, string>) {}

  /** Create a new record. Returns the persisted entity (with id/timestamps). */
  async create(input: Omit<T, "id" | "createdAt" | "updatedAt" | "deletedAt"> & Partial<Pick<T, "id">>): Promise<T> {
    const ts = now();
    const entity = {
      ...(input as object),
      id: (input as { id?: UUID }).id ?? newId(),
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    } as T;
    await this.table.add(entity);
    return entity;
  }

  /** Upsert (used by sync/import paths). */
  async put(entity: T): Promise<T> {
    const merged = { ...entity, updatedAt: now() } as T;
    await this.table.put(merged);
    return merged;
  }

  /** Patch by id; bumps updatedAt. Returns updated entity or null. */
  async update(id: UUID, patch: Partial<Omit<T, "id" | "createdAt">>): Promise<T | null> {
    const current = await this.table.get(id);
    if (!current) return null;
    const merged = { ...current, ...patch, updatedAt: now() } as T;
    await this.table.put(merged);
    return merged;
  }

  /** Read by id. Excludes soft-deleted unless includeDeleted=true. */
  async getById(id: UUID, opts: { includeDeleted?: boolean } = {}): Promise<T | undefined> {
    const row = await this.table.get(id);
    if (!row) return undefined;
    if (!opts.includeDeleted && row.deletedAt !== null) return undefined;
    return row;
  }

  /** List all (filtered to non-deleted by default). */
  async list(opts: ListOptions = {}): Promise<T[]> {
    let coll = this.table.toCollection();
    if (!opts.includeDeleted) {
      coll = coll.filter((r) => r.deletedAt === null);
    }
    if (opts.offset) coll = coll.offset(opts.offset);
    if (opts.limit) coll = coll.limit(opts.limit);
    return coll.toArray();
  }

  /** Count non-deleted rows (or all when includeDeleted=true). */
  async count(opts: { includeDeleted?: boolean } = {}): Promise<number> {
    if (opts.includeDeleted) return this.table.count();
    return this.table.filter((r) => r.deletedAt === null).count();
  }

  /** Soft delete. */
  async remove(id: UUID): Promise<boolean> {
    const ts = now();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updated = await this.table.update(id, { deletedAt: ts, updatedAt: ts } as any);
    return updated > 0;
  }

  /** Undo soft delete. */
  async restore(id: UUID): Promise<boolean> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updated = await this.table.update(id, { deletedAt: null, updatedAt: now() } as any);
    return updated > 0;
  }

  /** Hard delete — permanent. Use only for purge/admin flows. */
  async purge(id: UUID): Promise<void> {
    await this.table.delete(id);
  }

  /** Direct table access for advanced queries (live queries, indexes). */
  get raw(): Table<T, string> {
    return this.table;
  }
}
