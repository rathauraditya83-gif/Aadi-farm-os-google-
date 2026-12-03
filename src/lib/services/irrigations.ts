import { getDb } from "@/lib/db/client";
import { newId } from "@/lib/db/repositories/base";
import type { Irrigation, UUID } from "@/lib/db/types";
import { startOfLocalDay } from "@/lib/format";

export interface IrrigationCreateInput {
  farmerId: UUID;
  motorId: UUID;
  entryDate: number;
  startedAt: number;
  endedAt: number | null;
  durationMinutes: number;
  bigha: number;
  rateSnapshot: number;
  amount: number;
  remarks?: string;
}

export interface IrrigationUpdateInput {
  farmerId: UUID;
  motorId: UUID;
  villageId?: UUID;
  startedAt: number;
  durationMinutes: number;
  bigha: number;
  rateSnapshot: number;
  amount: number;
  remarks?: string;
}

function validateFields(input: {
  startedAt: number;
  durationMinutes: number;
  bigha: number;
  rateSnapshot: number;
  amount: number;
}): void {
  if (!Number.isSafeInteger(input.startedAt) || input.startedAt < 0) {
    throw new Error("Choose a valid irrigation date and time.");
  }
  if (!Number.isSafeInteger(input.durationMinutes) || input.durationMinutes < 0) {
    throw new Error("Duration must be zero or more minutes.");
  }
  if (!Number.isFinite(input.bigha) || input.bigha <= 0) {
    throw new Error("Bigha must be greater than zero.");
  }
  if (!Number.isFinite(input.rateSnapshot) || input.rateSnapshot < 0) {
    throw new Error("Rate cannot be negative.");
  }
  if (!Number.isFinite(input.amount) || input.amount < 0) {
    throw new Error("Amount cannot be negative.");
  }
  const calculatedAmount = input.bigha * input.rateSnapshot;
  const tolerance = Math.max(0.000001, Math.abs(calculatedAmount) * 1e-10);
  if (Math.abs(input.amount - calculatedAmount) > tolerance) {
    throw new Error("Amount must equal bigha multiplied by the rate.");
  }
}

export async function createIrrigation(input: IrrigationCreateInput): Promise<Irrigation> {
  validateFields(input);
  const db = getDb();
  return db.transaction(
    "rw",
    [db.irrigations, db.farmers, db.motors, db.villages],
    async () => {
      const [farmer, motor] = await Promise.all([
        db.farmers.get(input.farmerId),
        db.motors.get(input.motorId),
      ]);
      if (!farmer || farmer.deletedAt !== null) {
        throw new Error("Select an active farmer.");
      }
      if (!motor || motor.deletedAt !== null) {
        throw new Error("Select an active motor.");
      }
      if (farmer.villageId) {
        const village = await db.villages.get(farmer.villageId);
        if (!village) {
          throw new Error("The selected farmer's village no longer exists.");
        }
      }

      const ts = Date.now();
      const created: Irrigation = {
        id: newId(),
        motorId: motor.id,
        farmerId: farmer.id,
        entryDate: input.entryDate,
        startedAt: input.startedAt,
        endedAt: input.endedAt,
        durationMinutes: input.durationMinutes,
        bigha: input.bigha,
        rateSnapshot: input.rateSnapshot,
        amount: input.amount,
        paid: false,
        remarks: input.remarks?.trim() || undefined,
        createdAt: ts,
        updatedAt: ts,
        deletedAt: null,
      };
      await db.irrigations.add(created);
      return created;
    },
  );
}

export async function updateIrrigation(
  id: UUID,
  input: IrrigationUpdateInput,
): Promise<Irrigation> {
  validateFields(input);
  const db = getDb();
  return db.transaction(
    "rw",
    [db.irrigations, db.farmers, db.motors, db.villages],
    async () => {
      const current = await db.irrigations.get(id);
      if (!current || current.deletedAt !== null) {
        throw new Error("This irrigation entry is no longer active.");
      }

      const [farmer, motor, previousFarmer] = await Promise.all([
        db.farmers.get(input.farmerId),
        db.motors.get(input.motorId),
        db.farmers.get(current.farmerId),
      ]);
      if (!farmer) throw new Error("The selected farmer no longer exists.");
      if (!motor) throw new Error("The selected motor no longer exists.");
      if (farmer.deletedAt !== null && farmer.id !== current.farmerId) {
        throw new Error("Restore the selected farmer before linking this irrigation.");
      }
      if (motor.deletedAt !== null && motor.id !== current.motorId) {
        throw new Error("Restore the selected motor before linking this irrigation.");
      }

      const selectedVillageId = input.villageId ?? undefined;
      if ((farmer.villageId ?? undefined) !== selectedVillageId) {
        throw new Error("Choose a farmer from the selected village.");
      }
      if (selectedVillageId) {
        const village = await db.villages.get(selectedVillageId);
        if (!village) {
          throw new Error("The selected village no longer exists.");
        }
        if (
          village.deletedAt !== null &&
          selectedVillageId !== (previousFarmer?.villageId ?? undefined)
        ) {
          throw new Error("Restore the selected village before linking this irrigation.");
        }
      }

      const durationMs = input.durationMinutes * 60_000;
      const endedAt = input.durationMinutes === 0 ? null : input.startedAt + durationMs;
      if (endedAt !== null && !Number.isSafeInteger(endedAt)) {
        throw new Error("The duration is too long for this date and time.");
      }
      const updated: Irrigation = {
        ...current,
        id: current.id,
        farmerId: farmer.id,
        motorId: motor.id,
        entryDate: startOfLocalDay(input.startedAt),
        startedAt: input.startedAt,
        endedAt,
        durationMinutes: input.durationMinutes,
        bigha: input.bigha,
        rateSnapshot: input.rateSnapshot,
        amount: input.amount,
        remarks: input.remarks?.trim() ?? "",
        updatedAt: Date.now(),
      };
      await db.irrigations.put(updated);
      return updated;
    },
  );
}

export async function softDeleteIrrigation(id: UUID): Promise<void> {
  const db = getDb();
  await db.transaction("rw", [db.irrigations], async () => {
    const current = await db.irrigations.get(id);
    if (!current || current.deletedAt !== null) {
      throw new Error("This irrigation entry is already deleted or no longer exists.");
    }
    const timestamp = Date.now();
    await db.irrigations.update(id, { deletedAt: timestamp, updatedAt: timestamp });
  });
}

export async function restoreIrrigation(id: UUID): Promise<void> {
  const db = getDb();
  await db.transaction(
    "rw",
    [db.irrigations, db.farmers, db.motors, db.villages],
    async () => {
      const record = await db.irrigations.get(id);
      if (!record || record.deletedAt === null) {
        throw new Error("This irrigation entry is not in Trash.");
      }
      const [farmer, motor] = await Promise.all([
        db.farmers.get(record.farmerId),
        db.motors.get(record.motorId),
      ]);
      if (!farmer || !motor) {
        throw new Error("Cannot restore: the linked farmer or motor is missing.");
      }
      if (farmer.deletedAt !== null) {
        throw new Error(
          `Restore the linked farmer (${farmer.name}) before restoring this irrigation.`,
        );
      }
      if (motor.deletedAt !== null) {
        throw new Error(
          `Cannot restore: the linked motor (${motor.name}) is deleted.`,
        );
      }
      if (farmer.villageId && !(await db.villages.get(farmer.villageId))) {
        throw new Error("Cannot restore: the linked farmer's village is missing.");
      }
      const timestamp = Date.now();
      await db.irrigations.update(id, { deletedAt: null, updatedAt: timestamp });
    },
  );
}