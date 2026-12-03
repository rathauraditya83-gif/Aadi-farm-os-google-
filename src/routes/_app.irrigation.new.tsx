import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { SubHeader } from "@/components/layout/SubHeader";
import { IrrigationForm } from "@/components/irrigation/IrrigationForm";

const searchSchema = z.object({
  farmer: fallback(z.string(), "").default(""),
});

export const Route = createFileRoute("/_app/irrigation/new")({
  validateSearch: zodValidator(searchSchema),
  head: () => ({ meta: [{ title: "New irrigation — Aadi FarmOS" }] }),
  component: NewIrrigationPage,
});

function NewIrrigationPage() {
  const { farmer } = Route.useSearch();
  return (
    <>
      <SubHeader title="New irrigation" fallbackTo="/irrigation" />
      <IrrigationForm preselectFarmerId={farmer || undefined} />
    </>
  );
}
