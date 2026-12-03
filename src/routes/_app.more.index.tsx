import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Banknote,
  ChevronRight,
  Droplets,
  HardHat,
  Milk,
  Receipt,
  Settings,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";
import { getDb } from "@/lib/db/client";

export const Route = createFileRoute("/_app/more/")({
  head: () => ({
    meta: [
      { title: "More — Aadi FarmOS" },
      { name: "description", content: "Quick links, settings, and tools." },
    ],
  }),
  component: MorePage,
});

function MorePage() {
  const trashCount = useLiveQuery(async () => {
    const db = getDb();
    const [
      irrigations,
      farmers,
      expenses,
      milkParties,
      milkEntries,
      milkPayments,
      workers,
      attendance,
      workerPayments,
    ] = await Promise.all([
      db.irrigations.filter((r) => r.deletedAt !== null).count(),
      db.farmers.filter((f) => f.deletedAt !== null).count(),
      db.expenses.filter((e) => e.deletedAt !== null).count(),
      db.milkParties.filter((p) => p.deletedAt !== null).count(),
      db.milkEntries.filter((e) => e.deletedAt !== null).count(),
      db.milkPayments.filter((p) => p.deletedAt !== null).count(),
      db.workers.filter((w) => w.deletedAt !== null).count(),
      db.attendance.filter((a) => a.deletedAt !== null).count(),
      db.workerPayments.filter((p) => p.deletedAt !== null).count(),
    ]);
    return (
      irrigations +
      farmers +
      expenses +
      milkParties +
      milkEntries +
      milkPayments +
      workers +
      attendance +
      workerPayments
    );
  }, []);

  return (
    <>
      <AppHeader title="More" subtitle="Quick links and tools" />
      <div className="space-y-4 px-4 py-4">
        <Group title="Manage">
          <Row icon={Users} label="Farmers" to="/farmers" />
          <Row icon={Droplets} label="Irrigation log" to="/irrigation" />
          <Row icon={Milk} label="Doodh (Milk) Hisab" to="/doodh" />
          <Row icon={Banknote} label="Record payment" to="/payments/new" />
          <Row icon={HardHat} label="Labour & attendance" to="/labour" />
          <Row icon={Receipt} label="Expenses" to="/expenses" />
          <Row
            icon={Trash2}
            label="Trash"
            to="/more/trash"
            badge={trashCount && trashCount > 0 ? String(trashCount) : undefined}
          />
        </Group>
        <Group title="App">
          <Row icon={Settings} label="Settings" to="/settings" />
        </Group>
        <p className="px-2 pt-2 text-center text-xs text-ink-muted">
          Aadi FarmOS · Offline-first
        </p>
      </div>
    </>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="px-2 pb-2 text-[11px] font-bold uppercase tracking-widest text-ink-muted">
        {title}
      </h2>
      <ul className="overflow-hidden rounded-[24px] bg-surface shadow-card ring-1 ring-border/40">
        {children}
      </ul>
    </section>
  );
}

function Row({
  icon: Icon,
  label,
  to,
  badge,
}: {
  icon: LucideIcon;
  label: string;
  to: string;
  badge?: string;
}) {
  return (
    <li className="border-b border-border/50 last:border-b-0">
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <Link to={to as any} className="flex items-center gap-3 px-4 py-3.5 active:bg-muted/40">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-clay-soft text-primary">
          <Icon className="h-5 w-5" strokeWidth={2.25} />
        </span>
        <span className="flex-1 font-display text-[15px] font-bold text-ink">
          {label}
        </span>
        {badge ? (
          <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-bold text-primary">
            {badge}
          </span>
        ) : null}
        <ChevronRight className="h-5 w-5 text-ink-muted" />
      </Link>
    </li>
  );
}
