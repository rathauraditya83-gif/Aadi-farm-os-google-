import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Archive,
  Banknote,
  Calendar,
  Pencil,
  Phone,
  Plus,
  Trash2,
  UserCheck,
  Wallet,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AttendanceEntrySheet,
  WorkerFormSheet,
  WorkerPaymentSheet,
} from "@/components/labour/LabourDialogs";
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
import type { Attendance, WorkerPayment, WorkerPaymentType } from "@/lib/db/types";
import { formatDate, formatINR } from "@/lib/format";
import { buildLedger } from "@/lib/ledger";
import { getCurrentMonthKey } from "@/lib/milk-ledger";
import {
  buildWorkerLedger,
  buildWorkerMonthSummary,
  collectWorkTypeSuggestions,
  computeLinkedFarmerNet,
  describeWorkerBalance,
  resolveAttendanceFields,
  restoreAttendance,
  restoreWorkerPayment,
  setAttendancePaid,
  siteTypeLabel,
  softDeleteAttendance,
  softDeleteWorker,
  softDeleteWorkerPayment,
} from "@/lib/services/labour";
import { dialNumber } from "@/lib/sharing";

export const Route = createFileRoute("/_app/labour/$workerId")({
  head: () => ({ meta: [{ title: "Majdoor Hisab — Aadi FarmOS" }] }),
  component: WorkerDetailPage,
});

