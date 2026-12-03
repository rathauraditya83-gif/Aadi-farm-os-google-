import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Calendar,
  CheckCircle2,
  ChevronRight,
  Circle,
  HardHat,
  MinusCircle,
  Pencil,
  Plus,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AttendanceEntrySheet,
  WorkerFormSheet,
} from "@/components/labour/LabourDialogs";
import { AppHeader } from "@/components/layout/AppHeader";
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
import type {
  Attendance,
  AttendanceStatus,
  Farmer,
  Village,
  Worker,
  WorkerPayment,
} from "@/lib/db/types";
import {
  formatINR,
  fromDateInputValue,
  toDateInputValue,
} from "@/lib/format";
import {
  buildWorkerLedger,
  collectWorkTypeSuggestions,
  describeWorkerBalance,
  resolveAttendanceFields,
  restoreAttendance,
  roundWageAmount,
  setAttendancePaid,
  siteTypeLabel,
  softDeleteAttendance,
  toggleQuickAttendance,
} from "@/lib/services/labour";

export const Route = createFileRoute("/_app/labour/")({
  head: () => ({
    meta: [
      { title: "Labour & Hazri — Aadi FarmOS" },
      { name: "description", content: "Majdoor, rozana hazri aur wages hisab." },
    ],
  }),
  component: LabourPage,
});

