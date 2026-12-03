import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { Banknote, CalendarCheck, Droplets, HardHat, Milk, Receipt, RotateCcw, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { SubHeader } from "@/components/layout/SubHeader";
import { Button } from "@/components/ui/button";
import { getDb } from "@/lib/db/client";
import { getRepositories } from "@/lib/db/repositories";
import type { UUID } from "@/lib/db/types";
import { formatDate, formatINR, formatTime } from "@/lib/format";
import { restoreIrrigation } from "@/lib/services/irrigations";
import {
  resolveAttendanceFields,
  restoreAttendance,
  restoreWorker,
  restoreWorkerPayment,
  siteTypeLabel,
} from "@/lib/services/labour";
import {
  restoreMilkEntry,
  restoreMilkParty,
  restoreMilkPayment,
} from "@/lib/services/milk";

export const Route = createFileRoute("/_app/more/trash")({
  head: () => ({
    meta: [{ title: "Trash — Aadi FarmOS" }],
  }),
  component: TrashPage,
});

type TrashKind =
  | "irrigation"
  | "farmer"
  | "expense"
  | "milkParty"
  | "milkEntry"
  | "milkPayment"
  | "worker"
  | "attendance"
  | "workerPayment";

type TrashFilter = "all" | "irrigation" | "farmer" | "expense" | "doodh" | "labour";

interface TrashItem {
  kind: TrashKind;
  id: UUID;
  title: string;
  subtitle: string;
  amountText?: string;
  deletedAt: number;
}

function TrashPage() {
  const [filter, setFilter] = useState<TrashFilter>("all");
  const [restoringKey, setRestoringKey] = useState<string | null>(null);

  const data = useLiveQuery(async () => {
    const db = getDb();
    const [
      deletedIrrigations,
      deletedFarmers,
      deletedExpenses,
      deletedMilkParties,
      deletedMilkEntries,
      deletedMilkPayments,
      deletedWorkers,
      deletedAttendance,
      deletedWorkerPayments,
      allFarmers,
      allMotors,
      allVillages,
      allMilkParties,
      allWorkers,
    ] = await Promise.all([
      db.irrigations.filter((r) => r.deletedAt !== null).toArray(),
      db.farmers.filter((f) => f.deletedAt !== null).toArray(),
      db.expenses.filter((e) => e.deletedAt !== null).toArray(),
      db.milkParties.filter((p) => p.deletedAt !== null).toArray(),
      db.milkEntries.filter((e) => e.deletedAt !== null).toArray(),
      db.milkPayments.filter((p) => p.deletedAt !== null).toArray(),
      db.workers.filter((w) => w.deletedAt !== null).toArray(),
      db.attendance.filter((a) => a.deletedAt !== null).toArray(),
      db.workerPayments.filter((p) => p.deletedAt !== null).toArray(),
      db.farmers.toArray(),
      db.motors.toArray(),
      db.villages.toArray(),
      db.milkParties.toArray(),
      db.workers.toArray(),
    ]);

    const farmerMap = new Map(allFarmers.map((f) => [f.id, f]));
    const motorMap = new Map(allMotors.map((m) => [m.id, m]));
    const villageMap = new Map(allVillages.map((v) => [v.id, v]));
    const milkPartyMap = new Map(allMilkParties.map((p) => [p.id, p]));
    const workerMap = new Map(allWorkers.map((w) => [w.id, w]));

    const items: TrashItem[] = [];

    for (const r of deletedIrrigations) {
      if (r.deletedAt === null) continue;
      const farmer = farmerMap.get(r.farmerId);
      const motor = motorMap.get(r.motorId);
      const when = r.startedAt ?? r.entryDate;
      items.push({
        kind: "irrigation",
        id: r.id,
        title: farmer?.name ?? "Unknown farmer",
        subtitle: [
          `${formatDate(when)} · ${formatTime(when)}`,
          motor?.name,
          `${r.bigha} bigha × ₹${r.rateSnapshot}`,
        ]
          .filter(Boolean)
          .join(" · "),
        amountText: formatINR(r.amount),
        deletedAt: r.deletedAt,
      });
    }

    for (const f of deletedFarmers) {
      if (f.deletedAt === null) continue;
      const village = f.villageId ? villageMap.get(f.villageId) : undefined;
      items.push({
        kind: "farmer",
        id: f.id,
        title: f.name,
        subtitle: [village?.name, f.phone, `Rate ₹${f.ratePerBigha}/bigha`]
          .filter(Boolean)
          .join(" · "),
        deletedAt: f.deletedAt,
      });
    }

    for (const e of deletedExpenses) {
      if (e.deletedAt === null) continue;
      items.push({
        kind: "expense",
        id: e.id,
        title: capitalize(e.category),
        subtitle: [formatDate(e.occurredAt), e.vendor, e.notes]
          .filter(Boolean)
          .join(" · "),
        amountText: formatINR(e.amount),
        deletedAt: e.deletedAt,
      });
    }

    for (const p of deletedMilkParties) {
      if (p.deletedAt === null) continue;
      items.push({
        kind: "milkParty",
        id: p.id,
        title: p.name,
        subtitle: [
          p.phone,
          `${p.defaultDailyLitres} L ${(p.defaultDirection ?? "IN").toUpperCase()}`,
          `₹${p.defaultRatePerLitre}/L`,
        ]
          .filter(Boolean)
          .join(" · "),
        deletedAt: p.deletedAt,
      });
    }

    for (const e of deletedMilkEntries) {
      if (e.deletedAt === null) continue;
      const party = milkPartyMap.get(e.partyId);
      items.push({
        kind: "milkEntry",
        id: e.id,
        title: party?.name ?? "Milk party",
        subtitle: [
          formatDate(e.entryDate),
          e.direction === "IN" ? "IN (Liya)" : "OUT (Diya)",
          `${e.quantityLitres} L × ₹${e.ratePerLitre}`,
          e.notes,
        ]
          .filter(Boolean)
          .join(" · "),
        amountText: formatINR(e.amount),
        deletedAt: e.deletedAt,
      });
    }

    for (const p of deletedMilkPayments) {
      if (p.deletedAt === null) continue;
      const party = milkPartyMap.get(p.partyId);
      items.push({
        kind: "milkPayment",
        id: p.id,
        title: party?.name ?? "Milk party",
        subtitle: [
          formatDate(p.occurredAt),
          p.direction === "paid" ? "Paid to party" : "Received from party",
          p.notes,
        ]
          .filter(Boolean)
          .join(" · "),
        amountText: formatINR(p.amount),
        deletedAt: p.deletedAt,
      });
    }

    for (const w of deletedWorkers) {
      if (w.deletedAt === null) continue;
      const village = w.villageId ? villageMap.get(w.villageId) : undefined;
      items.push({
        kind: "worker",
        id: w.id,
        title: w.name,
        subtitle: [
          village?.name,
          w.skill,
          w.phone,
          `${formatINR(w.defaultWage)}/${w.wageType}`,
        ]
          .filter(Boolean)
          .join(" · "),
        deletedAt: w.deletedAt,
      });
    }

    for (const a of deletedAttendance) {
      if (a.deletedAt === null) continue;
      const worker = workerMap.get(a.workerId);
      const res = resolveAttendanceFields(a, worker);
      items.push({
        kind: "attendance",
        id: a.id,
        title: worker?.name ?? "Majdoor",
        subtitle: [
          formatDate(a.date),
          siteTypeLabel(res.siteType),
          res.workType,
          `${res.dayFraction} din`,
          res.notes,
        ]
          .filter(Boolean)
          .join(" · "),
        amountText: formatINR(res.wageAmount),
        deletedAt: a.deletedAt,
      });
    }

    for (const p of deletedWorkerPayments) {
      if (p.deletedAt === null) continue;
      const worker = workerMap.get(p.workerId);
      items.push({
        kind: "workerPayment",
        id: p.id,
        title: worker?.name ?? "Majdoor",
        subtitle: [
          formatDate(p.date),
          p.type === "advance" ? "Peshgi (Advance)" : "Payment",
          p.note,
        ]
          .filter(Boolean)
          .join(" · "),
        amountText: formatINR(p.amount),
        deletedAt: p.deletedAt,
      });
    }

    items.sort((a, b) => b.deletedAt - a.deletedAt || a.id.localeCompare(b.id));
    return items;
  }, []);

  const counts = useMemo(() => {
    const list = data ?? [];
    return {
      all: list.length,
      irrigation: list.filter((i) => i.kind === "irrigation").length,
      farmer: list.filter((i) => i.kind === "farmer").length,
      expense: list.filter((i) => i.kind === "expense").length,
      doodh: list.filter(
        (i) =>
          i.kind === "milkParty" ||
          i.kind === "milkEntry" ||
          i.kind === "milkPayment",
      ).length,
      labour: list.filter(
        (i) =>
          i.kind === "worker" ||
          i.kind === "attendance" ||
          i.kind === "workerPayment",
      ).length,
    };
  }, [data]);

  const visibleItems = useMemo(() => {
    if (!data) return [];
    if (filter === "all") return data;
    if (filter === "doodh") {
      return data.filter(
        (item) =>
          item.kind === "milkParty" ||
          item.kind === "milkEntry" ||
          item.kind === "milkPayment",
      );
    }
    if (filter === "labour") {
      return data.filter(
        (item) =>
          item.kind === "worker" ||
          item.kind === "attendance" ||
          item.kind === "workerPayment",
      );
    }
    return data.filter((item) => item.kind === filter);
  }, [data, filter]);

  async function handleRestore(item: TrashItem) {
    const key = `${item.kind}:${item.id}`;
    setRestoringKey(key);
    try {
      if (item.kind === "irrigation") {
        await restoreIrrigation(item.id);
        toast.success("Irrigation restored");
      } else if (item.kind === "farmer") {
        const restored = await getRepositories().farmers.restore(item.id);
        if (!restored) throw new Error("Farmer record not found.");
        toast.success(`Farmer "${item.title}" restored`);
      } else if (item.kind === "expense") {
        const restored = await getRepositories().expenses.restore(item.id);
        if (!restored) throw new Error("Expense record not found.");
        toast.success("Expense restored");
      } else if (item.kind === "milkParty") {
        await restoreMilkParty(item.id);
        toast.success(`Milk party "${item.title}" restored`);
      } else if (item.kind === "milkEntry") {
        await restoreMilkEntry(item.id);
        toast.success("Milk entry restored");
      } else if (item.kind === "milkPayment") {
        await restoreMilkPayment(item.id);
        toast.success("Milk payment restored");
      } else if (item.kind === "worker") {
        await restoreWorker(item.id);
        toast.success(`Majdoor "${item.title}" restored`);
      } else if (item.kind === "attendance") {
        await restoreAttendance(item.id);
        toast.success("Hazri entry restored");
      } else {
        await restoreWorkerPayment(item.id);
        toast.success("Peshgi / Payment restored");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not restore record.",
      );
    } finally {
      setRestoringKey(null);
    }
  }

  return (
    <>
      <SubHeader
        title="Trash"
        subtitle="Soft-deleted records — restore anytime"
        fallbackTo="/more"
      />

      <div className="space-y-4 px-4 py-4">
        <div className="scrollbar-hide -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {(
            [
              ["all", `All (${counts.all})`],
              ["irrigation", `Irrigations (${counts.irrigation})`],
              ["farmer", `Farmers (${counts.farmer})`],
              ["expense", `Expenses (${counts.expense})`],
              ["doodh", `Doodh (${counts.doodh})`],
              ["labour", `Labour (${counts.labour})`],
            ] as [TrashFilter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={
                "shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-all " +
                (filter === key
                  ? "bg-gradient-ink text-primary-foreground shadow-card"
                  : "bg-surface text-ink-muted ring-1 ring-border")
              }
            >
              {label}
            </button>
          ))}
        </div>

        {!data ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
        ) : visibleItems.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-surface px-4 py-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <Trash2 className="h-6 w-6" />
            </div>
            <p className="mt-3 font-display text-base font-semibold text-foreground">
              Trash is empty
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Deleted irrigations, farmers, expenses, Doodh, and Labour records appear here and can be restored anytime.
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {visibleItems.map((item) => {
              const key = `${item.kind}:${item.id}`;
              const busy = restoringKey === key;
              return (
                <li
                  key={key}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-border bg-surface p-3.5 shadow-[var(--shadow-card)]"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <KindBadge kind={item.kind} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                          {kindLabel(item.kind)}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          Deleted {formatDate(item.deletedAt)} · {formatTime(item.deletedAt)}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-display text-base font-bold text-foreground">
                        {item.title}
                      </p>
                      {item.subtitle ? (
                        <p className="truncate text-xs text-muted-foreground">
                          {item.subtitle}
                        </p>
                      ) : null}
                      {item.amountText ? (
                        <p className="mt-1 font-display text-sm font-bold text-primary">
                          {item.amountText}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy || restoringKey !== null}
                    onClick={() => void handleRestore(item)}
                    className="h-10 shrink-0 rounded-xl px-3 font-semibold"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>{busy ? "Restoring…" : "Restore"}</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

function KindBadge({ kind }: { kind: TrashKind }) {
  if (kind === "irrigation") {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-clay-soft text-primary">
        <Droplets className="h-5 w-5" />
      </span>
    );
  }
  if (kind === "farmer") {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-olive-soft text-olive">
        <Users className="h-5 w-5" />
      </span>
    );
  }
  if (kind === "milkParty" || kind === "milkEntry") {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-olive-soft text-olive">
        <Milk className="h-5 w-5" />
      </span>
    );
  }
  if (kind === "milkPayment") {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gold-soft text-gold">
        <Banknote className="h-5 w-5" />
      </span>
    );
  }
  if (kind === "worker") {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-clay-soft text-primary">
        <HardHat className="h-5 w-5" />
      </span>
    );
  }
  if (kind === "attendance") {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-olive-soft text-olive">
        <CalendarCheck className="h-5 w-5" />
      </span>
    );
  }
  if (kind === "workerPayment") {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gold-soft text-gold">
        <Banknote className="h-5 w-5" />
      </span>
    );
  }
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gold-soft text-gold">
      <Receipt className="h-5 w-5" />
    </span>
  );
}

function kindLabel(kind: TrashKind): string {
  switch (kind) {
    case "irrigation":
      return "Irrigation";
    case "farmer":
      return "Farmer";
    case "expense":
      return "Expense";
    case "milkParty":
      return "Milk Party";
    case "milkEntry":
      return "Milk Entry";
    case "milkPayment":
      return "Milk Payment";
    case "worker":
      return "Majdoor";
    case "attendance":
      return "Hazri";
    case "workerPayment":
      return "Peshgi / Payment";
  }
}

function capitalize(value: string): string {
  return value ? value[0].toUpperCase() + value.slice(1) : value;
}
