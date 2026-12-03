import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { Calendar, MessageCircle, Share2 } from "lucide-react";
import { useMemo, useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { getDb } from "@/lib/db/client";
import { formatINR } from "@/lib/format";
import {
  buildMilkMonthlySummary,
  describeMilkBalance,
  formatLitres,
  getCurrentMonthKey,
} from "@/lib/milk-ledger";
import {
  buildMilkSummaryShareText,
  openWhatsApp,
  shareText,
} from "@/lib/sharing";

export const Route = createFileRoute("/_app/doodh/summary")({
  head: () => ({
    meta: [{ title: "Doodh Monthly Summary — Aadi FarmOS" }],
  }),
  component: MilkMonthlySummaryPage,
});

function MilkMonthlySummaryPage() {
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
  const [partyFilter, setPartyFilter] = useState<string>("");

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

  const summary = useMemo(() => {
    if (!data) return null;
    return buildMilkMonthlySummary(
      monthKey,
      data.parties,
      data.entries,
      data.payments,
      partyFilter || undefined,
    );
  }, [data, monthKey, partyFilter]);

  const selectedParty = data?.parties.find((p) => p.id === partyFilter);
  const netInfo = describeMilkBalance(summary?.totals.balance ?? 0);

  function shareMonthlyText() {
    if (!summary) return "";
    const title = selectedParty
      ? `${selectedParty.name} (${summary.monthLabel})`
      : summary.monthLabel;
    return buildMilkSummaryShareText({
      title,
      totalLitresIn: summary.totals.totalLitresIn,
      totalAmountIn: summary.totals.totalAmountIn,
      totalLitresOut: summary.totals.totalLitresOut,
      totalAmountOut: summary.totals.totalAmountOut,
      totalPaidToParty: summary.totals.totalPaidToParty,
      totalReceivedFromParty: summary.totals.totalReceivedFromParty,
      balance: summary.totals.balance,
    });
  }

  return (
    <>
      <SubHeader
        title="Monthly Summary"
        subtitle="Mahine ka Doodh Hisab"
        fallbackTo="/doodh"
      />

      <div className="space-y-4 px-4 py-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-bold text-ink-muted">Mahina (Month)</span>
            <div className="flex items-center gap-2 rounded-2xl bg-surface px-3 py-2.5 shadow-card ring-1 ring-border/50">
              <Calendar className="h-4 w-4 text-ink-muted" />
              <input
                type="month"
                value={monthKey}
                onChange={(e) => setMonthKey(e.target.value)}
                className="w-full bg-transparent text-sm font-semibold text-ink outline-none"
              />
            </div>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-bold text-ink-muted">Party Filter</span>
            <select
              value={partyFilter}
              onChange={(e) => setPartyFilter(e.target.value)}
              className="form-input h-[44px] py-2 text-sm"
            >
              <option value="">All parties</option>
              {(data?.parties ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <section className="rounded-3xl bg-gradient-hero p-5 text-primary-foreground shadow-card">
          <p className="text-[10px] font-bold uppercase tracking-widest opacity-85">
            {summary?.monthLabel ?? ""} · {netInfo.label}
          </p>
          <p className="mt-1 font-display text-3xl font-black tracking-tight">
            {formatINR(netInfo.absAmount)}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20 backdrop-blur">
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                Milk IN (Liya)
              </p>
              <p className="mt-0.5 font-display text-base font-extrabold">
                {formatLitres(summary?.totals.totalLitresIn ?? 0)}
              </p>
              <p className="text-[11px] opacity-85">
                {formatINR(summary?.totals.totalAmountIn ?? 0)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20 backdrop-blur">
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                Milk OUT (Diya)
              </p>
              <p className="mt-0.5 font-display text-base font-extrabold">
                {formatLitres(summary?.totals.totalLitresOut ?? 0)}
              </p>
              <p className="text-[11px] opacity-85">
                {formatINR(summary?.totals.totalAmountOut ?? 0)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20 backdrop-blur">
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                Paid to Party
              </p>
              <p className="mt-0.5 font-display text-base font-extrabold">
                {formatINR(summary?.totals.totalPaidToParty ?? 0)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20 backdrop-blur">
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                Received
              </p>
              <p className="mt-0.5 font-display text-base font-extrabold">
                {formatINR(summary?.totals.totalReceivedFromParty ?? 0)}
              </p>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!summary}
            onClick={() =>
              void shareText(
                `Doodh Hisab — ${summary?.monthLabel ?? ""}`,
                shareMonthlyText(),
              )
            }
            className="flex items-center justify-center gap-2 rounded-2xl bg-surface py-3 text-sm font-bold text-ink shadow-card ring-1 ring-border"
          >
            <Share2 className="h-4 w-4" />
            <span>Share summary</span>
          </button>
          <button
            type="button"
            disabled={!selectedParty?.phone}
            onClick={() =>
              openWhatsApp(selectedParty?.phone, shareMonthlyText())
            }
            className="flex items-center justify-center gap-2 rounded-2xl bg-olive py-3 text-sm font-bold text-primary-foreground shadow-card disabled:opacity-45"
          >
            <MessageCircle className="h-4 w-4" />
            <span>WhatsApp</span>
          </button>
        </div>

        <section>
          <h2 className="mb-2 font-display text-base font-semibold text-ink">
            Party-wise Breakdown
          </h2>
          {!summary ? (
            <p className="py-6 text-center text-sm text-ink-muted">Loading…</p>
          ) : summary.partyRows.length === 0 ? (
            <div className="rounded-3xl bg-surface p-8 text-center shadow-card">
              <p className="text-sm text-ink-muted">
                Is mahine mein koi milk entry ya payment nahi hai.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {summary.partyRows.map(({ party, summary: row }) => {
                const info = describeMilkBalance(row.balance);
                return (
                  <li key={party.id}>
                    <Link
                      to="/doodh/$partyId"
                      params={{ partyId: party.id }}
                      className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-3.5 shadow-card ring-1 ring-border/40"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-base font-bold text-ink">
                          {party.name}
                        </p>
                        <p className="text-xs text-ink-muted">
                          IN {formatLitres(row.totalLitresIn)} ({formatINR(row.totalAmountIn)}) · OUT{" "}
                          {formatLitres(row.totalLitresOut)} ({formatINR(row.totalAmountOut)})
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p
                          className={
                            "font-display text-base font-extrabold " +
                            (info.status === "dena"
                              ? "text-primary"
                              : info.status === "lena"
                                ? "text-olive"
                                : "text-ink")
                          }
                        >
                          {formatINR(info.absAmount)}
                        </p>
                        <p className="text-[10px] font-bold text-ink-muted">
                          {info.label}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
