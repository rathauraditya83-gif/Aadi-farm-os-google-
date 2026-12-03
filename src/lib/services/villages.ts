/**
 * Village helpers — find-or-create by case-insensitive name.
 * Keeps Phase 2 simple: farmers can be added with a free-text village
 * and we materialize a Village row on demand.
 */

import { getRepositories } from "@/lib/db/repositories";
import type { UUID, Village } from "@/lib/db/types";

export async function findOrCreateVillageByName(
  raw: string | undefined | null,
): Promise<UUID | undefined> {
  const name = (raw ?? "").trim();
  if (!name) return undefined;
  const repos = getRepositories();
  const existing = await repos.villages.raw
    .filter((v) => v.deletedAt === null && v.name.toLowerCase() === name.toLowerCase())
    .first();
  if (existing) return existing.id;
  const created = await repos.villages.create({ name } as Omit<Village, "id" | "createdAt" | "updatedAt" | "deletedAt">);
  return created.id;
}