function WorkerDetailPage() {
  const { workerId } = Route.useParams();
  const navigate = useNavigate();

  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
  const [showAllMonths, setShowAllMonths] = useState(false);
  const [showEditWorker, setShowEditWorker] = useState(false);
  const [entrySheet, setEntrySheet] = useState<Attendance | "new" | null>(null);
  const [paymentSheet, setPaymentSheet] = useState<
    | { mode: "new"; defaultType: WorkerPaymentType }
    | { mode: "edit"; initial: WorkerPayment }
    | null
  >(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Attendance | null>(null);
  const [deletePaymentTarget, setDeletePaymentTarget] =
    useState<WorkerPayment | null>(null);
  const [historyTab, setHistoryTab] = useState<"hazri" | "payments" | "ledger">(
    "hazri",
  );

  const data = useLiveQuery(async () => {
    const db = getDb();
    const [
      worker,
      entries,
      workerPayments,
      allAttendance,
      villages,
      farmers,
    ] = await Promise.all([
      db.workers.get(workerId),
      db.attendance
        .where("workerId")
        .equals(workerId)
        .filter((a) => a.deletedAt === null)
        .toArray(),
      db.workerPayments
        .where("workerId")
        .equals(workerId)
        .filter((p) => p.deletedAt === null)
        .toArray(),
      db.attendance.filter((a) => a.deletedAt === null).toArray(),
      db.villages.filter((v) => v.deletedAt === null).toArray(),
      db.farmers.filter((f) => f.deletedAt === null).toArray(),
    ]);
    if (!worker || worker.deletedAt !== null) {
      return {
        worker: null,
        entries: [],
        workerPayments: [],
        allAttendance,
        villages,
        farmers,
        linkedFarmerIrrigations: [],
        linkedFarmerPayments: [],
      };
    }

    const linkedFarmer = worker.linkedFarmerId
      ? farmers.find((f) => f.id === worker.linkedFarmerId)
      : undefined;

    const [linkedFarmerIrrigations, linkedFarmerPayments] = linkedFarmer
      ? await Promise.all([
          db.irrigations
            .where("farmerId")
            .equals(linkedFarmer.id)
            .filter((r) => r.deletedAt === null)
            .toArray(),
          db.payments
            .where("farmerId")
            .equals(linkedFarmer.id)
            .filter((p) => p.deletedAt === null)
            .toArray(),
        ])
      : [[], []];

    return {
      worker,
      entries,
      workerPayments,
      allAttendance,
      villages,
      farmers,
      linkedFarmerIrrigations,
      linkedFarmerPayments,
    };
  }, [workerId]);

  const summary = useMemo(() => {
    if (!data?.worker) return null;
    return buildWorkerMonthSummary(
      data.worker,
      data.entries,
      showAllMonths ? null : monthKey,
    );
  }, [data, monthKey, showAllMonths]);

  const ledger = useMemo(() => {
    if (!data?.worker) return null;
    return buildWorkerLedger(data.worker, data.entries, data.workerPayments);
  }, [data]);

  const sortedPayments = useMemo(() => {
    if (!data?.workerPayments) return [];
    return [...data.workerPayments].sort(
      (a, b) =>
        b.date - a.date ||
        b.createdAt - a.createdAt ||
        b.id.localeCompare(a.id),
    );
  }, [data?.workerPayments]);

  const workSuggestions = useMemo(
    () => collectWorkTypeSuggestions(data?.allAttendance ?? []),
    [data?.allAttendance],
  );

  if (data === undefined) {
    return (
      <>
        <SubHeader title="Majdoor Detail" fallbackTo="/labour" />
        <p className="px-4 py-8 text-center text-sm text-ink-muted">Loading…</p>
      </>
    );
  }

  if (!data.worker || !summary || !ledger) {
    void navigate({ to: "/labour" });
    return null;
  }

  const worker = data.worker;
  const village = worker.villageId
    ? data.villages.find((v) => v.id === worker.villageId)
    : undefined;
  const linkedFarmer = worker.linkedFarmerId
    ? data.farmers.find((f) => f.id === worker.linkedFarmerId)
    : undefined;

  const balanceInfo = describeWorkerBalance(ledger.summary.balance);

  const linkedFarmerLedger = linkedFarmer
    ? buildLedger(
        linkedFarmer,
        data.linkedFarmerIrrigations,
        data.linkedFarmerPayments,
      )
    : null;
  const linkedNet = linkedFarmerLedger
    ? computeLinkedFarmerNet(
        ledger.summary.balance,
        linkedFarmerLedger.summary.currentDue,
      )
    : null;

  async function onConfirmArchive() {
    try {
      await softDeleteWorker(worker.id);
      toast.success(`Majdoor "${worker.name}" Trash mein move kiya gaya`);
      void navigate({ to: "/labour" });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Archive nahi ho saka.",
      );
    }
  }

  async function onConfirmDeleteEntry() {
    if (!deleteTarget) return;
    try {
      const deleted = await softDeleteAttendance(deleteTarget.id);
      toast.success("Hazri Trash mein bheji gayi", {
        action: {
          label: "Undo",
          onClick: () => {
            void restoreAttendance(deleted.id).then(() => {
              toast.success("Hazri restore ho gayi");
            });
          },
        },
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Delete nahi ho saka.",
      );
    } finally {
      setDeleteTarget(null);
    }
  }

  async function onConfirmDeletePayment() {
    if (!deletePaymentTarget) return;
    try {
      const deleted = await softDeleteWorkerPayment(deletePaymentTarget.id);
      toast.success(
        deleted.type === "advance"
          ? "Peshgi Trash mein bheji gayi"
          : "Payment Trash mein bheja gaya",
        {
          action: {
            label: "Undo",
            onClick: () => {
              void restoreWorkerPayment(deleted.id).then(() => {
                toast.success("Entry restore ho gayi");
              });
            },
          },
        },
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Delete nahi ho saka.",
      );
    } finally {
      setDeletePaymentTarget(null);
    }
  }

  return (
    <>
      <SubHeader
        title={worker.name}
        subtitle={`${formatINR(worker.defaultWage)} / ${worker.wageType === "hourly" ? "hr" : worker.wageType === "contract" ? "job" : "din"}${village ? ` · ${village.name}` : ""}`}
        fallbackTo="/labour"
      />

      <div className="space-y-4 px-4 py-4 pb-8">
        {/* Lifetime Worker Ledger Card */}
        <section
          aria-label="Worker wages ledger"
          className="rounded-3xl bg-gradient-hero p-5 text-primary-foreground shadow-card"
        >
          <p className="text-[10px] font-bold uppercase tracking-widest opacity-85">
            {balanceInfo.label}
          </p>
          <p className="mt-1 font-display text-3xl font-black tracking-tight">
            {formatINR(balanceInfo.amount)}
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white/15 p-2.5 ring-1 ring-white/20">
              <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                Total Earned
              </p>
              <p className="mt-0.5 font-display text-base font-extrabold">
                {formatINR(ledger.summary.totalEarned)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 p-2.5 ring-1 ring-white/20">
              <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                Peshgi (Adv)
              </p>
              <p className="mt-0.5 font-display text-base font-extrabold">
                {formatINR(ledger.summary.totalAdvances)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 p-2.5 ring-1 ring-white/20">
              <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                Payments
              </p>
              <p className="mt-0.5 font-display text-base font-extrabold">
                {formatINR(ledger.summary.totalPayments)}
              </p>
            </div>
          </div>
        </section>

        {/* Linked Farmer Read-Only Net View */}
        {linkedFarmer && linkedFarmerLedger && linkedNet ? (
          <section
            aria-label="Linked farmer net balance"
            className="rounded-3xl border border-gold/40 bg-surface p-4 shadow-card"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gold-soft text-gold">
                  <UserCheck className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                    Linked Farmer · Read-only Net
                  </p>
                  <Link
                    to="/farmers/$id"
                    params={{ id: linkedFarmer.id }}
                    className="font-display text-sm font-extrabold text-primary underline-offset-2 hover:underline"
                  >
                    {linkedFarmer.name} →
                  </Link>
                </div>
              </div>
              <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-[10px] font-bold text-gold">
                Read-only
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-background p-2.5 ring-1 ring-border/60">
                <p className="text-[10px] font-bold uppercase text-ink-muted">
                  Labour Balance
                </p>
                <p className="mt-0.5 font-display text-sm font-extrabold text-ink">
                  {formatINR(balanceInfo.amount)}
                </p>
                <p className="text-[10px] font-semibold text-ink-muted">
                  {balanceInfo.label}
                </p>
              </div>
              <div className="rounded-2xl bg-background p-2.5 ring-1 ring-border/60">
                <p className="text-[10px] font-bold uppercase text-ink-muted">
                  Farmer Irrigation
                </p>
                <p className="mt-0.5 font-display text-sm font-extrabold text-ink">
                  {formatINR(Math.abs(linkedFarmerLedger.summary.currentDue))}
                </p>
                <p className="text-[10px] font-semibold text-ink-muted">
                  {linkedFarmerLedger.summary.currentDue > 0
                    ? "Kisan se lena hai"
                    : linkedFarmerLedger.summary.currentDue < 0
                      ? "Kisan advance jama"
                      : "Hisab clear hai"}
                </p>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between rounded-2xl bg-gold-soft/50 px-3 py-2">
              <span className="text-xs font-bold text-ink">{linkedNet.label}</span>
              <span className="font-display text-base font-black text-primary">
                {formatINR(linkedNet.amount)}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-ink-muted">
              Sirf dekhne ke liye — farmer irrigation ledger mein koi auto entry nahi hoti.
            </p>
          </section>
        ) : null}

        {(worker.skill || worker.phone) && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-surface p-3 shadow-card ring-1 ring-border/40">
            {worker.skill ? (
              <span className="rounded-full bg-olive-soft px-3 py-1 text-xs font-bold text-olive">
                Skill: {worker.skill}
              </span>
            ) : null}
            {worker.phone ? (
              <button
                type="button"
                onClick={() => dialNumber(worker.phone)}
                className="inline-flex items-center gap-1 rounded-full bg-background px-3 py-1 text-xs font-bold text-ink ring-1 ring-border"
              >
                <Phone className="h-3 w-3" /> {worker.phone}
              </button>
            ) : null}
          </div>
        )}

        {/* Quick Action Buttons */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setEntrySheet("new")}
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl bg-primary px-3 text-xs font-bold text-primary-foreground shadow-card"
          >
            <Plus className="h-4 w-4" /> Hazri Entry
          </button>
          <button
            type="button"
            onClick={() =>
              setPaymentSheet({ mode: "new", defaultType: "advance" })
            }
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl bg-gold px-3 text-xs font-bold text-primary-foreground shadow-card"
          >
            <Banknote className="h-4 w-4" /> + Peshgi / Payment
          </button>
          <button
            type="button"
            onClick={() => setShowEditWorker(true)}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-surface px-3 text-xs font-bold text-ink shadow-card ring-1 ring-border"
          >
            <Pencil className="h-4 w-4" /> Edit Majdoor
          </button>
          <button
            type="button"
            onClick={() => setConfirmArchive(true)}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-destructive/40 bg-destructive/5 px-3 text-xs font-bold text-destructive"
          >
            <Archive className="h-4 w-4" /> Archive
          </button>
        </div>

        {/* Chosen Month Selector & Breakdown */}
        <div className="space-y-2 rounded-3xl bg-surface p-4 shadow-card ring-1 ring-border/40">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-2xl bg-background px-3 py-2 ring-1 ring-border">
              <Calendar className="h-4 w-4 text-ink-muted" />
              <input
                type="month"
                value={monthKey}
                disabled={showAllMonths}
                onChange={(e) => {
                  setShowAllMonths(false);
                  setMonthKey(e.target.value);
                }}
                className="w-full bg-transparent text-sm font-semibold text-ink outline-none disabled:opacity-50"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAllMonths((v) => !v)}
              className={
                "min-h-[40px] rounded-2xl px-4 text-xs font-bold ring-1 " +
                (showAllMonths
                  ? "bg-gradient-ink text-primary-foreground ring-transparent"
                  : "bg-background text-ink ring-border")
              }
            >
              {showAllMonths ? "All Time" : "Sirf is mahine"}
            </button>
          </div>
          <div className="flex items-center justify-between pt-1 text-xs">
            <span className="font-semibold text-ink-muted">
              {summary.monthLabel}: {summary.totalDays} din
            </span>
            <span className="font-display text-sm font-extrabold text-primary">
              Kamai: {formatINR(summary.totalEarned)}
            </span>
          </div>
        </div>

        {/* Section Tabs: Hazri | Peshgi & Payments | Ledger Timeline */}
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-surface p-1 ring-1 ring-border">
          {(
            [
              ["hazri", `Hazri (${summary.entries.length})`],
              ["payments", `Peshgi/Pay (${sortedPayments.length})`],
              ["ledger", `Ledger (${ledger.entries.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setHistoryTab(key)}
              className={
                "min-h-[40px] rounded-xl px-2 text-xs font-bold transition-all " +
                (historyTab === key
                  ? "bg-primary text-primary-foreground shadow-card"
                  : "text-ink-muted")
              }
            >
              {label}
            </button>
          ))}
        </div>

        {/* Tab 1: Hazri History */}
        {historyTab === "hazri" ? (
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-display text-base font-extrabold text-ink">
                Hazri History ({summary.entries.length})
              </h2>
              <span className="text-xs text-ink-muted">{summary.monthLabel}</span>
            </div>

            {summary.entries.length === 0 ? (
              <div className="rounded-3xl bg-surface p-8 text-center shadow-card">
                <p className="text-sm text-ink-muted">
                  {showAllMonths
                    ? "Abhi koi hazri entry darj nahi hai."
                    : `${summary.monthLabel} mein koi hazri nahi hai.`}
                </p>
              </div>
            ) : (
              <ol className="space-y-2.5">
                {summary.entries.map((entry) => {
                  const res = resolveAttendanceFields(entry, worker);
                  const site = siteTypeLabel(res.siteType);
                  return (
                    <li
                      key={entry.id}
                      className="rounded-2xl border border-border bg-surface p-3.5 shadow-card"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-ink">
                              {formatDate(entry.date)}
                            </span>
                            {site ? (
                              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-ink">
                                {site}
                              </span>
                            ) : null}
                            <span
                              className={
                                "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase " +
                                (entry.status === "absent"
                                  ? "bg-clay-soft text-primary"
                                  : entry.status === "half"
                                    ? "bg-gold-soft text-gold"
                                    : "bg-olive-soft text-olive")
                              }
                            >
                              {entry.status === "absent"
                                ? "Absent (0)"
                                : res.payType === "piece" &&
                                    res.quantity !== undefined
                                  ? `Piece ${res.quantity} × ${formatINR(res.rateSnapshot)}`
                                  : res.dayFraction === 0.5
                                    ? "Aadha din (0.5)"
                                    : `${res.dayFraction} din`}
                            </span>
                          </div>
                          {res.workType ? (
                            <p className="mt-1 font-display text-sm font-bold text-ink">
                              Kaam: {res.workType}
                            </p>
                          ) : null}
                          <p className="mt-0.5 text-xs text-ink-muted">
                            Rate snapshot: {formatINR(res.rateSnapshot)}
                            {res.notes ? ` · ${res.notes}` : ""}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-display text-lg font-extrabold text-primary">
                            {formatINR(res.wageAmount)}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              void setAttendancePaid(entry.id, !entry.paid).then(
                                () =>
                                  toast.success(
                                    !entry.paid
                                      ? "Paid mark hua"
                                      : "Pending mark hua",
                                  ),
                              )
                            }
                            className={
                              "mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold " +
                              (entry.paid
                                ? "bg-olive-soft text-olive"
                                : "bg-gold-soft text-gold")
                            }
                          >
                            {entry.paid ? "Paid" : "Baaki"}
                          </button>
                        </div>
                      </div>

                      <div className="mt-2.5 flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-9 rounded-xl px-3"
                          aria-label="Edit hazri entry"
                          onClick={() => setEntrySheet(entry)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-9 rounded-xl px-3 text-destructive"
                          aria-label="Delete hazri entry"
                          onClick={() => setDeleteTarget(entry)}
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
        ) : null}

        {/* Tab 2: Peshgi & Payments */}
        {historyTab === "payments" ? (
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-extrabold text-ink">
                Peshgi & Payments ({sortedPayments.length})
              </h2>
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-9 rounded-xl px-2.5 text-xs"
                  onClick={() =>
                    setPaymentSheet({ mode: "new", defaultType: "advance" })
                  }
                >
                  + Peshgi
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-9 rounded-xl px-2.5 text-xs"
                  onClick={() =>
                    setPaymentSheet({ mode: "new", defaultType: "payment" })
                  }
                >
                  + Payment
                </Button>
              </div>
            </div>

            {sortedPayments.length === 0 ? (
              <div className="rounded-3xl bg-surface p-8 text-center shadow-card">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gold-soft text-gold">
                  <Wallet className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm text-ink-muted">
                  Abhi koi peshgi (advance) ya payment darj nahi hai.
                </p>
              </div>
            ) : (
              <ol className="space-y-2.5">
                {sortedPayments.map((p) => (
                  <li
                    key={p.id}
                    className="rounded-2xl border border-border bg-surface p-3.5 shadow-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-ink">
                            {formatDate(p.date)}
                          </span>
                          <span
                            className={
                              "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase " +
                              (p.type === "advance"
                                ? "bg-gold-soft text-gold"
                                : "bg-olive-soft text-olive")
                            }
                          >
                            {p.type === "advance"
                              ? "Peshgi (Advance)"
                              : "Payment"}
                          </span>
                        </div>
                        {p.note ? (
                          <p className="mt-1 text-xs text-ink-muted">{p.note}</p>
                        ) : null}
                      </div>
                      <p className="font-display text-lg font-extrabold text-primary">
                        {formatINR(p.amount)}
                      </p>
                    </div>
                    <div className="mt-2.5 flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-xl px-3"
                        aria-label="Edit worker payment"
                        onClick={() =>
                          setPaymentSheet({ mode: "edit", initial: p })
                        }
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-xl px-3 text-destructive"
                        aria-label="Delete worker payment"
                        onClick={() => setDeletePaymentTarget(p)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </Button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ) : null}

        {/* Tab 3: Full Chronological Wage Ledger */}
        {historyTab === "ledger" ? (
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-display text-base font-extrabold text-ink">
                Wage Ledger ({ledger.entries.length})
              </h2>
              <span className="text-xs text-ink-muted">Running Balance</span>
            </div>

            {ledger.entries.length === 0 ? (
              <div className="rounded-3xl bg-surface p-8 text-center shadow-card">
                <p className="text-sm text-ink-muted">
                  Abhi ledger mein koi entry nahi hai.
                </p>
              </div>
            ) : (
              <ol className="space-y-2">
                {ledger.entries.map((row) => {
                  const rowBal = describeWorkerBalance(row.runningBalance);
                  return (
                    <li
                      key={row.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-3.5 shadow-card"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-ink">
                            {formatDate(row.occurredAt)}
                          </span>
                          <span
                            className={
                              "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase " +
                              (row.kind === "earned"
                                ? "bg-olive-soft text-olive"
                                : row.kind === "advance"
                                  ? "bg-gold-soft text-gold"
                                  : "bg-clay-soft text-primary")
                            }
                          >
                            {row.label}
                          </span>
                        </div>
                        {row.subtitle ? (
                          <p className="mt-0.5 truncate text-xs text-ink-muted">
                            {row.subtitle}
                          </p>
                        ) : null}
                      </div>
                      <div className="shrink-0 text-right">
                        <p
                          className={
                            "font-display text-base font-extrabold " +
                            (row.delta >= 0 ? "text-olive" : "text-primary")
                          }
                        >
                          {row.delta >= 0 ? "+" : "-"}
                          {formatINR(Math.abs(row.delta))}
                        </p>
                        <p className="text-[11px] font-semibold text-ink-muted">
                          Bal: {formatINR(rowBal.amount)}{" "}
                          {row.runningBalance > 0
                            ? "dena"
                            : row.runningBalance < 0
                              ? "lena"
                              : ""}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        ) : null}
      </div>

      {showEditWorker ? (
        <WorkerFormSheet
          initial={worker}
          villages={data.villages}
          farmers={data.farmers}
          onClose={() => setShowEditWorker(false)}
        />
      ) : null}

      {entrySheet ? (
        <AttendanceEntrySheet
          workers={[worker]}
          workSuggestions={workSuggestions}
          fixedWorkerId={worker.id}
          initial={entrySheet === "new" ? undefined : entrySheet}
          onClose={() => setEntrySheet(null)}
        />
      ) : null}

      {paymentSheet ? (
        <WorkerPaymentSheet
          worker={worker}
          defaultType={
            paymentSheet.mode === "new" ? paymentSheet.defaultType : undefined
          }
          initial={paymentSheet.mode === "edit" ? paymentSheet.initial : undefined}
          onClose={() => setPaymentSheet(null)}
        />
      ) : null}

      <AlertDialog open={confirmArchive} onOpenChange={setConfirmArchive}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Archive worker to Trash?</AlertDialogTitle>
            <AlertDialogDescription>
              {worker.name} active majdoor list se hat jayenge (hard delete nahi
              hoga). Aap unhe kabhi bhi More → Trash se wapas restore kar sakte
              hain.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void onConfirmArchive()}
            >
              Archive to Trash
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
            <AlertDialogTitle>Move hazri to Trash?</AlertDialogTitle>
            <AlertDialogDescription>
              Yeh hazri entry kamai aur ledger se hat kar More → Trash mein
              chali jayegi. Aap ise original ID ke saath restore kar sakte hain.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void onConfirmDeleteEntry()}
            >
              Move to Trash
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!deletePaymentTarget}
        onOpenChange={(open) => {
          if (!open) setDeletePaymentTarget(null);
        }}
      >
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Move {deletePaymentTarget?.type === "advance" ? "peshgi" : "payment"} to Trash?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Yeh entry worker ledger aur hisab se hat kar More → Trash mein
              chali jayegi. Aap ise original ID ke saath restore kar sakte hain.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void onConfirmDeletePayment()}
            >
              Move to Trash
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
