import { createFileRoute } from "@tanstack/react-router";
import { SubHeader } from "@/components/layout/SubHeader";
import { FarmerForm } from "@/components/farmers/FarmerForm";
import { useLiveQuery } from "dexie-react-hooks";
import { getDb } from "@/lib/db/client";

export const Route = createFileRoute("/_app/farmers/new")({
  head: () => ({
    meta: [{ title: "Add farmer — Aadi FarmOS" }],
  }),
  component: NewFarmerPage,
});

function NewFarmerPage() {
  // Suggest a default rate from the most recently added farmer.
  const lastRate = useLiveQuery(async () => {
    const all = await getDb()
      .farmers.filter((f) => f.deletedAt === null && (f.ratePerBigha ?? 0) > 0)
      .toArray();
    if (all.length === 0) return 0;
    all.sort((a, b) => b.updatedAt - a.updatedAt);
    return all[0].ratePerBigha;
  }, []);

  return (
    <>
      <SubHeader title="Add farmer" fallbackTo="/farmers" />
      <FarmerForm defaultRate={lastRate ?? 0} />
    </>
  );
}
