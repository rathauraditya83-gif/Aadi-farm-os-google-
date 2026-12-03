import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Plus, Search, SlidersHorizontal, Users } from "lucide-react";
import { FarmerCard } from "@/components/farmers/FarmerCard";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ListSkeleton } from "@/components/feedback/Skeletons";
import { useFarmers, useFarmerSummaries, useVillages } from "@/hooks/use-farmer-data";
import { formatINR } from "@/lib/format";

type SortKey = "name" | "due" | "last";

export const Route = createFileRoute("/_app/farmers/")({
  head: () => ({
    meta: [
      { title: "Farmers — Aadi FarmOS" },
      { name: "description", content: "Manage farmers, dues, and irrigation history." },
    ],
  }),
  component: FarmersListPage,
});

function FarmersListPage() {
  const farmers = useFarmers();
  const villages = useVillages() ?? [];
  const summaries = useFarmerSummaries();
  const [q, setQ] = useState("");
  const [villageId, setVillageId] = useState<string>("");
  const [sort, setSort] = useState<SortKey>("due");

  const villageById = useMemo(
    () => new Map(villages.map((v) => [v.id, v])),
    [villages],
  );

  const totals = useMemo(() => {
    let due = 0;
    let withDue = 0;
    if (summaries) {
      for (const s of summaries.values()) {
        if (s.currentDue > 0) {
          due += s.currentDue;
          withDue += 1;
        }
      }
    }
    return { due, withDue };
  }, [summaries]);

  const filtered = useMemo(() => {
    if (!farmers) return [];
    const needle = q.trim().toLowerCase();
    let list = farmers.filter((f) => {
      if (villageId && f.villageId !== villageId) return false;
      if (!needle) return true;
      const village = f.villageId ? villageById.get(f.villageId)?.name ?? "" : "";
      return (
        f.name.toLowerCase().includes(needle) ||
        (f.phone ?? "").includes(needle) ||
        village.toLowerCase().includes(needle)
      );
    });
    list = list.slice().sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      const sA = summaries?.get(a.id);
      const sB = summaries?.get(b.id);
      if (sort === "due") return (sB?.currentDue ?? 0) - (sA?.currentDue ?? 0);
      return (sB?.lastIrrigationAt ?? 0) - (sA?.lastIrrigationAt ?? 0);
    });
    return list;
  }, [farmers, q, villageId, sort, summaries, villageById]);

  return (
    <div className="pb-8">
      {/* HERO */}
      <section className="relative overflow-hidden rounded-b-[36px] bg-gradient-hero noise px-5 pb-8 pt-6 text-primary-foreground shadow-elevated">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] opacity-80">
              Khaata book
            </p>
            <h1 className="mt-1 font-display text-3xl font-black tracking-tight">
              Farmers
            </h1>
            <p className="mt-1 text-sm font-medium opacity-90">
              {farmers ? `${farmers.length} on your roll` : "Loading…"}
            </p>
          </div>
          <Link
            to="/farmers/new"
            className="flex h-12 items-center gap-1.5 rounded-2xl bg-white/15 px-4 text-sm font-bold text-primary-foreground ring-1 ring-white/30 backdrop-blur-md transition-transform active:scale-95"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} /> Add
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20 backdrop-blur-md">
            <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">
              Pending dues
            </p>
            <p className="mt-1 font-display text-xl font-extrabold tracking-tight">
              {summaries ? formatINR(totals.due) : "—"}
            </p>
          </div>
          <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20 backdrop-blur-md">
            <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">
              With balance
            </p>
            <p className="mt-1 font-display text-xl font-extrabold tracking-tight">
              {summaries ? `${totals.withDue}` : "—"}
            </p>
          </div>
        </div>
      </section>

      {/* SEARCH */}
      <div className="-mt-6 px-5">
        <div className="flex items-center gap-2 rounded-[24px] bg-surface px-4 py-3 shadow-card">
          <Search className="h-5 w-5 text-ink-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, phone, or village"
            className="w-full bg-transparent text-base font-medium text-ink outline-none placeholder:text-ink-muted/70"
          />
        </div>
      </div>

      {/* FILTERS */}
      <div className="mt-4 flex items-center gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <span className="flex shrink-0 items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
          <SlidersHorizontal className="h-3.5 w-3.5" /> Sort
        </span>
        <SortPill label="Due ↓" active={sort === "due"} onClick={() => setSort("due")} />
        <SortPill label="Recent" active={sort === "last"} onClick={() => setSort("last")} />
        <SortPill label="A–Z" active={sort === "name"} onClick={() => setSort("name")} />
        {villages.length > 0 ? (
          <>
            <span className="shrink-0 px-1 text-ink-muted">·</span>
            <select
              value={villageId}
              onChange={(e) => setVillageId(e.target.value)}
              className="shrink-0 rounded-full bg-surface px-3 py-1.5 text-xs font-bold text-ink shadow-card"
            >
              <option value="">All villages</option>
              {villages.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </>
        ) : null}
      </div>

      {/* LIST */}
      <div className="mt-4 px-5">
        {!farmers ? (
          <ListSkeleton rows={5} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={farmers.length > 0 ? Search : Users}
            tone="gold"
            title={farmers.length > 0 ? "No matches" : "No farmers yet"}
            description={
              farmers.length > 0
                ? "Try a different name, phone, or village."
                : "Add your first farmer to start tracking irrigation and dues."
            }
            action={
              farmers.length === 0 ? (
                <Link
                  to="/farmers/new"
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-ink px-6 py-3.5 text-sm font-bold text-primary-foreground shadow-card active:scale-95"
                >
                  <Plus className="h-4 w-4" /> Add first farmer
                </Link>
              ) : null
            }
          />
        ) : (
          <ul className="space-y-3">
            {filtered.map((f) => (
              <li key={f.id}>
                <FarmerCard
                  farmer={f}
                  village={f.villageId ? villageById.get(f.villageId) : undefined}
                  summary={summaries?.get(f.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function SortPill({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all " +
        (active
          ? "bg-gradient-ink text-primary-foreground shadow-card"
          : "bg-surface text-ink-muted shadow-card")
      }
    >
      {label}
    </button>
  );
}
