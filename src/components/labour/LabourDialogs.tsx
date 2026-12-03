import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type {
  Attendance,
  Farmer,
  SiteType,
  Village,
  WageType,
  Worker,
  WorkerPayment,
  WorkerPaymentType,
} from "@/lib/db/types";
import { formatINR, fromDateInputValue, toDateInputValue } from "@/lib/format";
import {
  createAttendanceEntry,
  createWorker,
  createWorkerPayment,
  resolveAttendanceFields,
  roundWageAmount,
  SITE_TYPES,
  updateAttendanceEntry,
  updateWorker,
  updateWorkerPayment,
} from "@/lib/services/labour";
import {
  attendanceEntrySchema,
  workerPaymentSchema,
  workerSchema,
  type AttendanceEntryFormValues,
  type WorkerFormValues,
  type WorkerPaymentFormValues,
} from "@/lib/validators";

export function WorkerFormSheet({
  initial,
  villages,
  farmers,
  onClose,
  onSaved,
}: {
  initial?: Worker;
  villages: Village[];
  farmers: Farmer[];
  onClose: () => void;
  onSaved?: (worker: Worker) => void;
}) {
  const form = useForm<WorkerFormValues>({
    resolver: zodResolver(workerSchema),
    defaultValues: {
      name: initial?.name ?? "",
      phone: initial?.phone ?? "",
      villageId: initial?.villageId ?? "",
      skill: initial?.skill ?? "",
      wageType: initial?.wageType ?? "daily",
      defaultWage: initial?.defaultWage ?? (undefined as unknown as number),
      linkedFarmerId: initial?.linkedFarmerId ?? "",
    },
  });

  const wageType = form.watch("wageType");

  async function onSubmit(values: WorkerFormValues) {
    try {
      const payload = {
        name: values.name.trim(),
        phone: values.phone?.trim() || undefined,
        villageId: values.villageId?.trim() || undefined,
        skill: values.skill?.trim() || undefined,
        wageType: values.wageType,
        defaultWage: values.defaultWage,
        linkedFarmerId: values.linkedFarmerId?.trim() || undefined,
      };
      const saved = initial
        ? await updateWorker(initial.id, payload)
        : await createWorker(payload);
      toast.success(
        initial
          ? `Majdoor "${saved.name}" updated`
          : `Majdoor "${saved.name}" added`,
      );
      onSaved?.(saved);
      onClose();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Majdoor save nahi ho saka.",
      );
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
      onClick={onClose}
    >
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[32px] bg-card p-5 shadow-elevated sm:rounded-3xl"
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-muted sm:hidden" />
        <h2 className="font-display text-xl font-extrabold text-ink">
          {initial ? "Majdoor Edit Karein" : "Naya Majdoor Jodein"}
        </h2>
        <p className="mt-0.5 text-xs text-ink-muted">
          Naam, gaon, kaam ki skill aur rozana majdoori set karein.
        </p>

        <div className="mt-4 space-y-3.5">
          <Field
            label="Majdoor ka naam *"
            error={form.formState.errors.name?.message}
          >
            <input
              {...form.register("name")}
              className="form-input"
              placeholder="e.g. Sunil"
              autoComplete="off"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Mobile number"
              error={form.formState.errors.phone?.message}
            >
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                {...form.register("phone")}
                className="form-input"
                placeholder="10-digit mobile"
              />
            </Field>
            <Field
              label="Village (Gaon)"
              error={form.formState.errors.villageId?.message}
            >
              <select {...form.register("villageId")} className="form-input">
                <option value="">Gaon chunein…</option>
                {villages.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field
            label="Kaam / Skill"
            error={form.formState.errors.skill?.message}
          >
            <input
              {...form.register("skill")}
              className="form-input"
              placeholder="e.g. Ganna katai, sinchai, mistri"
            />
          </Field>

          <div className="space-y-1.5">
            <span className="text-xs font-bold text-foreground/80">
              Wage Type *
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(["daily", "hourly", "contract"] as WageType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => form.setValue("wageType", t)}
                  className={
                    "min-h-[44px] rounded-2xl py-2 text-xs font-bold capitalize transition-all " +
                    (wageType === t
                      ? "bg-gradient-ink text-primary-foreground shadow-card"
                      : "bg-surface text-ink ring-1 ring-border")
                  }
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <Field
            label="Default Daily Wage (₹) *"
            error={form.formState.errors.defaultWage?.message}
          >
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              {...form.register("defaultWage")}
              className="form-input"
              placeholder="e.g. 400"
            />
          </Field>

          <Field
            label="Linked Farmer (Optional — agar yeh majdoor kisan bhi hai)"
            error={form.formState.errors.linkedFarmerId?.message}
          >
            <select {...form.register("linkedFarmerId")} className="form-input">
              <option value="">Koi farmer link nahi</option>
              {farmers.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                  {f.phone ? ` (${f.phone})` : ""}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-2xl bg-surface py-3 text-sm font-bold ring-1 ring-border"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={form.formState.isSubmitting}
            className="min-h-[44px] rounded-2xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-60"
          >
            {form.formState.isSubmitting
              ? "Saving…"
              : initial
                ? "Save changes"
                : "Add majdoor"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function AttendanceEntrySheet({
  workers,
  workSuggestions,
  fixedWorkerId,
  defaultDateTs,
  initial,
  defaultSiteType = "khet",
  onClose,
}: {
  workers: Worker[];
  workSuggestions: string[];
  fixedWorkerId?: string;
  defaultDateTs?: number;
  initial?: Attendance;
  defaultSiteType?: SiteType;
  onClose: () => void;
}) {
  const initialWorker =
    workers.find((w) => w.id === (initial?.workerId ?? fixedWorkerId)) ??
    workers[0];
  const resolved = initial
    ? resolveAttendanceFields(initial, initialWorker)
    : null;

  const form = useForm<AttendanceEntryFormValues>({
    resolver: zodResolver(attendanceEntrySchema),
    defaultValues: {
      workerId: initial?.workerId ?? initialWorker?.id ?? "",
      dateStr: toDateInputValue(initial?.date ?? defaultDateTs ?? Date.now()),
      siteType: resolved?.siteType ?? defaultSiteType,
      workType: resolved?.workType ?? "",
      payType: resolved?.payType ?? "daily",
      dayFraction: resolved?.dayFraction ?? 1,
      quantity: resolved?.quantity ?? 1,
      rate: resolved?.rateSnapshot ?? initialWorker?.defaultWage ?? 0,
      wageAmount: resolved?.wageAmount ?? initialWorker?.defaultWage ?? 0,
      paid: initial?.paid ?? false,
      notes: resolved?.notes ?? "",
    },
  });

  const [manualAmount, setManualAmount] = useState(false);

  const workerId = form.watch("workerId");
  const siteType = form.watch("siteType");
  const payType = form.watch("payType");
  const dayFraction = Number(form.watch("dayFraction") ?? 0);
  const quantity = Number(form.watch("quantity") ?? 0);
  const rate = Number(form.watch("rate") ?? 0);
  const paid = form.watch("paid");
  const wageAmount = Number(form.watch("wageAmount") ?? 0);

  const selectedWorker = useMemo(
    () => workers.find((w) => w.id === workerId),
    [workers, workerId],
  );

  // Pre-fill rate from worker when switching worker on a new entry
  useEffect(() => {
    if (initial || !selectedWorker) return;
    if (!form.getFieldState("rate").isDirty) {
      form.setValue("rate", selectedWorker.defaultWage, { shouldDirty: false });
    }
  }, [form, initial, selectedWorker]);

  // Auto-calculate wageAmount from fraction/qty * rate unless user explicitly overrode wageAmount
  useEffect(() => {
    if (manualAmount) return;
    const base =
      payType === "piece"
        ? (Number.isFinite(quantity) ? quantity : 0) *
          (Number.isFinite(rate) ? rate : 0)
        : (Number.isFinite(dayFraction) ? dayFraction : 0) *
          (Number.isFinite(rate) ? rate : 0);
    form.setValue("wageAmount", roundWageAmount(Math.max(0, base)), {
      shouldDirty: false,
    });
  }, [dayFraction, form, manualAmount, payType, quantity, rate]);

  async function onSubmit(values: AttendanceEntryFormValues) {
    try {
      const payload = {
        workerId: values.workerId,
        date: fromDateInputValue(values.dateStr),
        siteType: values.siteType,
        workType: values.workType?.trim() || undefined,
        payType: values.payType,
        dayFraction: values.dayFraction,
        quantity: values.payType === "piece" ? values.quantity : undefined,
        rate: values.rate,
        wageAmount: values.wageAmount,
        paid: values.paid,
        notes: values.notes?.trim() || undefined,
      };
      const saved = initial
        ? await updateAttendanceEntry(initial.id, payload)
        : await createAttendanceEntry(payload);
      toast.success(
        initial
          ? `Hazri updated · ${formatINR(saved.amount)}`
          : `Hazri saved · ${formatINR(saved.amount)}`,
      );
      onClose();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Hazri save nahi ho saki.",
      );
    }
  }

  const datalistId = "labour-work-suggestions";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
      onClick={onClose}
    >
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[32px] bg-card p-5 shadow-elevated sm:rounded-3xl"
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-muted sm:hidden" />
        <h2 className="font-display text-xl font-extrabold text-ink">
          {initial ? "Hazri Edit Karein" : "Nayi Hazri Entry"}
        </h2>

        <div className="mt-4 space-y-3.5">
          {!fixedWorkerId || initial ? (
            <Field
              label="Majdoor *"
              error={form.formState.errors.workerId?.message}
            >
              <select
                {...form.register("workerId")}
                disabled={!!fixedWorkerId}
                className="form-input"
              >
                <option value="">Majdoor chunein…</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({formatINR(w.defaultWage)})
                  </option>
                ))}
              </select>
            </Field>
          ) : null}

          <Field
            label="Tarikh (Date) *"
            error={form.formState.errors.dateStr?.message}
          >
            <input
              type="date"
              {...form.register("dateStr")}
              className="form-input"
            />
          </Field>

          <div className="space-y-1.5">
            <span className="text-xs font-bold text-foreground/80">
              Kaam ki jagah (Site) *
            </span>
            <div className="grid grid-cols-4 gap-2">
              {SITE_TYPES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => form.setValue("siteType", s.value)}
                  className={
                    "min-h-[44px] rounded-2xl py-2 text-xs font-bold transition-all " +
                    (siteType === s.value
                      ? "bg-primary text-primary-foreground shadow-card"
                      : "bg-surface text-ink ring-1 ring-border")
                  }
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Field
              label="Kaam (Work type)"
              error={form.formState.errors.workType?.message}
            >
              <input
                list={datalistId}
                {...form.register("workType")}
                className="form-input"
                placeholder="e.g. ganna katai, ganna bandhai"
              />
              <datalist id={datalistId}>
                {workSuggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </Field>
            {workSuggestions.length > 0 ? (
              <div className="scrollbar-hide flex gap-1.5 overflow-x-auto pb-1">
                {workSuggestions.slice(0, 6).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() =>
                      form.setValue("workType", s, { shouldDirty: true })
                    }
                    className="shrink-0 rounded-full bg-surface px-3 py-1.5 text-xs font-semibold text-ink-muted ring-1 ring-border active:scale-95"
                  >
                    {s}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-bold text-foreground/80">
              Hisaab ka tarika (Pay type)
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setManualAmount(false);
                  form.setValue("payType", "daily");
                }}
                className={
                  "min-h-[44px] rounded-2xl py-2 text-xs font-bold transition-all " +
                  (payType === "daily"
                    ? "bg-gradient-ink text-primary-foreground shadow-card"
                    : "bg-surface text-ink ring-1 ring-border")
                }
              >
                Daily (Din ke hisab)
              </button>
              <button
                type="button"
                onClick={() => {
                  setManualAmount(false);
                  form.setValue("payType", "piece");
                }}
                className={
                  "min-h-[44px] rounded-2xl py-2 text-xs font-bold transition-all " +
                  (payType === "piece"
                    ? "bg-gradient-ink text-primary-foreground shadow-card"
                    : "bg-surface text-ink ring-1 ring-border")
                }
              >
                Piece / Theka
              </button>
            </div>
          </div>

          {payType === "daily" ? (
            <div className="space-y-2">
              <span className="text-xs font-bold text-foreground/80">
                Hazri Fraction (Din) *
              </span>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { label: "Aadha (0.5)", val: 0.5 },
                  { label: "Poora (1)", val: 1 },
                  { label: "Dedh (1.5)", val: 1.5 },
                  { label: "Absent (0)", val: 0 },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => {
                      setManualAmount(false);
                      form.setValue("dayFraction", opt.val, {
                        shouldDirty: true,
                      });
                    }}
                    className={
                      "min-h-[44px] rounded-2xl px-1 py-2 text-[11px] font-bold transition-all " +
                      (dayFraction === opt.val
                        ? "bg-olive text-primary-foreground shadow-card"
                        : "bg-surface text-ink ring-1 ring-border")
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            {payType === "daily" ? (
              <Field
                label="Custom Din / Fraction"
                error={form.formState.errors.dayFraction?.message}
              >
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  {...form.register("dayFraction", {
                    onChange: () => setManualAmount(false),
                  })}
                  className="form-input"
                />
              </Field>
            ) : (
              <Field
                label="Quantity (Bigha / Unit)"
                error={form.formState.errors.quantity?.message}
              >
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  {...form.register("quantity", {
                    onChange: () => setManualAmount(false),
                  })}
                  className="form-input"
                />
              </Field>
            )}

            <Field
              label="Rate Snapshot (₹) *"
              error={form.formState.errors.rate?.message}
            >
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                {...form.register("rate", {
                  onChange: () => setManualAmount(false),
                })}
                className="form-input"
              />
            </Field>
          </div>

          <Field
            label="Kul Majdoori (Wage Amount ₹) *"
            error={form.formState.errors.wageAmount?.message}
          >
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              {...form.register("wageAmount", {
                onChange: () => setManualAmount(true),
              })}
              className="form-input font-display text-lg font-extrabold text-primary"
            />
          </Field>

          <div className="flex items-center justify-between rounded-2xl bg-surface px-4 py-3 ring-1 ring-border">
            <div>
              <p className="text-sm font-bold text-ink">
                Paisaa diya gaya? (Paid)
              </p>
              <p className="text-xs text-ink-muted">
                {paid
                  ? `Paid (${formatINR(wageAmount)})`
                  : `Pending (${formatINR(wageAmount)})`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => form.setValue("paid", !paid)}
              className={
                "min-h-[40px] rounded-full px-4 py-1.5 text-xs font-bold transition-all " +
                (paid
                  ? "bg-olive text-primary-foreground"
                  : "bg-gold-soft text-gold")
              }
            >
              {paid ? "Paid" : "Baaki"}
            </button>
          </div>

          <Field label="Notes" error={form.formState.errors.notes?.message}>
            <textarea
              rows={2}
              {...form.register("notes")}
              className="form-input"
              placeholder="Optional note (subah / shaam / extra)"
            />
          </Field>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-2xl bg-surface py-3 text-sm font-bold ring-1 ring-border"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={form.formState.isSubmitting}
            className="min-h-[44px] rounded-2xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-60"
          >
            {form.formState.isSubmitting
              ? "Saving…"
              : initial
                ? "Save changes"
                : "Save hazri"}
          </button>
        </div>
      </form>
    </div>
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
    <label className="block space-y-1">
      <span className="text-xs font-bold text-foreground/80">{label}</span>
      {children}
      {error ? (
        <span className="block text-xs text-destructive">{error}</span>
      ) : null}
    </label>
  );
}

export function WorkerPaymentSheet({
  worker,
  initial,
  defaultType = "advance",
  onClose,
}: {
  worker: Worker;
  initial?: WorkerPayment;
  defaultType?: WorkerPaymentType;
  onClose: () => void;
}) {
  const form = useForm<WorkerPaymentFormValues>({
    resolver: zodResolver(workerPaymentSchema),
    defaultValues: {
      workerId: initial?.workerId ?? worker.id,
      type: initial?.type ?? defaultType,
      amount: initial?.amount ?? (undefined as unknown as number),
      dateStr: toDateInputValue(initial?.date ?? Date.now()),
      note: initial?.note ?? "",
    },
  });

  const paymentType = form.watch("type");

  async function onSubmit(values: WorkerPaymentFormValues) {
    try {
      const payload = {
        workerId: worker.id,
        date: fromDateInputValue(values.dateStr),
        type: values.type,
        amount: values.amount,
        note: values.note?.trim() || undefined,
      };
      const saved = initial
        ? await updateWorkerPayment(initial.id, payload)
        : await createWorkerPayment(payload);
      const label = saved.type === "advance" ? "Peshgi (Advance)" : "Payment";
      toast.success(
        initial
          ? `${label} updated · ${formatINR(saved.amount)}`
          : `${label} saved · ${formatINR(saved.amount)}`,
      );
      onClose();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Payment save nahi ho saka.",
      );
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
      onClick={onClose}
    >
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[32px] bg-card p-5 shadow-elevated sm:rounded-3xl"
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-muted sm:hidden" />
        <h2 className="font-display text-xl font-extrabold text-ink">
          {initial ? "Peshgi / Payment Edit Karein" : "Peshgi / Payment Darj Karein"}
        </h2>
        <p className="mt-0.5 text-xs text-ink-muted">
          Majdoor: <span className="font-bold text-ink">{worker.name}</span>
        </p>

        <div className="mt-4 space-y-3.5">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-foreground/80">
              Entry Type *
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => form.setValue("type", "advance")}
                className={
                  "min-h-[46px] rounded-2xl py-2 text-xs font-bold transition-all " +
                  (paymentType === "advance"
                    ? "bg-gold text-primary-foreground shadow-card"
                    : "bg-surface text-ink ring-1 ring-border")
                }
              >
                Peshgi (Advance)
              </button>
              <button
                type="button"
                onClick={() => form.setValue("type", "payment")}
                className={
                  "min-h-[46px] rounded-2xl py-2 text-xs font-bold transition-all " +
                  (paymentType === "payment"
                    ? "bg-olive text-primary-foreground shadow-card"
                    : "bg-surface text-ink ring-1 ring-border")
                }
              >
                Payment (Majdoori)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Tarikh (Date) *"
              error={form.formState.errors.dateStr?.message}
            >
              <input
                type="date"
                {...form.register("dateStr")}
                className="form-input"
              />
            </Field>
            <Field
              label="Amount (₹) *"
              error={form.formState.errors.amount?.message}
            >
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="1"
                {...form.register("amount")}
                className="form-input font-display text-base font-extrabold text-primary"
                placeholder="e.g. 500"
              />
            </Field>
          </div>

          <Field label="Note" error={form.formState.errors.note?.message}>
            <textarea
              rows={2}
              {...form.register("note")}
              className="form-input"
              placeholder="Optional note (e.g. cash peshgi, haftawari hisab)"
            />
          </Field>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-2xl bg-surface py-3 text-sm font-bold ring-1 ring-border"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={form.formState.isSubmitting}
            className="min-h-[44px] rounded-2xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-60"
          >
            {form.formState.isSubmitting
              ? "Saving…"
              : initial
                ? "Save changes"
                : paymentType === "advance"
                  ? "Save Peshgi"
                  : "Save Payment"}
          </button>
        </div>
      </form>
    </div>
  );
}
