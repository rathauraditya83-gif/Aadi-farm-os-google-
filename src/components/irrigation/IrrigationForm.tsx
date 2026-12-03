import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { irrigationSchema, type IrrigationFormValues } from "@/lib/validators";
import { getDb } from "@/lib/db/client";
import { createIrrigation } from "@/lib/services/irrigations";
import { ensureDefaultMotor, createMotor } from "@/lib/services/motors";
import { useFarmer, useFarmers } from "@/hooks/use-farmer-data";
import { Combobox, type ComboboxItem } from "@/components/forms/Combobox";
import {
  combineDateAndTime,
  formatINR,
  fromDateInputValue,
  startOfLocalDay,
  toDateInputValue,
  toTimeInputValue,
} from "@/lib/format";
import { formatDate } from "@/lib/format";

interface Props {
  /** Pre-fill the farmer when launched from a farmer profile. */
  preselectFarmerId?: string;
  /** Remember the last farmer selected across irrigation entries. */
  rememberKey?: string;
}

const REMEMBER_FARMER = "aadi.lastFarmerId";
const REMEMBER_MOTOR = "aadi.lastMotorId";

export function IrrigationForm({ preselectFarmerId, rememberKey = REMEMBER_FARMER }: Props) {
  const navigate = useNavigate();
  const farmers = useFarmers() ?? [];
  const motors = useLiveQuery(
    () => getDb().motors.filter((m) => m.deletedAt === null).toArray(),
    [],
  );

  const form = useForm<IrrigationFormValues>({
    resolver: zodResolver(irrigationSchema),
    defaultValues: {
      farmerId:
        preselectFarmerId ??
        (typeof window !== "undefined" ? localStorage.getItem(rememberKey) ?? "" : ""),
      motorId:
        typeof window !== "undefined" ? localStorage.getItem(REMEMBER_MOTOR) ?? "" : "",
      dateStr: toDateInputValue(Date.now()),
      startTimeStr: toTimeInputValue(Date.now()),
      endTimeStr: "",
      bigha: undefined as unknown as number,
      ratePerBigha: 0,
      remarks: "",
    },
  });

  const farmerId = form.watch("farmerId");
  const bigha = form.watch("bigha");
  const rate = form.watch("ratePerBigha");
  const selectedFarmer = useFarmer(farmerId || undefined);

  // When a farmer is picked, seed the rate from their profile (if blank).
  useEffect(() => {
    if (selectedFarmer && (!form.getValues("ratePerBigha") || form.getValues("ratePerBigha") === 0)) {
      form.setValue("ratePerBigha", selectedFarmer.ratePerBigha ?? 0, {
        shouldValidate: false,
      });
    }
  }, [selectedFarmer, form]);

  // Auto-pick a default motor when motors load.
  useEffect(() => {
    const current = form.getValues("motorId");
    if (!current && motors && motors.length > 0) {
      form.setValue("motorId", motors[0].id);
    }
  }, [motors, form]);

  const farmerItems: ComboboxItem[] = useMemo(
    () =>
      farmers
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((f) => ({
          value: f.id,
          label: f.name,
          sub: f.phone ?? "",
        })),
    [farmers],
  );

  const motorItems: ComboboxItem[] = useMemo(
    () =>
      (motors ?? []).map((m) => ({
        value: m.id,
        label: m.name,
      })),
    [motors],
  );

  const amount = Number(bigha || 0) * Number(rate || 0);

  async function onSubmit(values: IrrigationFormValues) {
    try {
      const startedAt = combineDateAndTime(values.dateStr, values.startTimeStr);
      const endedAt = values.endTimeStr
        ? combineDateAndTime(values.dateStr, values.endTimeStr)
        : null;
      const durationMinutes = endedAt ? Math.round((endedAt - startedAt) / 60000) : 0;
      const created = await createIrrigation({
        farmerId: values.farmerId,
        motorId: values.motorId,
        entryDate: fromDateInputValue(values.dateStr),
        startedAt,
        endedAt,
        durationMinutes,
        bigha: values.bigha,
        rateSnapshot: values.ratePerBigha,
        amount: values.bigha * values.ratePerBigha,
        remarks: values.remarks?.trim() || undefined,
      });
      localStorage.setItem(rememberKey, values.farmerId);
      localStorage.setItem(REMEMBER_MOTOR, values.motorId);
      toast.success(`Irrigation saved · ${formatINR(created.amount)}`);
      navigate({ to: "/farmers/$id", params: { id: values.farmerId } });
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Could not save irrigation");
    }
  }

  async function handleCreateMotor(name: string) {
    const m = await createMotor(name);
    form.setValue("motorId", m.id, { shouldValidate: true });
    toast.success(`Motor "${m.name}" added`);
  }

  async function ensureMotor() {
    const m = await ensureDefaultMotor();
    form.setValue("motorId", m.id, { shouldValidate: true });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 px-4 py-5">
      <Field label="Farmer *" error={form.formState.errors.farmerId?.message}>
        <Combobox
          items={farmerItems}
          value={farmerId}
          onChange={(v) => form.setValue("farmerId", v ?? "", { shouldValidate: true })}
          placeholder="Search farmer by name or phone"
          invalid={!!form.formState.errors.farmerId}
        />
      </Field>

      <Field label="Motor *" error={form.formState.errors.motorId?.message}>
        {motors && motors.length === 0 ? (
          <button
            type="button"
            onClick={ensureMotor}
            className="w-full rounded-xl border border-dashed border-input bg-surface px-4 py-3 text-left text-base text-muted-foreground hover:bg-muted"
          >
            + Add a motor to continue
          </button>
        ) : (
          <Combobox
            items={motorItems}
            value={form.watch("motorId")}
            onChange={(v) => form.setValue("motorId", v ?? "", { shouldValidate: true })}
            placeholder="Select motor"
            onCreateNew={handleCreateMotor}
            createLabel={(q) => `+ Add motor "${q}"`}
            invalid={!!form.formState.errors.motorId}
          />
        )}
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Date *" error={form.formState.errors.dateStr?.message}>
          <input type="date" {...form.register("dateStr")} className="form-input" />
        </Field>
        <Field label="Start time *" error={form.formState.errors.startTimeStr?.message}>
          <input type="time" {...form.register("startTimeStr")} className="form-input" />
        </Field>
      </div>

      <Field label="End time (optional)" error={form.formState.errors.endTimeStr?.message}>
        <input type="time" {...form.register("endTimeStr")} className="form-input" />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Bigha *" error={form.formState.errors.bigha?.message}>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            {...form.register("bigha")}
            className="form-input"
            placeholder="0"
          />
        </Field>
        <Field label="Rate / bigha *" error={form.formState.errors.ratePerBigha?.message}>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            {...form.register("ratePerBigha")}
            className="form-input"
            placeholder="₹"
          />
        </Field>
      </div>

      <div className="flex items-center justify-between rounded-2xl bg-primary-soft px-4 py-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Total amount
          </p>
          <p className="font-display text-2xl font-bold text-primary">
            {formatINR(Number.isFinite(amount) ? amount : 0)}
          </p>
        </div>
        <p className="text-right text-xs text-muted-foreground">
          {formatDate(fromDateInputValue(form.watch("dateStr") || toDateInputValue(Date.now())))}
        </p>
      </div>

      <Field label="Notes" error={form.formState.errors.remarks?.message}>
        <textarea rows={2} {...form.register("remarks")} className="form-input" placeholder="Optional" />
      </Field>

      <button
        type="submit"
        disabled={form.formState.isSubmitting}
        className="w-full rounded-2xl bg-primary py-4 text-base font-semibold text-primary-foreground shadow-[var(--shadow-card)] transition-colors hover:bg-primary/90 disabled:opacity-60"
      >
        Save irrigation
      </button>

      {selectedFarmer && (
        <p className="text-center text-xs text-muted-foreground">
          Saved bills add to {selectedFarmer.name}'s ledger immediately.
        </p>
      )}
    </form>
  );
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

// Suppress unused-import warning in some toolchains:
void startOfLocalDay;
