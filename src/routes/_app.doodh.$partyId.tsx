import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Archive,
  ArchiveRestore,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Milk,
  Pencil,
  Phone,
  Share2,
  Trash2,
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
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { getDb } from "@/lib/db/client";
import type { MilkDirection, MilkEntry, MilkPayment } from "@/lib/db/types";
import { formatDate, formatINR } from "@/lib/format";
import {
  buildMilkLedger,
  describeMilkBalance,
  formatLitres,
} from "@/lib/milk-ledger";
import {
  findDuplicateMilkEntry,
  quickAddDefaultMilkEntry,
  setMilkPartyArchived,
  softDeleteMilkEntry,
  softDeleteMilkParty,
  softDeleteMilkPayment,
} from "@/lib/services/milk";
import {
  buildMilkSummaryShareText,
  dialNumber,
  openWhatsApp,
  shareText,
} from "@/lib/sharing";

export const Route = createFileRoute("/_app/doodh/$partyId")({
  head: () => ({ meta: [{ title: "Doodh Party — Aadi FarmOS" }] }),
  component: MilkPartyLedgerPage,
});

function MilkPartyLedgerPage() {
  const { partyId } = Route.useParams();
  const navigate = useNavigate();

  const [showEditParty, setShowEditParty] = useState(false);
  const [entrySheet, setEntrySheet] = useState<MilkEntry | "new" | null>(null);
  const [paymentSheet, setPaymentSheet] = useState<MilkPayment | "new" | null>(null);
  const [confirmDeleteParty, setConfirmDeleteParty] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: "entry"; record: MilkEntry }
    | { kind: "payment"; record: MilkPayment }
    | null
  >(null);
  const [dupPrompt, setDupPrompt] = useState<{
    existing: MilkEntry;
    direction: MilkDirection;
  } | null>(null);

  const data = useLiveQuery(async () => {
    const db = getDb();
    const [party, entries, payments, allParties] = await Promise.all([
      db.milkParties.get(partyId),
      db.milkEntries
        .where("partyId")
        .equals(partyId)
        .filter((e) => e.deletedAt === null)
        .toArray(),
      db.milkPayments
        .where("partyId")
        .equals(partyId)
        .filter((p) => p.deletedAt === null)
        .toArray(),
      db.milkParties.filter((p) => p.deletedAt === null).toArray(),
    ]);
    if (!party || party.deletedAt !== null) return { party: null, entries: [], payments: [], allParties };
    return { party, entries, payments, allParties };
  }, [partyId]);

  const ledger = useMemo(() => {
    if (!data?.party) return null;
    return buildMilkLedger(data.entries, data.payments);
  }, [data]);

  if (data === undefined) {
    return (
      <>
        <SubHeader title="Doodh Party" fallbackTo="/doodh" />
        <p className="px-4 py-8 text-center text-sm text-ink-muted">Loading…</p>
      </>
    );
  }

  if (!data.party || !ledger) {
    void navigate({ to: "/doodh" });
    return null;
  }

  const party = data.party;
  const { items, summary } = ledger;
  const bal = describeMilkBalance(summary.balance);
  const defDir: MilkDirection = party.defaultDirection ?? "IN";

  async function runQuickAdd(bypassDuplicateCheck = false) {
    try {
      if (!bypassDuplicateCheck) {
        const duplicate = await findDuplicateMilkEntry(party.id, Date.now(), defDir);
        if (duplicate) {
          setDupPrompt({ existing: duplicate, direction: defDir });
          return;
        }
      }
      const created = await quickAddDefaultMilkEntry(party.id);
      toast.success(
        `${created.quantityLitres} L ${created.direction} (${formatINR(created.amount)}) added`,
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

  async function toggleArchive() {
    try {
      const updated = await setMilkPartyArchived(party.id, !party.archived);
      toast.success(updated.archived ? "Party archived" : "Party active kar di gayi");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action fail ho gaya.");
    }
  }

  async function onDeleteParty() {
    await softDeleteMilkParty(party.id);
    toast.success("Party moved to Trash");
    void navigate({ to: "/doodh" });
  }

  async function onConfirmDeleteItem() {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === "entry") {
        await softDeleteMilkEntry(deleteTarget.record.id);
        toast.success("Milk entry moved to Trash");
      } else {
        await softDeleteMilkPayment(deleteTarget.record.id);
        toast.success("Milk payment moved to Trash");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Delete nahi ho saka.");
    } finally {
      setDeleteTarget(null);
    }
  }

  function buildShareMessage() {
    return buildMilkSummaryShareText({
      title: party.name,
      totalLitresIn: summary.totalLitresIn,
      totalAmountIn: summary.totalAmountIn,
      totalLitresOut: summary.totalLitresOut,
      totalAmountOut: summary.totalAmountOut,
      totalPaidToParty: summary.totalPaidToParty,
      totalReceivedFromParty: summary.totalReceivedFromParty,
      balance: summary.balance,
    });
  }

  return (
    <>
      <SubHeader
        title={party.name}
        subtitle={`Default ${party.defaultDailyLitres} L ${defDir} · ₹${party.defaultRatePerLitre}/L`}
        fallbackTo="/doodh"
      />

      <div className="space-y-4 px-4 py-4">
        <header className="rounded-3xl border border-border bg-surface p-4 shadow-card">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                {bal.label}
              </p>
              <p
                className={
                  "mt-0.5 font-display text-3xl font-black tracking-tight " +
                  (bal.status === "dena"
                    ? "text-primary"
                    : bal.status === "lena"
                      ? "text-olive"
                      : "text-ink")
                }
              >
                {formatINR(bal.absAmount)}
              </p>
              {party.phone ? (
                <p className="mt-1 text-xs text-ink-muted">📞 {party.phone}</p>
              ) : null}
            </div>
            {party.archived ? (
              <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-bold uppercase text-ink-muted">
                Archived
              </span>
            ) : null}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <StatTile
              label="Milk IN (Liya)"
              value={`${formatLitres(summary.totalLitresIn)} · ${formatINR(summary.totalAmountIn)}`}
            />
            <StatTile
              label="Milk OUT (Diya)"
              value={`${formatLitres(summary.totalLitresOut)} · ${formatINR(summary.totalAmountOut)}`}
            />
            <StatTile
              label="Paid to party"
              value={formatINR(summary.totalPaidToParty)}
            />
            <StatTile
              label="Received"
              value={formatINR(summary.totalReceivedFromParty)}
            />
          </div>
        </header>

        {!party.archived && party.defaultDailyLitres > 0 ? (
          <button
            type="button"
            onClick={() => void runQuickAdd()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-olive-soft px-4 py-3.5 text-sm font-bold text-olive shadow-card ring-1 ring-olive/30 active:scale-[0.99]"
          >
            <Zap className="h-4 w-4" />
            <span>
              Aaj ka default quantity add karo ({party.defaultDailyLitres} L {defDir} ·{" "}
              {formatINR(party.defaultDailyLitres * party.defaultRatePerLitre)})
            </span>
          </button>
        ) : null}

        <section className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setEntrySheet("new")}
            className="flex items-center justify-center gap-2 rounded-2xl bg-primary py-3 text-sm font-bold text-primary-foreground shadow-card"
          >
            <Milk className="h-4 w-4" /> + Milk Entry
          </button>
          <button
            type="button"
            onClick={() => setPaymentSheet("new")}
            className="flex items-center justify-center gap-2 rounded-2xl bg-olive py-3 text-sm font-bold text-primary-foreground shadow-card"
          >
            <Banknote className="h-4 w-4" /> + Payment
          </button>
        </section>

        <section className="grid grid-cols-5 gap-2">
          <ActionBtn
            icon={Phone}
            label="Call"
            onClick={() => dialNumber(party.phone)}
            disabled={!party.phone}
          />
          <ActionBtn
            icon={Share2}
            label="WhatsApp"
            onClick={() => openWhatsApp(party.phone, buildShareMessage())}
            disabled={!party.phone}
          />
          <ActionBtn
            icon={Share2}
            label="Share"
            onClick={() => void shareText(party.name, buildShareMessage())}
          />
          <ActionBtn
            icon={Pencil}
            label="Edit"
            onClick={() => setShowEditParty(true)}
          />
          <ActionBtn
            icon={party.archived ? ArchiveRestore : Archive}
            label={party.archived ? "Unarchive" : "Archive"}
            onClick={() => void toggleArchive()}
          />
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-foreground">
              Hisab Ledger
            </h2>
            <span className="text-xs text-muted-foreground">
              {items.length} {items.length === 1 ? "entry" : "entries"}
            </span>
          </div>

          {items.length === 0 ? (
            <div className="rounded-3xl bg-surface px-6 py-10 text-center shadow-card">
              <p className="text-sm font-medium text-ink-muted">
                Abhi koi entry ya payment nahi hai.
              </p>
            </div>
          ) : (
            <ol className="space-y-2.5">
              {items.map((item) => {
                const rb = describeMilkBalance(item.runningBalance);
                if (item.kind === "entry") {
                  const e = item.entry;
                  return (
                    <li
                      key={item.id}
                      className="rounded-2xl border border-border bg-surface p-3.5 shadow-card"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={
                                "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase " +
                                (e.direction === "IN"
                                  ? "bg-clay-soft text-primary"
                                  : "bg-olive-soft text-olive")
                              }
                            >
                              {e.direction === "IN" ? "IN · Liya" : "OUT · Diya"}
                            </span>
                            <span className="text-xs text-ink-muted">
                              {formatDate(e.entryDate)}
                            </span>
                          </div>
                          <p className="mt-1 font-display text-base font-bold text-ink">
                            {e.quantityLitres} L × ₹{e.ratePerLitre}/L
                          </p>
                          {e.notes ? (
                            <p className="text-xs text-ink-muted">{e.notes}</p>
                          ) : null}
                        </div>
                        <div className="text-right">
                          <p
                            className={
                              "font-display text-base font-extrabold " +
                              (e.direction === "OUT" ? "text-olive" : "text-primary")
                            }
                          >
                            {e.direction === "OUT" ? "+" : "−"}
                            {formatINR(e.amount)}
                          </p>
                          <p className="mt-0.5 text-[10px] font-bold text-ink-muted">
                            {rb.status === "clear"
                              ? "Clear ₹0"
                              : `${rb.status === "dena" ? "Dena" : "Lena"} ${formatINR(rb.absAmount)}`}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2.5 flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-9 rounded-xl px-3"
                          aria-label="Edit milk entry"
                          onClick={() => setEntrySheet(e)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-9 rounded-xl px-3 text-destructive"
                          aria-label="Delete milk entry"
                          onClick={() => setDeleteTarget({ kind: "entry", record: e })}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </Button>
                      </div>
                    </li>
                  );
                }

                const p = item.payment;
                return (
                  <li
                    key={item.id}
                    className="rounded-2xl border border-border bg-surface p-3.5 shadow-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase " +
                              (p.direction === "paid"
                                ? "bg-gold-soft text-gold"
                                : "bg-olive-soft text-olive")
                            }
                          >
                            {p.direction === "paid" ? (
                              <ArrowUpRight className="h-3 w-3" />
                            ) : (
                              <ArrowDownLeft className="h-3 w-3" />
                            )}
                            {p.direction === "paid"
                              ? "Paid to party"
                              : "Received from party"}
                          </span>
                          <span className="text-xs text-ink-muted">
                            {formatDate(p.occurredAt)}
                          </span>
                        </div>
                        {p.notes ? (
                          <p className="mt-1 text-xs text-ink-muted">{p.notes}</p>
                        ) : null}
                      </div>
                      <div className="text-right">
                        <p
                          className={
                            "font-display text-base font-extrabold " +
                            (p.direction === "paid" ? "text-primary" : "text-olive")
                          }
                        >
                          {p.direction === "paid" ? "+" : "−"}
                          {formatINR(p.amount)}
                        </p>
                        <p className="mt-0.5 text-[10px] font-bold text-ink-muted">
                          {rb.status === "clear"
                            ? "Clear ₹0"
                            : `${rb.status === "dena" ? "Dena" : "Lena"} ${formatINR(rb.absAmount)}`}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2.5 flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-xl px-3"
                        aria-label="Edit milk payment"
                        onClick={() => setPaymentSheet(p)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-xl px-3 text-destructive"
                        aria-label="Delete milk payment"
                        onClick={() => setDeleteTarget({ kind: "payment", record: p })}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <button
          type="button"
          onClick={() => setConfirmDeleteParty(true)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-destructive/40 bg-destructive/5 py-3 text-sm font-semibold text-destructive"
        >
          <Trash2 className="h-4 w-4" /> Delete Party
        </button>
      </div>

      {showEditParty ? (
        <MilkPartySheet
          initial={party}
          onClose={() => setShowEditParty(false)}
        />
      ) : null}

      {entrySheet ? (
        <MilkEntrySheet
          parties={data.allParties}
          fixedPartyId={party.id}
          initial={entrySheet === "new" ? undefined : entrySheet}
          onClose={() => setEntrySheet(null)}
        />
      ) : null}

      {paymentSheet ? (
        <MilkPaymentSheet
          parties={data.allParties}
          fixedPartyId={party.id}
          initial={paymentSheet === "new" ? undefined : paymentSheet}
          onClose={() => setPaymentSheet(null)}
        />
      ) : null}

      <DuplicateQuickAddDialog
        party={dupPrompt ? party : null}
        existing={dupPrompt?.existing ?? null}
        direction={dupPrompt?.direction ?? defDir}
        onCancel={() => setDupPrompt(null)}
        onConfirm={() => {
          setDupPrompt(null);
          void runQuickAdd(true);
        }}
      />

      <AlertDialog
        open={confirmDeleteParty}
        onOpenChange={setConfirmDeleteParty}
      >
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Move milk party to Trash?</AlertDialogTitle>
            <AlertDialogDescription>
              {party.name} will be hidden from Doodh Hisab. You can restore this party later from More → Trash.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void onDeleteParty()}
            >
              Move to Trash
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleteTarget?.kind === "entry"
                ? "Move milk entry to Trash?"
                : "Move milk payment to Trash?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              This record will be removed from the ledger and balance will recalculate. You can restore it later from More → Trash.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void onConfirmDeleteItem()}
            >
              Move to Trash
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-background px-3 py-2.5 ring-1 ring-border/50">
      <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
        {label}
      </p>
      <p className="mt-0.5 font-display text-sm font-extrabold text-ink">{value}</p>
    </div>
  );
}

function ActionBtn({
  icon: Icon,
  label,
  onClick,
  disabled,
}: {
  icon: typeof Phone;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex flex-col items-center gap-1 rounded-2xl border border-input bg-surface px-1 py-2.5 text-[11px] font-semibold text-foreground disabled:opacity-45"
    >
      <Icon className="h-4 w-4" />
      <span>{label}</span>
    </button>
  );
}
