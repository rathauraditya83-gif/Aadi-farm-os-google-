import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type {
  MilkDirection,
  MilkEntry,
  MilkParty,
  MilkPayment,
} from "@/lib/db/types";
import {
  formatDate,
  formatINR,
  fromDateInputValue,
  toDateInputValue,
} from "@/lib/format";
import {
  createMilkEntry,
  createMilkParty,
  createMilkPayment,
  findDuplicateMilkEntry,
  roundMilkAmount,
  updateMilkEntry,
  updateMilkParty,
  updateMilkPayment,
} from "@/lib/services/milk";
import {
  milkEntrySchema,
  milkPartySchema,
  milkPaymentSchema,
  type MilkEntryFormValues,
  type MilkPartyFormValues,
  type MilkPaymentFormValues,
} from "@/lib/validators";

export function MilkPartySheet({
  initial,
  onClose,
  onSaved,
}: {
  initial?: MilkParty;
  onClose: () => void;
  onSaved?: (party: MilkParty) => void;
}) {
  const form = useForm<MilkPartyFormValues>({
    resolver: zodResolver(milkPartySchema),
    defaultValues: {
      name: initial?.name ?? "",
      phone: initial?.phone ?? "",
      defaultRatePerLitre: initial?.defaultRatePerLitre ?? 60,
      defaultDailyLitres: initial?.defaultDailyLitres ?? 0.25,
      defaultDirection: initial?.defaultDirection ?? "IN",
      notes: initial?.notes ?? "",
    },
  });

  const dir = form.watch("defaultDirection");

  async function onSubmit(values: MilkPartyFormValues) {
    try {
      const payload = {
        name: values.name.trim(),
        phone: values.phone?.trim() || undefined,
        defaultRatePerLitre: values.defaultRatePerLitre,
        defaultDailyLitres: values.defaultDailyLitres,
        defaultDirection: values.defaultDirection,
        notes: values.notes?.trim() || undefined,
      };
      const saved = initial
        ? await updateMilkParty(initial.id, payload)
        : await createMilkParty(payload);
      toast.success(
        initial ? `Party "${saved.name}" updated` : `Party "${saved.name}" added`,
      );
      onSaved?.(saved);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Party save nahi ho saki.");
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
          {initial ? "Party Edit Karein" : "Nayi Milk Party"}
        </h2>
        <p className="mt-0.5 text-xs text-ink-muted">
          Dairy ya grahak ka naam, rate aur roz ki default quantity set karein.
        </p>

        <div className="mt-4 space-y-3.5">
          <Field label="Party ka naam *" error={form.formState.errors.name?.message}>
            <input
              {...form.register("name")}
              className="form-input"
              placeholder="e.g. Hakim Dairy"
              autoComplete="off"
            />
          </Field>

          <Field label="Mobile number" error={form.formState.errors.phone?.message}>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              {...form.register("phone")}
              className="form-input"
              placeholder="10-digit mobile (optional)"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Default Litres / day *"
              error={form.formState.errors.defaultDailyLitres?.message}
            >
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                {...form.register("defaultDailyLitres")}
                className="form-input"
                placeholder="e.g. 0.25"
              />
            </Field>
            <Field
              label="Default Rate / Litre (₹) *"
              error={form.formState.errors.defaultRatePerLitre?.message}
            >
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                {...form.register("defaultRatePerLitre")}
                className="form-input"
                placeholder="e.g. 60"
              />
            </Field>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-bold text-foreground/80">
              Default Hisab Direction
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => form.setValue("defaultDirection", "IN")}
                className={
                  "rounded-2xl py-2.5 text-xs font-bold transition-all " +
                  (dir === "IN"
                    ? "bg-primary text-primary-foreground shadow-card"
                    : "bg-surface text-ink ring-1 ring-border")
                }
              >
                IN · Doodh Liya
              </button>
              <button
                type="button"
                onClick={() => form.setValue("defaultDirection", "OUT")}
                className={
                  "rounded-2xl py-2.5 text-xs font-bold transition-all " +
                  (dir === "OUT"
                    ? "bg-olive text-primary-foreground shadow-card"
                    : "bg-surface text-ink ring-1 ring-border")
                }
              >
                OUT · Doodh Diya
              </button>
            </div>
          </div>

          <Field label="Notes" error={form.formState.errors.notes?.message}>
            <textarea
              rows={2}
              {...form.register("notes")}
              className="form-input"
              placeholder="Optional note"
            />
          </Field>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl bg-surface py-3 text-sm font-bold ring-1 ring-border"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={form.formState.isSubmitting}
            className="rounded-2xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-60"
          >
            {form.formState.isSubmitting
              ? "Saving…"
              : initial
                ? "Save changes"
                : "Add party"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function MilkEntrySheet({
  parties,
  fixedPartyId,
  initial,
  onClose,
}: {
  parties: MilkParty[];
  fixedPartyId?: string;
  initial?: MilkEntry;
  onClose: () => void;
}) {
  const defaultParty =
    parties.find((p) => p.id === (initial?.partyId ?? fixedPartyId)) ?? parties[0];

  const form = useForm<MilkEntryFormValues>({
    resolver: zodResolver(milkEntrySchema),
    defaultValues: {
      partyId: initial?.partyId ?? defaultParty?.id ?? "",
      dateStr: toDateInputValue(initial?.entryDate ?? Date.now()),
      direction: initial?.direction ?? defaultParty?.defaultDirection ?? "IN",
      quantityLitres:
        initial?.quantityLitres ??
        (defaultParty && defaultParty.defaultDailyLitres > 0
          ? defaultParty.defaultDailyLitres
          : 0.25),
      ratePerLitre: initial?.ratePerLitre ?? defaultParty?.defaultRatePerLitre ?? 60,
      notes: initial?.notes ?? "",
    },
  });

  const [dupWarning, setDupWarning] = useState<{
    existing: MilkEntry;
    values: MilkEntryFormValues;
  } | null>(null);

  const partyId = form.watch("partyId");
  const direction = form.watch("direction");
  const qty = Number(form.watch("quantityLitres") || 0);
  const rate = Number(form.watch("ratePerLitre") || 0);
  const amount =
    Number.isFinite(qty) && Number.isFinite(rate) ? roundMilkAmount(qty * rate) : 0;

  useEffect(() => {
    if (initial) return;
    const picked = parties.find((p) => p.id === partyId);
    if (!picked) return;
    if (!form.getFieldState("ratePerLitre").isDirty) {
      form.setValue("ratePerLitre", picked.defaultRatePerLitre, {
        shouldDirty: false,
      });
    }
    if (!form.getFieldState("quantityLitres").isDirty && picked.defaultDailyLitres > 0) {
      form.setValue("quantityLitres", picked.defaultDailyLitres, {
        shouldDirty: false,
      });
    }
    if (!form.getFieldState("direction").isDirty) {
      form.setValue("direction", picked.defaultDirection ?? "IN", {
        shouldDirty: false,
      });
    }
  }, [form, initial, parties, partyId]);

  async function persistEntry(values: MilkEntryFormValues) {
    const entryDate = fromDateInputValue(values.dateStr);
    const payload = {
      partyId: values.partyId,
      entryDate,
      direction: values.direction,
      quantityLitres: values.quantityLitres,
      ratePerLitre: values.ratePerLitre,
      notes: values.notes?.trim() || undefined,
    };
    const saved = initial
      ? await updateMilkEntry(initial.id, payload)
      : await createMilkEntry(payload);
    toast.success(
      initial
        ? `Entry updated · ${formatINR(saved.amount)}`
        : `${saved.direction} ${saved.quantityLitres} L saved · ${formatINR(saved.amount)}`,
    );
    onClose();
  }

  async function onSubmit(values: MilkEntryFormValues) {
    try {
      const entryDate = fromDateInputValue(values.dateStr);
      const duplicate = await findDuplicateMilkEntry(
        values.partyId,
        entryDate,
        values.direction,
        initial?.id,
      );
      if (duplicate) {
        setDupWarning({ existing: duplicate, values });
        return;
      }
      await persistEntry(values);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Entry save nahi ho saki.");
    }
  }

  return (
    <>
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
            {initial ? "Doodh Entry Edit Karein" : "Nayi Doodh Entry"}
          </h2>

          <div className="mt-4 space-y-3.5">
            {!fixedPartyId || initial ? (
              <Field label="Party *" error={form.formState.errors.partyId?.message}>
                <select
                  {...form.register("partyId")}
                  disabled={!!fixedPartyId}
                  className="form-input"
                >
                  <option value="">Party chunein…</option>
                  {parties
                    .filter((p) => !p.archived || p.id === partyId)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </Field>
            ) : null}

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-foreground/80">Direction *</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    form.setValue("direction", "IN", { shouldDirty: true })
                  }
                  className={
                    "rounded-2xl py-2.5 text-xs font-bold transition-all " +
                    (direction === "IN"
                      ? "bg-primary text-primary-foreground shadow-card"
                      : "bg-surface text-ink ring-1 ring-border")
                  }
                >
                  IN · Doodh Liya
                </button>
                <button
                  type="button"
                  onClick={() =>
                    form.setValue("direction", "OUT", { shouldDirty: true })
                  }
                  className={
                    "rounded-2xl py-2.5 text-xs font-bold transition-all " +
                    (direction === "OUT"
                      ? "bg-olive text-primary-foreground shadow-card"
                      : "bg-surface text-ink ring-1 ring-border")
                  }
                >
                  OUT · Doodh Diya
                </button>
              </div>
            </div>

            <Field label="Date *" error={form.formState.errors.dateStr?.message}>
              <input type="date" {...form.register("dateStr")} className="form-input" />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Quantity (Litres) *"
                error={form.formState.errors.quantityLitres?.message}
              >
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  {...form.register("quantityLitres")}
                  className="form-input"
                  placeholder="e.g. 0.25"
                />
              </Field>
              <Field
                label="Rate / Litre (₹) *"
                error={form.formState.errors.ratePerLitre?.message}
              >
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  {...form.register("ratePerLitre")}
                  className="form-input"
                  placeholder="e.g. 60"
                />
              </Field>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-primary-soft px-4 py-3">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Total Amount
              </span>
              <span className="font-display text-2xl font-extrabold text-primary">
                {formatINR(amount)}
              </span>
            </div>

            <Field label="Notes" error={form.formState.errors.notes?.message}>
              <textarea
                rows={2}
                {...form.register("notes")}
                className="form-input"
                placeholder="Optional note (e.g. subah / shaam)"
              />
            </Field>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-2xl bg-surface py-3 text-sm font-bold ring-1 ring-border"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={form.formState.isSubmitting}
              className="rounded-2xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-60"
            >
              {form.formState.isSubmitting
                ? "Saving…"
                : initial
                  ? "Save changes"
                  : "Save entry"}
            </button>
          </div>
        </form>
      </div>

      <AlertDialog
        open={!!dupWarning}
        onOpenChange={(open) => {
          if (!open) setDupWarning(null);
        }}
      >
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Duplicate entry warning</AlertDialogTitle>
            <AlertDialogDescription>
              {dupWarning
                ? `${formatDate(dupWarning.existing.entryDate)} ko ${dupWarning.existing.direction} ki entry (${dupWarning.existing.quantityLitres} L · ${formatINR(dupWarning.existing.amount)}) pehle se maujood hai. Kya aap ek aur entry add karna chahte hain?`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              type="button"
              onClick={async () => {
                if (!dupWarning) return;
                const vals = dupWarning.values;
                setDupWarning(null);
                await persistEntry(vals);
              }}
            >
              Haan, add karein
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function MilkPaymentSheet({
  parties,
  fixedPartyId,
  initial,
  onClose,
}: {
  parties: MilkParty[];
  fixedPartyId?: string;
  initial?: MilkPayment;
  onClose: () => void;
}) {
  const defaultParty =
    parties.find((p) => p.id === (initial?.partyId ?? fixedPartyId)) ?? parties[0];

  const form = useForm<MilkPaymentFormValues>({
    resolver: zodResolver(milkPaymentSchema),
    defaultValues: {
      partyId: initial?.partyId ?? defaultParty?.id ?? "",
      direction:
        initial?.direction ??
        (defaultParty?.defaultDirection === "OUT" ? "received" : "paid"),
      amount: initial?.amount ?? (undefined as unknown as number),
      dateStr: toDateInputValue(initial?.occurredAt ?? Date.now()),
      notes: initial?.notes ?? "",
    },
  });

  const dir = form.watch("direction");

  async function onSubmit(values: MilkPaymentFormValues) {
    try {
      const occurredAt = fromDateInputValue(values.dateStr);
      const payload = {
        partyId: values.partyId,
        direction: values.direction,
        amount: values.amount,
        occurredAt,
        notes: values.notes?.trim() || undefined,
      };
      const saved = initial
        ? await updateMilkPayment(initial.id, payload)
        : await createMilkPayment(payload);
      toast.success(
        initial
          ? `Payment updated · ${formatINR(saved.amount)}`
          : saved.direction === "paid"
            ? `Party ko ${formatINR(saved.amount)} paid`
            : `Party se ${formatINR(saved.amount)} received`,
      );
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Payment save nahi ho saka.");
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
          {initial ? "Milk Payment Edit Karein" : "Milk Payment Record Karein"}
        </h2>

        <div className="mt-4 space-y-3.5">
          {!fixedPartyId || initial ? (
            <Field label="Party *" error={form.formState.errors.partyId?.message}>
              <select
                {...form.register("partyId")}
                disabled={!!fixedPartyId}
                className="form-input"
              >
                <option value="">Party chunein…</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}

          <div className="space-y-1.5">
            <span className="text-xs font-bold text-foreground/80">
              Payment Direction *
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => form.setValue("direction", "paid")}
                className={
                  "rounded-2xl py-2.5 text-xs font-bold transition-all " +
                  (dir === "paid"
                    ? "bg-primary text-primary-foreground shadow-card"
                    : "bg-surface text-ink ring-1 ring-border")
                }
              >
                Paid · Party ko diya
              </button>
              <button
                type="button"
                onClick={() => form.setValue("direction", "received")}
                className={
                  "rounded-2xl py-2.5 text-xs font-bold transition-all " +
                  (dir === "received"
                    ? "bg-olive text-primary-foreground shadow-card"
                    : "bg-surface text-ink ring-1 ring-border")
                }
              >
                Received · Party se mila
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount (₹) *" error={form.formState.errors.amount?.message}>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                {...form.register("amount")}
                className="form-input"
                placeholder="e.g. 500"
              />
            </Field>
            <Field label="Date *" error={form.formState.errors.dateStr?.message}>
              <input type="date" {...form.register("dateStr")} className="form-input" />
            </Field>
          </div>

          <Field label="Notes" error={form.formState.errors.notes?.message}>
            <textarea
              rows={2}
              {...form.register("notes")}
              className="form-input"
              placeholder="Optional (e.g. Cash / UPI)"
            />
          </Field>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl bg-surface py-3 text-sm font-bold ring-1 ring-border"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={form.formState.isSubmitting}
            className="rounded-2xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-60"
          >
            {form.formState.isSubmitting
              ? "Saving…"
              : initial
                ? "Save changes"
                : "Save payment"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function DuplicateQuickAddDialog({
  party,
  existing,
  direction,
  onCancel,
  onConfirm,
}: {
  party: MilkParty | null;
  existing: MilkEntry | null;
  direction: MilkDirection;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog
      open={!!party && !!existing}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <AlertDialogContent className="rounded-3xl">
        <AlertDialogHeader>
          <AlertDialogTitle>Aaj ki entry pehle se hai</AlertDialogTitle>
          <AlertDialogDescription>
            {party && existing
              ? `${party.name} ke liye aaj (${formatDate(existing.entryDate)}) ${direction} ki entry (${existing.quantityLitres} L · ${formatINR(existing.amount)}) pehle se darj hai. Kya aap dubara default entry add karna chahte hain?`
              : ""}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>Cancel</AlertDialogCancel>
          <Button type="button" onClick={onConfirm}>
            Haan, add karein
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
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
      {error ? <span className="block text-xs text-destructive">{error}</span> : null}
    </label>
  );
}