function LabourPage() {
  const [date, setDate] = useState(toDateInputValue(Date.now()));
  const [workerSheet, setWorkerSheet] = useState<Worker | "new" | null>(null);
  const [entrySheet, setEntrySheet] = useState<{
    workerId?: string;
    initial?: Attendance;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Attendance | null>(null);

  const dateTs = fromDateInputValue(date);

  const dbData = useLiveQuery(async () => {
    const db = getDb();
    const [workers, dayAttendance, allAttendance, allWorkerPayments, villages, farmers] =
      await Promise.all([
        db.workers.filter((w) => w.deletedAt === null).toArray(),
        db.attendance
          .where("date")
          .equals(dateTs)
          .filter((a) => a.deletedAt === null)
          .toArray(),
        db.attendance.filter((a) => a.deletedAt === null).toArray(),
        db.workerPayments.filter((p) => p.deletedAt === null).toArray(),
        db.villages.filter((v) => v.deletedAt === null).toArray(),
        db.farmers.filter((f) => f.deletedAt === null).toArray(),
      ]);
    workers.sort((a, b) => a.name.localeCompare(b.name));
    villages.sort((a, b) => a.name.localeCompare(b.name));
    farmers.sort((a, b) => a.name.localeCompare(b.name));
    return {
      workers,
      dayAttendance,
      allAttendance,
      allWorkerPayments,
      villages,
      farmers,
    };
  }, [dateTs]);

  const computed = useMemo(() => {
    if (!dbData) return null;
    const workerMap = new Map<string, Worker>(
      dbData.workers.map((w) => [w.id, w]),
    );
    const villageMap = new Map<string, Village>(
      dbData.villages.map((v) => [v.id, v]),
    );
    const farmerMap = new Map<string, Farmer>(
      dbData.farmers.map((f) => [f.id, f]),
    );

    const activeWorkerIds = new Set(dbData.workers.map((w) => w.id));
    const attendanceByWorker = new Map<string, Attendance[]>();
    for (const a of dbData.allAttendance) {
      if (!activeWorkerIds.has(a.workerId)) continue;
      const list = attendanceByWorker.get(a.workerId) ?? [];
      list.push(a);
      attendanceByWorker.set(a.workerId, list);
    }
    const paymentsByWorker = new Map<string, WorkerPayment[]>();
    for (const p of dbData.allWorkerPayments) {
      if (!activeWorkerIds.has(p.workerId)) continue;
      const list = paymentsByWorker.get(p.workerId) ?? [];
      list.push(p);
      paymentsByWorker.set(p.workerId, list);
    }

    let earned = 0;
    let pending = 0;
    const balanceByWorker = new Map<string, number>();
    for (const w of dbData.workers) {
      const { summary } = buildWorkerLedger(
        w,
        attendanceByWorker.get(w.id) ?? [],
        paymentsByWorker.get(w.id) ?? [],
      );
      earned = roundWageAmount(earned + summary.totalEarned);
      if (summary.balance > 0) {
        pending = roundWageAmount(pending + summary.balance);
      }
      balanceByWorker.set(w.id, summary.balance);
    }

    const dayEntriesByWorker = new Map<string, Attendance[]>();
    let dayTotalDays = 0;
    let dayTotalWage = 0;
    let dayEntryCount = 0;
    for (const a of dbData.dayAttendance) {
      if (!activeWorkerIds.has(a.workerId)) continue;
      const list = dayEntriesByWorker.get(a.workerId) ?? [];
      list.push(a);
      dayEntriesByWorker.set(a.workerId, list);
      const res = resolveAttendanceFields(a, workerMap.get(a.workerId));
      dayTotalDays = Math.round((dayTotalDays + res.dayFraction) * 100) / 100;
      dayTotalWage = roundWageAmount(dayTotalWage + res.wageAmount);
      dayEntryCount += 1;
    }

    for (const list of dayEntriesByWorker.values()) {
      list.sort(
        (a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id),
      );
    }

    const workSuggestions = collectWorkTypeSuggestions(dbData.allAttendance);

    return {
      workerMap,
      villageMap,
      farmerMap,
      earned,
      pending,
      balanceByWorker,
      dayEntriesByWorker,
      dayTotalDays,
      dayTotalWage,
      dayEntryCount,
      workSuggestions,
    };
  }, [dbData]);

  async function onQuickMark(
    worker: Worker,
    targetStatus: AttendanceStatus,
    existingPrimary?: Attendance,
  ) {
    try {
      const result = await toggleQuickAttendance(
        worker,
        dateTs,
        targetStatus,
        existingPrimary,
      );
      if (result.action === "softDeleted") {
        toast.success("Hazri Trash mein bheji gayi", {
          action: {
            label: "Undo",
            onClick: () => {
              void restoreAttendance(result.record.id).then(() => {
                toast.success("Hazri wapas restore ho gayi");
              });
            },
          },
        });
      } else if (result.action === "updated") {
        toast.success(
          targetStatus === "absent"
            ? `${worker.name}: Absent save hua`
            : `${worker.name}: Hazri update hui (${formatINR(result.record.amount)})`,
        );
      } else {
        toast.success(
          targetStatus === "absent"
            ? `${worker.name}: Absent darj`
            : `${worker.name}: Hazri darj (${formatINR(result.record.amount)})`,
        );
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Hazri save nahi ho saki.",
      );
    }
  }

  async function onConfirmSoftDelete() {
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

  const workers = dbData?.workers ?? [];

  return (
    <>
      <AppHeader title="Labour & Hazri" subtitle="Majdoor aur rozana hazri" />

      <section className="mx-4 rounded-3xl bg-gradient-hero p-5 text-primary-foreground shadow-card">
        <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
          Total kamai (Lifetime)
        </p>
        <p className="mt-1 font-display text-3xl font-black tracking-tight">
          {formatINR(computed?.earned ?? 0)}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20 backdrop-blur">
            <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
              Baaki Salary (Pending)
            </p>
            <p className="mt-0.5 font-display text-lg font-extrabold">
              {formatINR(computed?.pending ?? 0)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20 backdrop-blur">
            <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
              Active Majdoor
            </p>
            <p className="mt-0.5 font-display text-lg font-extrabold">
              {workers.length}
            </p>
          </div>
        </div>
      </section>

      <div className="mt-4 grid grid-cols-3 gap-2 px-4">
        <Link
          to="/labour/group"
          className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl bg-primary px-2 py-2.5 text-xs font-bold text-primary-foreground shadow-card active:scale-95"
        >
          <Users className="h-5 w-5" />
          <span>Group Hazri</span>
        </Link>
        <button
          type="button"
          disabled={workers.length === 0}
          onClick={() => setEntrySheet({})}
          className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl bg-surface px-2 py-2.5 text-xs font-bold text-olive shadow-card ring-1 ring-border/50 disabled:opacity-50"
        >
          <Plus className="h-5 w-5" />
          <span>+ Hazri Entry</span>
        </button>
        <button
          type="button"
          onClick={() => setWorkerSheet("new")}
          className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl bg-surface px-2 py-2.5 text-xs font-bold text-primary shadow-card ring-1 ring-border/50"
        >
          <HardHat className="h-5 w-5" />
          <span>+ Majdoor</span>
        </button>
      </div>

      <div className="mt-4 space-y-2 px-4">
        <div className="flex items-center gap-2 rounded-[24px] bg-surface px-4 py-3 shadow-card">
          <Calendar className="h-5 w-5 text-ink-muted" />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full bg-transparent text-base font-medium text-ink outline-none"
          />
        </div>
        {computed && computed.dayEntryCount > 0 ? (
          <p className="px-2 text-xs font-semibold text-ink-muted">
            Is tarikh ki hazri: {computed.dayEntryCount} entries ·{" "}
            {computed.dayTotalDays} din · {formatINR(computed.dayTotalWage)}
          </p>
        ) : null}
      </div>

      <div className="mt-4 px-4 pb-6">
        {!dbData ? (
          <p className="py-8 text-center text-sm text-ink-muted">Loading…</p>
        ) : workers.length === 0 ? (
          <div className="rounded-3xl bg-surface p-8 text-center shadow-card">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-gold text-primary-foreground shadow-card">
              <HardHat className="h-7 w-7" />
            </div>
            <p className="mt-4 font-display text-lg font-extrabold text-ink">
              Abhi koi majdoor nahi hai
            </p>
            <p className="mt-1 text-sm text-ink-muted">
              Majdoor jodein, phir rozana hazri aur hisab darj karein.
            </p>
            <button
              type="button"
              onClick={() => setWorkerSheet("new")}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-gradient-ink px-5 py-3 text-sm font-bold text-primary-foreground active:scale-95"
            >
              <Plus className="h-4 w-4" /> Pehla majdoor jodein
            </button>
          </div>
        ) : (
          <ul className="space-y-3">
            {workers.map((w) => {
              const entries = computed?.dayEntriesByWorker.get(w.id) ?? [];
              const village = w.villageId
                ? computed?.villageMap.get(w.villageId)
                : undefined;
              const linkedFarmer = w.linkedFarmerId
                ? computed?.farmerMap.get(w.linkedFarmerId)
                : undefined;
              const balance = computed?.balanceByWorker.get(w.id) ?? 0;
              return (
                <WorkerDayCard
                  key={w.id}
                  worker={w}
                  balance={balance}
                  villageName={village?.name}
                  linkedFarmerName={linkedFarmer?.name}
                  entries={entries}
                  onEditWorker={() => setWorkerSheet(w)}
                  onQuickMark={(status) =>
                    void onQuickMark(
                      w,
                      status,
                      entries[entries.length - 1],
                    )
                  }
                  onAddSiteEntry={() => setEntrySheet({ workerId: w.id })}
                  onEditEntry={(entry) =>
                    setEntrySheet({ workerId: w.id, initial: entry })
                  }
                  onDeleteEntry={(entry) => setDeleteTarget(entry)}
                  onTogglePaid={(entry) =>
                    void setAttendancePaid(entry.id, !entry.paid).then(() =>
                      toast.success(
                        !entry.paid ? "Paid mark hua" : "Pending mark hua",
                      ),
                    )
                  }
                />
              );
            })}
          </ul>
        )}
      </div>

      {workerSheet && dbData ? (
        <WorkerFormSheet
          initial={workerSheet === "new" ? undefined : workerSheet}
          villages={dbData.villages}
          farmers={dbData.farmers}
          onClose={() => setWorkerSheet(null)}
        />
      ) : null}

      {entrySheet && dbData ? (
        <AttendanceEntrySheet
          workers={dbData.workers}
          workSuggestions={computed?.workSuggestions ?? []}
          fixedWorkerId={entrySheet.workerId}
          defaultDateTs={dateTs}
          initial={entrySheet.initial}
          onClose={() => setEntrySheet(null)}
        />
      ) : null}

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
              Yeh hazri entry list aur kamai se hat kar More → Trash mein chali
              jayegi. Aap ise kabhi bhi wapas restore kar sakte hain.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void onConfirmSoftDelete()}
            >
              Move to Trash
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function WorkerDayCard({
  worker,
  balance,
  villageName,
  linkedFarmerName,
  entries,
  onEditWorker,
  onQuickMark,
  onAddSiteEntry,
  onEditEntry,
  onDeleteEntry,
  onTogglePaid,
}: {
  worker: Worker;
  balance: number;
  villageName?: string;
  linkedFarmerName?: string;
  entries: Attendance[];
  onEditWorker: () => void;
  onQuickMark: (status: AttendanceStatus) => void;
  onAddSiteEntry: () => void;
  onEditEntry: (entry: Attendance) => void;
  onDeleteEntry: (entry: Attendance) => void;
  onTogglePaid: (entry: Attendance) => void;
}) {
  const balanceInfo = describeWorkerBalance(balance);
  const primary = entries[entries.length - 1];
  const primaryStatus = primary?.status;

  const dayTotalAmount = entries.reduce(
    (sum, e) =>
      roundWageAmount(sum + resolveAttendanceFields(e, worker).wageAmount),
    0,
  );
  const dayTotalFraction = entries.reduce(
    (sum, e) =>
      Math.round((sum + resolveAttendanceFields(e, worker).dayFraction) * 100) /
      100,
    0,
  );

  return (
    <li className="rounded-3xl bg-surface p-3.5 shadow-card ring-1 ring-border/40">
      <div className="flex items-start gap-2.5">
        <Link
          to="/labour/$workerId"
          params={{ workerId: worker.id }}
          className="flex min-w-0 flex-1 items-center gap-3"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-olive-soft text-olive">
            <User className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate font-display text-base font-extrabold text-ink">
                {worker.name}
              </p>
              <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
            </div>
            <p className="truncate text-xs text-ink-muted">
              {formatINR(worker.defaultWage)} /{" "}
              {worker.wageType === "hourly"
                ? "hr"
                : worker.wageType === "contract"
                  ? "job"
                  : "din"}
              {villageName ? ` · ${villageName}` : ""}
              {worker.skill ? ` · ${worker.skill}` : ""}
              {worker.phone ? ` · ${worker.phone}` : ""}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              {balance !== 0 ? (
                <span
                  className={
                    "text-[11px] font-bold " +
                    (balance > 0 ? "text-primary" : "text-gold")
                  }
                >
                  {balanceInfo.label}: {formatINR(balanceInfo.amount)}
                </span>
              ) : null}
              {linkedFarmerName ? (
                <span className="truncate text-[11px] font-semibold text-olive">
                  Farmer: {linkedFarmerName}
                </span>
              ) : null}
            </div>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-1.5">
          {entries.length > 0 ? (
            <div className="text-right">
              <span className="block rounded-full bg-olive-soft px-2.5 py-0.5 text-[11px] font-bold text-olive">
                {formatINR(dayTotalAmount)}
              </span>
              {dayTotalFraction > 1.5 ? (
                <span className="mt-0.5 block text-[10px] font-bold text-amber-700">
                  {dayTotalFraction} din
                </span>
              ) : null}
            </div>
          ) : null}
          <button
            type="button"
            aria-label={`Edit worker ${worker.name}`}
            onClick={onEditWorker}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-input bg-background text-ink-muted active:scale-95"
          >
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      </div>

      {entries.length > 0 ? (
        <ol className="mt-3 space-y-2 border-t border-border/60 pt-2.5">
          {entries.map((entry) => {
            const res = resolveAttendanceFields(entry, worker);
            const site = siteTypeLabel(res.siteType);
            return (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-2xl bg-background px-3 py-2 ring-1 ring-border/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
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
                        ? "Absent"
                        : res.payType === "piece" && res.quantity !== undefined
                          ? `Piece ${res.quantity} × ${formatINR(res.rateSnapshot)}`
                          : `${res.dayFraction === 0.5 ? "Aadha din (0.5)" : `${res.dayFraction} din`}`}
                    </span>
                    {site ? (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-ink">
                        {site}
                      </span>
                    ) : null}
                    {res.workType ? (
                      <span className="truncate text-xs font-semibold text-ink">
                        {res.workType}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                    <span className="font-bold text-ink">
                      {formatINR(res.wageAmount)}
                    </span>
                    <span>@ {formatINR(res.rateSnapshot)}</span>
                    <button
                      type="button"
                      onClick={() => onTogglePaid(entry)}
                      className={
                        "font-bold underline-offset-2 " +
                        (entry.paid ? "text-olive" : "text-gold")
                      }
                    >
                      {entry.paid ? "Paid" : "Baaki"}
                    </button>
                    {res.notes ? (
                      <span className="truncate">· {res.notes}</span>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label="Edit hazri entry"
                    onClick={() => onEditEntry(entry)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-input bg-surface text-ink active:scale-95"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete hazri entry"
                    onClick={() => onDeleteEntry(entry)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-input bg-surface text-destructive active:scale-95"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}

      <div className="mt-3 grid grid-cols-3 gap-2">
        <StatusButton
          label="Poora Din"
          icon={CheckCircle2}
          active={primaryStatus === "present"}
          tone="olive"
          onClick={() => onQuickMark("present")}
        />
        <StatusButton
          label="Aadha Din"
          icon={MinusCircle}
          active={primaryStatus === "half"}
          tone="gold"
          onClick={() => onQuickMark("half")}
        />
        <StatusButton
          label="Absent"
          icon={Circle}
          active={primaryStatus === "absent"}
          tone="primary"
          onClick={() => onQuickMark("absent")}
        />
      </div>

      {entries.length > 0 ? (
        <button
          type="button"
          onClick={onAddSiteEntry}
          className="mt-2 flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl border border-dashed border-border py-1.5 text-xs font-bold text-ink-muted active:bg-muted/40"
        >
          <Plus className="h-3.5 w-3.5" /> Is tarikh par ek aur site / kaam jodein
        </button>
      ) : null}
    </li>
  );
}

function StatusButton({
  label,
  icon: Icon,
  active,
  tone,
  onClick,
}: {
  label: string;
  icon: typeof CheckCircle2;
  active: boolean;
  tone: "olive" | "gold" | "primary";
  onClick: () => void;
}) {
  const toneClass = active
    ? tone === "olive"
      ? "bg-olive text-primary-foreground shadow-card"
      : tone === "gold"
        ? "bg-gold text-primary-foreground shadow-card"
        : "bg-primary text-primary-foreground shadow-card"
    : "bg-background text-ink-muted ring-1 ring-border";
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition-all active:scale-95 " +
        toneClass
      }
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span>{label}</span>
    </button>
  );
}
