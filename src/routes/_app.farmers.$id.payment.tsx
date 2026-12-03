import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { SubHeader } from "@/components/layout/SubHeader";
import { PaymentForm } from "@/components/payments/PaymentForm";
import { useFarmer } from "@/hooks/use-farmer-data";

export const Route = createFileRoute("/_app/farmers/$id/payment")({
  head: () => ({ meta: [{ title: "Receive payment — Aadi FarmOS" }] }),
  component: PaymentPage,
});

function PaymentPage() {
  const { id } = Route.useParams();
  const farmer = useFarmer(id);
  const navigate = useNavigate();

  if (farmer === undefined) {
    return (
      <>
        <SubHeader title="Payment" fallbackTo="/farmers" />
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
      <SubHeader
        title="Receive payment"
        subtitle={farmer.name}
        fallbackTo={`/farmers/${farmer.id}`}
      />
      <PaymentForm preselectFarmerId={farmer.id} />
    </>
  );
}
