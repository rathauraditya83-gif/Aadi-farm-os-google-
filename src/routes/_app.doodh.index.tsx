import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Archive,
  Banknote,
  CalendarRange,
  ChevronRight,
  Milk,
  Plus,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  DuplicateQuickAddDialog,
  MilkEntrySheet,
  MilkPartySheet,
  MilkPaymentSheet,
} from "@/components/doodh/MilkDialogs";
import { SubHeader } from "@/components/layout/SubHeader";
import { getDb } from "@/lib/db/client";
import type { MilkDirection, MilkEntry, MilkParty, MilkPayment } from "@/lib/db/types";
import { formatINR } from "@/lib/format";
import {
  buildMilkLedger,
  describeMilkBalance,
  formatLitres,
} from "@/lib/milk-ledger";
import {
  findDuplicateMilkEntry,
  quickAddDefaultMilkEntry,
  softDeleteMilkEntry,
} from "@/lib/services/milk";

export const Route = createFileRoute("/_app/doodh/")({
  head: () => ({
    meta: [
      { title: "Doodh Hisab — Aadi FarmOS" },
      {
        name: "description",
        content: "Daily milk IN/OUT entries, quick add, payments and dairy balance.",
      },
    ],
  }),
  component: DoodhHomePage,
});

function DoodhHomePage() {
  const [tab, setTab] = useState<"active" | "archived">("active");
  const [showAddParty, setShowAddParty] = useState(false);
  const [showAddEntry, setShowAddEntry] = useState(false);
  const [showAddPayment, setShowAddPayment] = useState(false);
  const [dupPrompt, setDupPrompt] = useState<{
    party: MilkParty;
    existing: MilkEntry;
    direction: MilkDirection;
  } | null>(null);

  const data = useLiveQuery(async () => {
    const db = getDb();
    const [parties, entries, payments] = await Promise.all([
      db.milkParties.filter((p) => p.deletedAt === null).toArray(),
      db.milkEntries.filter((e) => e.deletedAt === null).toArray(),
      db.milkPayments.filter((p) => p.deletedAt === null).toArray(),
    ]);
    parties.sort((a, b) => a.name.localeCompare(b.name));
    return { parties, entries, payments };
  }, []);

  const computed = useMemo(() => {
    if (!data) return null;
    const entriesByParty = new Map<string, MilkEntry[]>();
    const paymentsByParty = new Map<string, MilkPayment[]>();
    const activePartyIds = new Set(data.parties.map((p) => p.id));

    for (const e of data.entries) {
      if (!activePartyIds.has(e.partyId)) continue;
      const list = entriesByParty.get(e.partyId) ?? [];
      list.push(e);
      entriesByParty.set(e.partyId, list);
    }
    for (const p of data.payments) {
      if (!activePartyIds.has(p.partyId)) continue;
      const list = paymentsByParty.get(p.partyId) ?? [];
      list.push(p);
      paymentsByParty.set(p.partyId, list);
    }

    const activeParties = data.parties.filter((p) => !p.archived);
    const archivedParties = data.parties.filter((p) => p.archived);

    const summaries = new Map(
      data.parties.map((party) => [
        party.id,
        buildMilkLedger(
          entriesByParty.get(party.id) ?? [],
          paymentsByParty.get(party.id) ?? [],
        ).summary,
      ]),
    );

    const overall = buildMilkLedger(
      data.entries.filter((e) => activePartyIds.has(e.partyId)),
      data.payments.filter((p) => activePartyIds.has(p.partyId)),
    ).summary;

    return { activeParties, archivedParties, summaries, overall };
  }, [data]);

  async function runQuickAdd(party: MilkParty, bypassDuplicateCheck = false) {
    try {
      const direction: MilkDirection = party.defaultDirection ?? "IN";
      if (!bypassDuplicateCheck) {
        const duplicate = await findDuplicateMilkEntry(
          party.id,
          Date.now(),
          direction,
        );
        if (duplicate) {
          setDupPrompt({ party, existing: duplicate, direction });
          return;
        }
      }
      const created = await quickAddDefaultMilkEntry(party.id);
      toast.success(
        `${party.name}: ${created.quantityLitres} L ${created.direction} (${formatINR(created.amount)}) added`,
        {
          action: {
            label: "Undo",
            onClick: () => {
              void softDeleteMilkEntry(created.id).then(() => {
                toast.success("Entry wapas hata di gayi (Undo)");
              });
            },
          },
        },
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Quick add fail ho gaya.");
    }
  }

  const shownParties =
    tab === "active"
      ? (computed?.activeParties ?? [])
      : (computed?.archivedParties ?? []);
  const overallInfo = describeMilkBalance(computed?.overall.balance ?? 0);

  return (
    <>
      <SubHeader
        title="Doodh Hisab"
        subtitle="Rozana doodh IN/OUT aur dairy khata"
        fallbackTo="/more"
        action={
          <button
            type="button"
            onClick={() => setShowAddParty(true)}
            className="flex h-10 items-center gap-1 rounded-full bg-primary px-3 text-xs font-bold text-primary-foreground shadow-card"
          >
            <Plus className="h-4 w-4" /> Party
          </button>
        }
      />

      <div className="space-y-4 px-4 py-4">
        <section className="rounded-3xl bg-gradient-hero p-5 text-primary-foreground shadow-card">
          <p className="text-[10px] font-bold uppercase tracking-widest opacity-85">
            {overallInfo.label}
          </p>
          <p className="mt-1 font-display text-3xl font-black tracking-tight">
            {formatINR(overallInfo.absAmount)}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20 backdrop-blur">
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                Total IN (Liya)
              </p>
              <p className="mt-0.5 font-display text-base font-extrabold">
                {formatLitres(computed?.overall.totalLitresIn ?? 0)}
              </p>
              <p className="text-[11px] opacity-85">
                {formatINR(computed?.overall.totalAmountIn ?? 0)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20 backdrop-blur">
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                Total OUT (Diya)
              </p>
              <p className="mt-0.5 font-display text-base font-extrabold">
                {formatLitres(computed?.overall.totalLitresOut ?? 0)}
              </p>
              <p className="text-[11px] opacity-85">
                {formatINR(computed?.overall.totalAmountOut ?? 0)}
              </p>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!computed || computed.activeParties.length === 0}
            onClick={() => setShowAddEntry(true)}
            className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-surface py-3 text-xs font-bold text-primary shadow-card ring-1 ring-border/50 disabled:opacity-50"
          >
            <Milk className="h-5 w-5" />
            <span>+ Entry</span>
          </button>
          <button
            type="button"
            disabled={!computed || computed.activeParties.length === 0}
            onClick={() => setShowAddPayment(true)}
            className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-surface py-3 text-xs font-bold text-olive shadow-card ring-1 ring-border/50 disabled:opacity-50"
          >
            <Banknote className="h-5 w-5" />
            <span>+ Payment</span>
          </button>
          <Link
            to="/doodh/summary"
            className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-surface py-3 text-xs font-bold text-gold shadow-card ring-1 ring-border/50"
          >
            <CalendarRange className="h-5 w-5" />
            <span>Monthly</span>
          </Link>
        </section>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("active")}
            className={
              "rounded-full px-4 py-1.5 text-xs font-bold transition-all " +
              (tab === "active"
                ? "bg-gradient-ink text-primary-foreground shadow-card"
                : "bg-surface text-ink-muted ring-1 ring-border")
            }
          >
            Active ({computed?.activeParties.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab("archived")}
            className={
              "rounded-full px-4 py-1.5 text-xs font-bold transition-all " +
              (tab === "archived"
                ? "bg-gradient-ink text-primary-foreground shadow-card"
                : "bg-surface text-ink-muted ring-1 ring-border")
            }
          >
            Archived ({computed?.archivedParties.length ?? 0})
          </button>
        </div>

        {!computed ? (
          <p className="py-8 text-center text-sm text-ink-muted">Loading…</p>
        ) : shownParties.length === 0 ? (
          <div className="rounded-3xl bg-surface p-8 text-center shadow-card">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-gold text-primary-foreground shadow-card">
              {tab === "active" ? (
                <Milk className="h-7 w-7" />
              ) : (
                <Archive className="h-7 w-7" />
              )}
            </div>
            <p className="mt-4 font-display text-lg font-extrabold text-ink">
              {tab === "active" ? "Abhi koi party nahi hai" : "Koi archived party nahi"}
            </p>
            <p className="mt-1 text-sm text-ink-muted">
              {tab === "active"
                ? 'Shuru karne ke liye dairy ya party add karein (jaise "Hakim Dairy").'
                : "Archived parties yahan dikhengi."}
            </p>
            {tab === "active" ? (
              <button
                type="button"
                onClick={() => setShowAddParty(true)}
                className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-gradient-ink px-5 py-3 text-sm font-bold text-primary-foreground active:scale-95"
              >
                <Plus className="h-4 w-4" /> Pehli party add karein
              </button>
            ) : null}
          </div>
        ) : (
          <ul className="space-y-3">
            {shownParties.map((party) => {
              const s = computed.summaries.get(party.id);
              const balInfo = describeMilkBalance(s?.balance ?? 0);
              const defDir = party.defaultDirection ?? "IN";
              return (
                <li
                  key={party.id}
                  className="rounded-3xl bg-surface p-4 shadow-card ring-1 ring-border/40"
                >
                  <Link
                    to="/doodh/$partyId"
                    params={{ partyId: party.id }}
                    className="flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-display text-lg font-extrabold text-ink">
                          {party.name}
                        </p>
                        {party.archived ? (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase text-ink-muted">
                            Archived
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Default: {party.defaultDailyLitres} L {defDir} · ₹
                        {party.defaultRatePerLitre}/L
                        {party.phone ? ` · ${party.phone}` : ""}
                      </p>
                      <p className="mt-1 text-[11px] text-ink-muted">
                        IN {formatLitres(s?.totalLitresIn ?? 0)} · OUT{" "}
                        {formatLitres(s?.totalLitresOut ?? 0)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 text-right">
                      <div>
                        <p
                          className={
                            "font-display text-base font-extrabold " +
                            (balInfo.status === "dena"
                              ? "text-primary"
                              : balInfo.status === "lena"
                                ? "text-olive"
                                : "text-ink")
                          }
                        >
                          {formatINR(balInfo.absAmount)}
                        </p>
                        <p className="text-[10px] font-bold text-ink-muted">
                          {balInfo.label}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-ink-muted" />
                    </div>
                  </Link>

                  {!party.archived && party.defaultDailyLitres > 0 ? (
                    <button
                      type="button"
                      onClick={() => void runQuickAdd(party)}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-olive-soft px-3 py-2.5 text-xs font-bold text-olive ring-1 ring-olive/25 active:scale-[0.99]"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>
                        Aaj ka default quantity add karo ({party.defaultDailyLitres} L{" "}
                        {defDir} · {formatINR(party.defaultDailyLitres * party.defaultRatePerLitre)})
                      </span>
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {showAddParty ? (
        <MilkPartySheet onClose={() => setShowAddParty(false)} />
      ) : null}
      {showAddEntry && data ? (
        <MilkEntrySheet
          parties={data.parties}
          onClose={() => setShowAddEntry(false)}
        />
      ) : null}
      {showAddPayment && data ? (
        <MilkPaymentSheet
          parties={data.parties}
          onClose={() => setShowAddPayment(false)}
        />
      ) : null}

      <DuplicateQuickAddDialog
        party={dupPrompt?.party ?? null}
        existing={dupPrompt?.existing ?? null}
        direction={dupPrompt?.direction ?? "IN"}
        onCancel={() => setDupPrompt(null)}
        onConfirm={() => {
          if (!dupPrompt) return;
          const target = dupPrompt.party;
          setDupPrompt(null);
          void runQuickAdd(target, true);
        }}
      />
    </>
  );
}
