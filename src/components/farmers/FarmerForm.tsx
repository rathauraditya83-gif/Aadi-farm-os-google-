/**
 * Add / Edit farmer form. Used by both the create and edit routes.
 * Field-level validation via zod; surface phone-duplicate errors after
 * cross-checking the live farmers list.
 */

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { farmerSchema, type FarmerFormValues } from "@/lib/validators";
import { getRepositories } from "@/lib/db/repositories";
import { findOrCreateVillageByName } from "@/lib/services/villages";
import { useFarmers, useVillages } from "@/hooks/use-farmer-data";
import { PhotoPicker } from "@/components/forms/PhotoPicker";
import type { Farmer } from "@/lib/db/types";

interface Props {
  initial?: Farmer;
  defaultRate?: number;
}

export function FarmerForm({ initial, defaultRate = 0 }: Props) {
  const navigate = useNavigate();
  const allFarmers = useFarmers() ?? [];
  const villages = useVillages() ?? [];

  const initialVillageName = initial?.villageId
    ? (villages.find((v) => v.id === initial.villageId)?.name ?? "")
    : "";

  const form = useForm<FarmerFormValues>({
    resolver: zodResolver(farmerSchema),
    defaultValues: {
      name: initial?.name ?? "",
      phone: initial?.phone ?? "",
      villageName: initialVillageName,
      address: initial?.address ?? "",
      ratePerBigha: initial?.ratePerBigha ?? defaultRate,
      notes: initial?.notes ?? "",
      photo: initial?.photo,
    },
  });

  const photo = form.watch("photo");

  async function onSubmit(values: FarmerFormValues) {
    const phone = values.phone?.trim();
    if (phone) {
      const dup = allFarmers.find(
        (f) => f.phone === phone && f.id !== initial?.id,
      );
      if (dup) {
        form.setError("phone", { message: `Already used by ${dup.name}` });
        return;
      }
    }
    try {
      const repos = getRepositories();
      const villageId = await findOrCreateVillageByName(values.villageName);
      if (initial) {
        await repos.farmers.update(initial.id, {
          name: values.name.trim(),
          phone: phone || undefined,
          villageId,
          address: values.address?.trim() || undefined,
          ratePerBigha: values.ratePerBigha,
          notes: values.notes?.trim() || undefined,
          photo: values.photo,
        });
        toast.success("Farmer updated");
        navigate({ to: "/farmers/$id", params: { id: initial.id } });
      } else {
        const created = await repos.farmers.create({
          name: values.name.trim(),
          phone: phone || undefined,
          villageId,
          address: values.address?.trim() || undefined,
          ratePerBigha: values.ratePerBigha,
          notes: values.notes?.trim() || undefined,
          photo: values.photo,
          openingBalance: 0,
        });
        toast.success("Farmer added");
        navigate({ to: "/farmers/$id", params: { id: created.id } });
      }
    } catch (err) {
      console.error(err);
      toast.error("Could not save farmer");
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 px-4 py-5">
      <Field label="Photo">
        <PhotoPicker
          value={photo}
          onChange={(v) => form.setValue("photo", v, { shouldDirty: true })}
        />
      </Field>

      <Field label="Name *" error={form.formState.errors.name?.message}>
        <input
          autoComplete="off"
          {...form.register("name")}
          className="form-input"
          placeholder="e.g. Ramesh Kumar"
        />
      </Field>

      <Field label="Phone number" error={form.formState.errors.phone?.message}>
        <input
          inputMode="numeric"
          maxLength={10}
          {...form.register("phone")}
          className="form-input"
          placeholder="10-digit mobile"
        />
      </Field>

      <Field label="Village" error={form.formState.errors.villageName?.message}>
        <input
          list="village-suggestions"
          {...form.register("villageName")}
          className="form-input"
          placeholder="Village name"
        />
        <datalist id="village-suggestions">
          {villages.map((v) => (
            <option key={v.id} value={v.name} />
          ))}
        </datalist>
      </Field>

      <Field label="Address" error={form.formState.errors.address?.message}>
        <textarea
          rows={2}
          {...form.register("address")}
          className="form-input"
          placeholder="Street, landmark"
        />
      </Field>

      <Field
        label="Rate per bigha (₹) *"
        error={form.formState.errors.ratePerBigha?.message}
      >
        <input
          type="number"
          inputMode="decimal"
          step="any"
          {...form.register("ratePerBigha")}
          className="form-input"
          placeholder="e.g. 150"
        />
      </Field>

      <Field label="Notes" error={form.formState.errors.notes?.message}>
        <textarea
          rows={3}
          {...form.register("notes")}
          className="form-input"
          placeholder="Any extra detail"
        />
      </Field>

      <button
        type="submit"
        disabled={form.formState.isSubmitting}
        className="w-full rounded-2xl bg-primary py-4 text-base font-semibold text-primary-foreground shadow-[var(--shadow-card)] transition-colors hover:bg-primary/90 disabled:opacity-60"
      >
        {initial ? "Save changes" : "Add farmer"}
      </button>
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
