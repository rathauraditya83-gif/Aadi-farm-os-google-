import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { SubHeader } from "@/components/layout/SubHeader";
import { FarmerForm } from "@/components/farmers/FarmerForm";
import { useFarmer } from "@/hooks/use-farmer-data";

export const Route = createFileRoute("/_app/farmers/$id/edit")({
  head: () => ({ meta: [{ title: "Edit farmer — Aadi FarmOS" }] }),
  component: EditFarmerPage,
});

function EditFarmerPage() {
  const { id } = Route.useParams();
  const farmer = useFarmer(id);
  const navigate = useNavigate();

  if (farmer === undefined) {
    return (
      <>
        <SubHeader title="Edit farmer" fallbackTo="/farmers" />
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">Loading…</p>
      </>
    );
  }
  if (farmer === null) {
    navigate({ to: "/farmers" });
    return null;
  }

  return (
    <>
      <SubHeader title="Edit farmer" subtitle={farmer.name} fallbackTo="/farmers" />
      <FarmerForm initial={farmer} />
    </>
  );
}
