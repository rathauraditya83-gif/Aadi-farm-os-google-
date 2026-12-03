import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus } from "lucide-react";
import { IrrigationRecordActions } from "@/components/irrigation/IrrigationRecordActions";
import { AppHeader } from "@/components/layout/AppHeader";
import { getDb } from "@/lib/db/client";
import { formatINR, formatDate, formatTime } from "@/lib/format";
import type { Farmer, Irrigation, Motor, Village } from "@/lib/db/types";

export const Route = createFileRoute("/_app/irrigation/")({
  head: () => ({
    meta: [
      { title: "Irrigation — Aadi FarmOS" },
      { name: "description", content: "Log tube-well runs and bill farmers per bigha." },
    ],
  }),
  component: IrrigationListPage,
});

function IrrigationListPage() {
  const data = useLiveQuery(async () => {
    const db = getDb();
    const [rows, farmers, motors, villages] = await Promise.all([
      db.irrigations.filter((r) => r.deletedAt === null).toArray(),
      db.farmers.filter((f) => f.deletedAt === null).toArray(),
      db.motors.filter((m) => m.deletedAt === null).toArray(),
      db.villages.filter((v) => v.deletedAt === null).toArray(),
    ]);
    rows.sort((a, b) => (b.startedAt ?? b.entryDate) - (a.startedAt ?? a.entryDate));
    const farmerMap = new Map<string, Farmer>(farmers.map((f) => [f.id, f]));
    const motorMap = new Map<string, Motor>(motors.map((m) => [m.id, m]));
    const villageMap = new Map<string, Village>(villages.map((v) => [v.id, v]));
    return { rows: rows.slice(0, 100), farmers: farmerMap, motors: motorMap, villages: villageMap };
  }, []);

  return (
    <>
      <AppHeader
        title="Irrigation"
        subtitle="Tube well runs and bills"
        action={
          <Link
            to="/irrigation/new"
            className="flex h-10 items-center gap-1 rounded-full bg-primary px-3 text-sm font-semibold text-primary-foreground shadow-[var(--shadow-card)]"
          >
            <Plus className="h-4 w-4" /> New
          </Link>
        }
      />
      <div className="space-y-3 px-4 py-4">
        {!data ? (
          <p className="px-2 py-8 text-center text-sm text-muted-foreground">Loading…</p>
        ) : data.rows.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="space-y-2">
            {data.rows.map((r) => {
              const farmer = data.farmers.get(r.farmerId);
              const motor = data.motors.get(r.motorId);
              const village = farmer?.villageId ? data.villages.get(farmer.villageId) : undefined;
              return (
                <IrrigationRow
                  key={r.id}
                  row={r}
                  farmerName={farmer?.name ?? "Unknown"}
                  motorName={motor?.name}
                  villageName={village?.name}
                />
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

function IrrigationRow({
  row,
  farmerName,
  motorName,
  villageName,
}: {
  row: Irrigation;
  farmerName: string;
  motorName?: string;
  villageName?: string;
}) {
  const when = row.startedAt ?? row.entryDate;
  const subParts = [
    `${formatDate(when)} · ${formatTime(when)}`,
    motorName,
    villageName,
  ].filter(Boolean);

  return (
    <li className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-3 shadow-[var(--shadow-card)]">
      <Link
        to="/farmers/$id"
        params={{ id: row.farmerId }}
        className="min-w-0 flex-1"
      >
        <p className="truncate font-display text-base font-semibold text-foreground">{farmerName}</p>
        <p className="truncate text-xs text-muted-foreground">{subParts.join(" · ")}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {row.bigha} bigha × ₹{row.rateSnapshot}
          {row.durationMinutes > 0 ? ` · ${(row.durationMinutes / 60).toFixed(2).replace(/\.?0+$/, "")} hr` : ""}
        </p>
      </Link>
      <div className="flex shrink-0 items-center gap-2.5">
        <p className="font-display text-lg font-bold text-primary">{formatINR(row.amount)}</p>
        <IrrigationRecordActions
          irrigationId={row.id}
          farmerName={farmerName}
          returnTo="list"
          compact
        />
      </div>
    </li>
  );
}

function EmptyState() {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-surface px-4 py-10 text-center">
      <p className="font-display text-base font-semibold text-foreground">No irrigations yet</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Record a tube-well run to start the ledger.
      </p>
      <Link
        to="/irrigation/new"
        className="mt-4 inline-flex items-center gap-1 rounded-2xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground"
      >
        <Plus className="h-4 w-4" /> New irrigation
      </Link>
    </div>
  );
}
