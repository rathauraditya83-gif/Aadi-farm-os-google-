import { createFileRoute, Link } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { useLiveQuery } from "dexie-react-hooks";
import { z } from "zod";
import { IrrigationEditForm } from "@/components/irrigation/IrrigationEditForm";
import { SubHeader } from "@/components/layout/SubHeader";
import { getDb } from "@/lib/db/client";

const searchSchema = z.object({
  from: fallback(z.enum(["profile", "list"]), "list").default("list"),
});

export const Route = createFileRoute("/_app/irrigation/$id/edit")({
  validateSearch: zodValidator(searchSchema),
  head: () => ({ meta: [{ title: "Edit irrigation — Aadi FarmOS" }] }),
  component: EditIrrigationPage,
});

function EditIrrigationPage() {
  const { id } = Route.useParams();
  const { from } = Route.useSearch();

  const record = useLiveQuery(async () => {
    const row = await getDb().irrigations.get(id);
    if (!row || row.deletedAt !== null) return null;
    return row;
  }, [id]);

  if (record === undefined) {
    return (
      <>
        <SubHeader title="Edit irrigation" fallbackTo="/irrigation" />
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">Loading…</p>
      </>
    );
  }

  if (record === null) {
    return (
      <>
        <SubHeader title="Edit irrigation" fallbackTo="/irrigation" />
        <div className="px-4 py-10 text-center">
          <div className="rounded-2xl border border-dashed border-border bg-surface px-4 py-8">
            <p className="font-display text-base font-semibold text-foreground">
              Irrigation not found
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              This irrigation entry was deleted or does not exist.
            </p>
            <Link
              to={from === "profile" ? "/farmers" : "/irrigation"}
              className="mt-4 inline-flex items-center justify-center rounded-2xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground"
            >
              {from === "profile" ? "Back to farmers" : "Back to irrigation"}
            </Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <SubHeader
        title="Edit irrigation"
        fallbackTo={from === "profile" ? `/farmers/${record.farmerId}` : "/irrigation"}
      />
      <IrrigationEditForm initial={record} returnTo={from} />
    </>
  );
}
