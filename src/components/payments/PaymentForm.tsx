import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { toast } from "sonner";
import { paymentSchema, type PaymentFormValues } from "@/lib/validators";
import { getRepositories } from "@/lib/db/repositories";
import { useFarmers } from "@/hooks/use-farmer-data";
import { Combobox, type ComboboxItem } from "@/components/forms/Combobox";
import {
  formatINR,
  fromDateInputValue,
  toDateInputValue,
} from "@/lib/format";

interface Props {
  preselectFarmerId?: string;
  defaultDirection?: "received" | "paid";
}

export function PaymentForm({ preselectFarmerId, defaultDirection = "received" }: Props) {
  const navigate = useNavigate();
  const farmers = useFarmers() ?? [];

  const form = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      farmerId: preselectFarmerId ?? "",
      direction: defaultDirection,
      amount: undefined as unknown as number,
      method: "cash",
      dateStr: toDateInputValue(Date.now()),
      reference: "",
      notes: "",
    },
  });

  const farmerItems: ComboboxItem[] = useMemo(
    () =>
      farmers
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((f) => ({ value: f.id, label: f.name, sub: f.phone ?? "" })),
    [farmers],
  );

  const direction = form.watch("direction");
  const amount = form.watch("amount");

  async function onSubmit(values: PaymentFormValues) {
    try {
      await getRepositories().payments.create({
        farmerId: values.farmerId,
        direction: values.direction,
        amount: values.amount,
        method: values.method,
        occurredAt: fromDateInputValue(values.dateStr),
        reference: values.reference?.trim() || undefined,
        notes: values.notes?.trim() || undefined,
      });
      toast.success(
        values.direction === "received"
          ? `Received ${formatINR(values.amount)}`
          : `Paid ${formatINR(values.amount)}`,
      );
      navigate({ to: "/farmers/$id", params: { id: values.farmerId } });
    } catch (err) {
      console.error(err);
      toast.error("Could not save payment");
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 px-4 py-5">
      <div className="grid grid-cols-2 gap-2">
        <DirectionToggle
          active={direction === "received"}
          tone="success"
          label="Received"
          onClick={() => form.setValue("direction", "received")}
        />
        <DirectionToggle
          active={direction === "paid"}
          tone="destructive"
          label="Paid"
          onClick={() => form.setValue("direction", "paid")}
        />
      </div>

      <Field label="Farmer *" error={form.formState.errors.farmerId?.message}>
        <Combobox
          items={farmerItems}
          value={form.watch("farmerId")}
          onChange={(v) => form.setValue("farmerId", v ?? "", { shouldValidate: true })}
          placeholder="Search farmer"
          invalid={!!form.formState.errors.farmerId}
        />
      </Field>

      <Field label="Amount (₹) *" error={form.formState.errors.amount?.message}>
        <input
          type="number"
          inputMode="decimal"
          step="any"
          {...form.register("amount")}
          className="form-input text-xl font-semibold"
          placeholder="0"
        />
      </Field>

      <Field label="Method *" error={form.formState.errors.method?.message}>
        <div className="grid grid-cols-5 gap-2">
          {(["cash", "upi", "bank", "cheque", "other"] as const).map((m) => {
            const active = form.watch("method") === m;
            return (
              <button
                type="button"
                key={m}
                onClick={() => form.setValue("method", m)}
                className={
                  "rounded-xl border px-1 py-3 text-xs font-semibold uppercase " +
                  (active
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-input bg-surface text-muted-foreground")
                }
              >
                {m}
              </button>
            );
          })}
        </div>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Date *" error={form.formState.errors.dateStr?.message}>
          <input type="date" {...form.register("dateStr")} className="form-input" />
        </Field>
        <Field label="Reference" error={form.formState.errors.reference?.message}>
          <input
            {...form.register("reference")}
            className="form-input"
            placeholder="UPI ref / cheque no."
          />
        </Field>
      </div>

      <Field label="Notes" error={form.formState.errors.notes?.message}>
        <textarea rows={2} {...form.register("notes")} className="form-input" />
      </Field>

      <button
        type="submit"
        disabled={form.formState.isSubmitting}
        className={
          "w-full rounded-2xl py-4 text-base font-semibold shadow-[var(--shadow-card)] transition-colors disabled:opacity-60 " +
          (direction === "received"
            ? "bg-success text-success-foreground hover:bg-success/90"
            : "bg-destructive text-destructive-foreground hover:bg-destructive/90")
        }
      >
        {direction === "received" ? "Record received" : "Record paid"}
        {amount ? ` · ${formatINR(Number(amount))}` : ""}
      </button>
    </form>
  );
}

function DirectionToggle({
  active,
  tone,
  label,
  onClick,
}: {
  active: boolean;
  tone: "success" | "destructive";
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "rounded-2xl border py-3 text-base font-semibold " +
        (active
          ? tone === "success"
            ? "border-success bg-success/10 text-success"
            : "border-destructive bg-destructive/10 text-destructive"
          : "border-input bg-surface text-muted-foreground")
      }
    >
      {label}
    </button>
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
