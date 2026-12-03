/**
 * Motor helpers — Phase 2 keeps Motor management lightweight; users can
 * pick from existing motors or create a quick "Default Motor" inline.
 * Full motor administration ships with the Irrigation module's settings
 * in a later phase.
 */

import { getRepositories } from "@/lib/db/repositories";
import type { Motor, UUID } from "@/lib/db/types";

const DEFAULT_NAME = "Default Motor";

export async function ensureDefaultMotor(): Promise<Motor> {
  const repos = getRepositories();
  const motors = await repos.motors.list();
  if (motors.length > 0) return motors[0];
  return repos.motors.create({
    name: DEFAULT_NAME,
    powerSource: "electric",
    hourlyRate: 0,
    active: true,
  } as Omit<Motor, "id" | "createdAt" | "updatedAt" | "deletedAt">);
}

export async function createMotor(name: string): Promise<Motor> {
  const repos = getRepositories();
  const trimmed = name.trim() || DEFAULT_NAME;
  return repos.motors.create({
    name: trimmed,
    powerSource: "electric",
    hourlyRate: 0,
    active: true,
  } as Omit<Motor, "id" | "createdAt" | "updatedAt" | "deletedAt">);
}

export type { UUID };
