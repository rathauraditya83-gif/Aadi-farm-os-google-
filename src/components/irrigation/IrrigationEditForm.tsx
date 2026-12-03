import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Combobox, type ComboboxItem } from "@/components/forms/Combobox";
import { Button } from "@/components/ui/button";
import { getDb } from "@/lib/db/client";
import type { Irrigation } from "@/lib/db/types";
import { formatINR, startOfLocalDay } from "@/lib/format";
import {
  irrigationEditSchema,
  type IrrigationEditFormValues,
} from "@/lib/validators";
import { updateIrrigation } from "@/lib/services/irrigations";

interface Props {
  initial: Irrigation;
  returnTo: "profile" | "list";
}

export function IrrigationEditForm({ initial, returnTo }: Props) {
  const navigate = useNavigate();
  const related = useLiveQuery(async () => {
    const db = getDb();
    const [farmers, motors, villages] = await Promise.all([
      db.farmers.toArray(),
      db.motors.toArray(),
      db.villages.toArray(),
    ]);
    return { farmers, motors, villages };
  }, [initial.id]);

  const form = useForm<IrrigationEditFormValues>({
    resolver: zodResolver(irrigationEditSchema),
    defaultValues: {
      farmerId: initial.farmerId,
      motorId: initial.motorId,
      villageId: "__none__",
      startedAtLocal: toLocalDateTimeInputValue(initial.startedAt),
      durationHours: initial.durationMinutes / 60,
      bigha: initial.bigha,
      ratePerBigha: initial.rateSnapshot,
      amount: initial.amount,
      remarks: initial.remarks ?? "",
    },
  });

  const farmerId = form.watch("farmerId");
  const motorId = form.watch("motorId");
  const villageSelection = form.watch("villageId") ?? "__none__";
  const amount = form.watch("amount");
  const bigha = form.watch("bigha");
  const rate = form.watch("ratePerBigha");

  useEffect(() => {
    const farmer = related?.farmers.find((item) => item.id === initial.farmerId);
    if (farmer && !form.getFieldState("villageId").isDirty) {
      form.setValue("villageId", farmer.villageId ?? "__none__", {
        shouldDirty: false,
      });
    }
  }, [form, initial.farmerId, related]);

  const initialFarmerVillageId = related?.farmers.find(
    (item) => item.id === initial.farmerId,
  )?.villageId;

  const villageItems = useMemo(
    () =>
      (related?.villages ?? [])
        .filter(
          (village) =>
            village.deletedAt === null || village.id === initialFarmerVillageId,
        )
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name)),
    [initialFarmerVillageId, related?.villages],
  );

  const farmerOptions = useMemo(() => {
    const targetVillage = villageSelection === "__none__" ? undefined : villageSelection;
    return (related?.farmers ?? [])
      .filter(
        (farmer) =>
          (farmer.deletedAt === null || farmer.id === initial.farmerId) &&
          (farmer.villageId ?? undefined) === targetVillage,
      )
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [initial.farmerId, related?.farmers, villageSelection]);

  const farmerItems: ComboboxItem[] = useMemo(
    () =>
      farmerOptions.map((farmer) => ({
        value: farmer.id,
        label: farmer.name,
        sub: [farmer.phone, farmer.deletedAt !== null ? "Deleted" : ""]
          .filter(Boolean)
          .join(" · "),
      })),
    [farmerOptions],
  );

  const motorOptions = useMemo(
    () =>
      (related?.motors ?? [])
        .filter((motor) => motor.deletedAt === null || motor.id === initial.motorId)
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name)),
    [initial.motorId, related?.motors],
  );

  const motorItems: ComboboxItem[] = useMemo(
    () =>
      motorOptions.map((motor) => ({
        value: motor.id,
        label: motor.deletedAt === null ? motor.name : `${motor.name} · deleted`,
      })),
    [motorOptions],
  );

  const areaRegistration = form.register("bigha", { valueAsNumber: true });
  const rateRegistration = form.register("ratePerBigha", { valueAsNumber: true });
  const amountRegistration = form.register("amount", { valueAsNumber: true });

  async function onSubmit(values: IrrigationEditFormValues) {
    const startedAt = fromLocalDateTimeInputValue(values.startedAtLocal);
    const durationMinutes = Math.round(values.durationHours * 60);
    try {
      const updated = await updateIrrigation(initial.id, {
        farmerId: values.farmerId,
        motorId: values.motorId,
        ...(values.villageId && values.villageId !== "__none__"
          ? { villageId: values.villageId }
          : {}),
        startedAt,
        durationMinutes,
        bigha: values.bigha,
        rateSnapshot: values.ratePerBigha,
        amount: values.amount,
        remarks: values.remarks,
      });
      toast.success(`Irrigation updated · ${formatINR(updated.amount)}`);
      if (returnTo === "profile") {
        await navigate({ to: "/farmers/$id", params: { id: updated.farmerId } });
      } else {
        await navigate({ to: "/irrigation" });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update irrigation.");
    }
  }

  const currentFarmer = related?.farmers.find((farmer) => farmer.id === farmerId);
  const currentMotor = related?.motors.find((motor) => motor.id === motorId);

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 px-4 py-5">
      <Field label="Village" error={form.formState.errors.villageId?.message}>
        <select
          {...form.register("villageId")}
          value={villageSelection}
          onChange={(event) => {
            const nextVillage = event.currentTarget.value;
            form.setValue("villageId", nextVillage, { shouldDirty: true, shouldValidate: true });
            if (
              currentFarmer &&
              (currentFarmer.villageId ?? "__none__") !== nextVillage
            ) {
              form.setValue("farmerId", "", { shouldDirty: true, shouldValidate: true });
            }
          }}
          className="form-input"
          aria-label="Village"
        >
          <option value="__none__">No village</option>
          {villageItems.map((village) => (
            <option key={village.id} value={village.id}>
              {village.name}{village.deletedAt !== null ? " · deleted" : ""}
            </option>
          ))}
        </select>
        <span className="block text-xs text-muted-foreground">
          The selected farmer determines this irrigation’s village.
        </span>
      </Field>

      <Field label="Farmer *" error={form.formState.errors.farmerId?.message}>
        <Combobox
          items={farmerItems}
          value={farmerId}
          onChange={(value) => {
            form.setValue("farmerId", value ?? "", { shouldDirty: true, shouldValidate: true });
            const farmer = related?.farmers.find((item) => item.id === value);
            if (farmer) {
              form.setValue("villageId", farmer.villageId ?? "__none__", {
                shouldDirty: true,
                shouldValidate: true,
              });
            }
          }}
          placeholder="Search farmer by name or phone"
          emptyHint="No farmers in this village"
          invalid={!!form.formState.errors.farmerId}
        />
      </Field>

      <Field label="Motor *" error={form.formState.errors.motorId?.message}>
        <Combobox
          items={motorItems}
          value={motorId}
          onChange={(value) => form.setValue("motorId", value ?? "", { shouldDirty: true, shouldValidate: true })}
          placeholder="Select motor"
          invalid={!!form.formState.errors.motorId}
        />
      </Field>

      <Field label="Date and time *" error={form.formState.errors.startedAtLocal?.message}>
        <input
          type="datetime-local"
          step="60"
          {...form.register("startedAtLocal")}
          className="form-input"
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Duration (hours) *" error={form.formState.errors.durationHours?.message}>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            {...form.register("durationHours", { valueAsNumber: true })}
            className="form-input"
          />
        </Field>
        <Field label="Area (bigha) *" error={form.formState.errors.bigha?.message}>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            {...areaRegistration}
            onChange={(event) => {
              areaRegistration.onChange(event);
              const nextArea = event.currentTarget.valueAsNumber;
              const currentRate = Number(form.getValues("ratePerBigha"));
              if (Number.isFinite(nextArea) && Number.isFinite(currentRate)) {
                form.setValue("amount", nextArea * currentRate, { shouldValidate: true });
              }
            }}
            className="form-input"
          />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Rate / bigha *" error={form.formState.errors.ratePerBigha?.message}>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            {...rateRegistration}
            onChange={(event) => {
              rateRegistration.onChange(event);
              const nextRate = event.currentTarget.valueAsNumber;
              const currentArea = Number(form.getValues("bigha"));
              if (Number.isFinite(nextRate) && Number.isFinite(currentArea)) {
                form.setValue("amount", currentArea * nextRate, { shouldValidate: true });
              }
            }}
            className="form-input"
          />
        </Field>
        <Field label="Amount (₹) *" error={form.formState.errors.amount?.message}>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            {...amountRegistration}
            onChange={(event) => {
              amountRegistration.onChange(event);
              const nextAmount = event.currentTarget.valueAsNumber;
              const currentArea = Number(form.getValues("bigha"));
              if (Number.isFinite(nextAmount) && currentArea > 0) {
                form.setValue("ratePerBigha", nextAmount / currentArea, { shouldValidate: true });
              }
            }}
            className="form-input"
          />
        </Field>
      </div>

      <div className="flex items-center justify-between rounded-2xl bg-primary-soft px-4 py-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Updated total</p>
          <p className="font-display text-2xl font-bold text-primary">
            {formatINR(Number.isFinite(Number(amount)) ? Number(amount) : 0)}
          </p>
        </div>
        <p className="text-right text-xs text-muted-foreground">
          {currentFarmer?.name ?? "Select a farmer"}
          <br />
          {currentMotor?.name ?? "Select a motor"}
        </p>
      </div>

      <Field label="Notes" error={form.formState.errors.remarks?.message}>
        <textarea rows={2} maxLength={300} {...form.register("remarks")} className="form-input" placeholder="Optional" />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full rounded-2xl"
          onClick={() => {
            if (returnTo === "profile") {
              void navigate({ to: "/farmers/$id", params: { id: initial.farmerId } });
            } else {
              void navigate({ to: "/irrigation" });
            }
          }}
        >
          Cancel
        </Button>
        <Button type="submit" size="lg" className="w-full rounded-2xl" disabled={form.formState.isSubmitting || !related}>
          {form.formState.isSubmitting ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

function toLocalDateTimeInputValue(timestamp: number): string {
  const date = new Date(timestamp);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(timestamp - offset).toISOString().slice(0, 16);
}

function fromLocalDateTimeInputValue(value: string): number {
  const [datePart, timePart] = value.split("T");
  const [y, m, d] = (datePart ?? "").split("-").map(Number);
  const [hh, mm] = (timePart ?? "").split(":").map(Number);
  return new Date(y ?? 0, (m ?? 1) - 1, d ?? 1, hh ?? 0, mm ?? 0, 0, 0).getTime();
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-foreground/80">{label}</span>
      {children}
      {error ? <span className="block text-xs text-destructive">{error}</span> : null}
    </label>
  );
}

void startOfLocalDay;