import { createFileRoute } from "@tanstack/react-router";
import { SubHeader } from "@/components/layout/SubHeader";
import { PaymentForm } from "@/components/payments/PaymentForm";

export const Route = createFileRoute("/_app/payments/new")({
  head: () => ({ meta: [{ title: "New payment — Aadi FarmOS" }] }),
  component: NewPaymentPage,
});

function NewPaymentPage() {
  return (
    <>
      <SubHeader title="Record payment" fallbackTo="/" />
      <PaymentForm />
    </>
  );
}
