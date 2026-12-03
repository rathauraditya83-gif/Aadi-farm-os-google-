import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Square,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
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
import type { SiteType, UUID, Worker } from "@/lib/db/types";
import {
  formatINR,
  fromDateInputValue,
  toDateInputValue,
} from "@/lib/format";
import {
  collectWorkTypeSuggestions,
  createGroupAttendanceBatch,
  findGroupFractionWarnings,
  resolveAttendanceFields,
  roundWageAmount,
  SITE_TYPES,
  siteTypeLabel,
  type GroupFractionWarning,
  type GroupWorkerSelection,
} from "@/lib/services/labour";

export const Route = createFileRoute("/_app/labour/group")({
  head: () => ({
    meta: [{ title: "Group Hazri — Aadi FarmOS" }],
  }),
  component: GroupHazriPage,
});

interface RowDraft {
  selected: boolean;
  dayFraction: number;
  rate: string;
}

function GroupHazriPage() {
  const navigate = useNavigate();
  const [dateStr, setDateStr] = useState(toDateInputValue(Date.now()));
  const [siteType, setSiteType] = useState<SiteType>("khet");
  const [workType, setWorkType] = useState("");
  const [notes, setNotes] = useState("");
  const [drafts, setDrafts] = useState<Record<UUID, RowDraft>>({});
  const [saving, setSaving] = useState(false);
  const [warnings, setWarnings] = useState<GroupFractionWarning[] | null>(null);

  const dateTs = fromDateInputValue(dateStr);

  const data = useLiveQuery(async () => {
    const db = getDb();
    const [workers, dayEntries, allAttendance] = await Promise.all([
      db.workers.filter((w) => w.deletedAt === null).toArray(),
      db.attendance
        .where("date")
        .equals(dateTs)
        .filter((a) => a.deletedAt === null)
        .toArray(),
      db.attendance.filter((a) => a.deletedAt === null).toArray(),
    ]);
    workers.sort((a, b) => a.name.localeCompare(b.name));
    return { workers, dayEntries, allAttendance };
  }, [dateTs]);

  const workSuggestions = useMemo(
    () => collectWorkTypeSuggestions(data?.allAttendance ?? []),
    [data?.allAttendance],
  );

  const workersById = useMemo(
    () => new Map((data?.workers ?? []).map((w) => [w.id, w])),
    [data?.workers],
  );

  const existingSummaryByWorker = useMemo(() => {
    const map = new Map<UUID, { fraction: number; labels: string[] }>();
    for (const entry of data?.dayEntries ?? []) {
      const worker = workersById.get(entry.workerId);
      const res = resolveAttendanceFields(entry, worker);
      const cur = map.get(entry.workerId) ?? { fraction: 0, labels: [] };
      cur.fraction =
        Math.round((cur.fraction + res.dayFraction) * 100) / 100;
      const lbl = siteTypeLabel(res.siteType);
      if (lbl && !cur.labels.includes(lbl)) cur.labels.push(lbl);
      map.set(entry.workerId, cur);
    }
    return map;
  }, [data?.dayEntries, workersById]);

  function getRowDraft(worker: Worker): RowDraft {
    return (
      drafts[worker.id] ?? {
        selected: false,
        dayFraction: 1,
        rate: String(worker.defaultWage),
      }
    );
  }

  function updateRow(worker: Worker, patch: Partial<RowDraft>) {
    setDrafts((prev) => {
      const current = prev[worker.id] ?? {
        selected: false,
        dayFraction: 1,
        rate: String(worker.defaultWage),
      };
      return { ...prev, [worker.id]: { ...current, ...patch } };
    });
  }

  function selectAll(flag: boolean) {
    if (!data) return;
    setDrafts((prev) => {
      const next = { ...prev };
      for (const w of data.workers) {
        const cur = next[w.id] ?? {
          selected: false,
          dayFraction: 1,
          rate: String(w.defaultWage),
        };
        next[w.id] = { ...cur, selected: flag };
      }
      return next;
    });
  }

  const selectedItems = useMemo(() => {
    if (!data) return [] as GroupWorkerSelection[];
    const items: GroupWorkerSelection[] = [];
    for (const w of data.workers) {
      const d = drafts[w.id];
      if (!d?.selected) continue;
      const rateNum = Number(d.rate);
      items.push({
        workerId: w.id,
        dayFraction: d.dayFraction,
        rate: Number.isFinite(rateNum) && rateNum >= 0 ? rateNum : w.defaultWage,
      });
    }
    return items;
  }, [data, drafts]);

  const totalBatchAmount = useMemo(
    () =>
      selectedItems.reduce(
        (sum, it) => roundWageAmount(sum + it.dayFraction * it.rate),
        0,
      ),
    [selectedItems],
  );

  async function persistBatch() {
    setSaving(true);
    try {
      const result = await createGroupAttendanceBatch({
        date: dateTs,
        siteType,
        workType,
        notes,
        items: selectedItems,
      });
      toast.success(
        `${result.entries.length} majdoor ki hazri (${siteTypeLabel(siteType)}) save hui`,
      );
      void navigate({ to: "/labour" });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Group hazri save nahi ho saki.",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleSaveClick() {
    if (selectedItems.length === 0) {
      toast.error("Kam se kam ek majdoor tick karein");
      return;
    }
    const found = findGroupFractionWarnings(
      selectedItems,
      workersById,
      data?.dayEntries ?? [],
    );
    if (found.length > 0) {
      setWarnings(found);
      return;
    }
    void persistBatch();
  }

  const datalistId = "group-work-suggestions";

  return (
    <>
      <SubHeader
        title="Group Hazri"
        subtitle="Ek saath kai majdooron ki hazri"
        fallbackTo="/labour"
      />

      <div className="space-y-4 px-4 py-4 pb-28">
        <section className="space-y-3 rounded-3xl bg-surface p-4 shadow-card ring-1 ring-border/40">
          <label className="block space-y-1">
            <span className="text-xs font-bold text-ink-muted">
              Tarikh (Date) *
            </span>
            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="form-input"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-xs font-bold text-ink-muted">
              Jagah (Site) *
            </span>
            <div className="grid grid-cols-4 gap-2">
              {SITE_TYPES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setSiteType(s.value)}
                  className={
                    "min-h-[44px] rounded-2xl py-2 text-xs font-bold transition-all " +
                    (siteType === s.value
                      ? "bg-primary text-primary-foreground shadow-card"
                      : "bg-background text-ink ring-1 ring-border")
                  }
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-ink-muted">
                Kaam (Work type)
              </span>
              <input
                list={datalistId}
                value={workType}
                onChange={(e) => setWorkType(e.target.value)}
                className="form-input"
                placeholder="e.g. ganna katai, ganna bandhai"
              />
              <datalist id={datalistId}>
                {workSuggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </label>
            <div className="scrollbar-hide flex gap-1.5 overflow-x-auto pb-1">
              {workSuggestions.slice(0, 6).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setWorkType(s)}
                  className={
                    "shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-all " +
                    (workType === s
                      ? "bg-olive text-primary-foreground"
                      : "bg-background text-ink-muted ring-1 ring-border")
                  }
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-bold text-ink-muted">
              Notes (Optional)
            </span>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="form-input"
              placeholder="e.g. subah khet par kaam"
            />
          </label>
        </section>

        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-extrabold text-ink">
              Majdoor Chunein ({selectedItems.length}/{data?.workers.length ?? 0})
            </h2>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => selectAll(true)}
              className="rounded-xl bg-surface px-3 py-1.5 text-xs font-bold text-olive ring-1 ring-border"
            >
              Sab chunein
            </button>
            <button
              type="button"
              onClick={() => selectAll(false)}
              className="rounded-xl bg-surface px-3 py-1.5 text-xs font-bold text-ink-muted ring-1 ring-border"
            >
              Clear
            </button>
          </div>
        </div>

        {!data ? (
          <p className="py-8 text-center text-sm text-ink-muted">Loading…</p>
        ) : data.workers.length === 0 ? (
          <div className="rounded-3xl bg-surface p-8 text-center shadow-card">
            <p className="text-sm text-ink-muted">
              Pehle Labour page se majdoor add karein.
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {data.workers.map((worker) => {
              const draft = getRowDraft(worker);
              const existing = existingSummaryByWorker.get(worker.id);
              const rateNum = Number(draft.rate);
              const validRate =
                Number.isFinite(rateNum) && rateNum >= 0
                  ? rateNum
                  : worker.defaultWage;
              const projectedTotal =
                Math.round(
                  ((existing?.fraction ?? 0) +
                    (draft.selected ? draft.dayFraction : 0)) *
                    100,
                ) / 100;
              const exceedsWarning = draft.selected && projectedTotal > 1.5;

              return (
                <li
                  key={worker.id}
                  className={
                    "rounded-3xl p-3.5 shadow-card transition-all " +
                    (draft.selected
                      ? "bg-surface ring-2 ring-olive"
                      : "bg-surface ring-1 ring-border/40")
                  }
                >
                  <button
                    type="button"
                    onClick={() =>
                      updateRow(worker, { selected: !draft.selected })
                    }
                    className="flex min-h-[48px] w-full items-center gap-3 text-left"
                  >
                    <span
                      className={
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg " +
                        (draft.selected ? "text-olive" : "text-ink-muted")
                      }
                    >
                      {draft.selected ? (
                        <CheckSquare className="h-6 w-6" />
                      ) : (
                        <Square className="h-6 w-6" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-base font-extrabold text-ink">
                        {worker.name}
                      </p>
                      <p className="truncate text-xs text-ink-muted">
                        Default {formatINR(worker.defaultWage)}
                        {worker.skill ? ` · ${worker.skill}` : ""}
                        {existing && existing.fraction > 0
                          ? ` · Pehle se: ${existing.fraction} din${existing.labels.length ? ` (${existing.labels.join(", ")})` : ""}`
                          : ""}
                      </p>
                    </div>
                    {draft.selected ? (
                      <span className="rounded-full bg-olive-soft px-2.5 py-1 text-xs font-extrabold text-olive">
                        {formatINR(roundWageAmount(draft.dayFraction * validRate))}
                      </span>
                    ) : null}
                  </button>

                  {draft.selected ? (
                    <div className="mt-3 space-y-2 border-t border-border/60 pt-3">
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { label: "Aadha (0.5)", val: 0.5 },
                          { label: "Poora (1)", val: 1 },
                          { label: "Dedh (1.5)", val: 1.5 },
                        ].map((opt) => (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() =>
                              updateRow(worker, { dayFraction: opt.val })
                            }
                            className={
                              "min-h-[42px] rounded-xl text-xs font-bold transition-all " +
                              (draft.dayFraction === opt.val
                                ? "bg-olive text-primary-foreground"
                                : "bg-background text-ink ring-1 ring-border")
                            }
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-ink-muted">
                          Rate (₹):
                        </span>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min="0"
                          aria-label={`${worker.name} rate`}
                          value={draft.rate}
                          onChange={(e) =>
                            updateRow(worker, { rate: e.target.value })
                          }
                          className="form-input h-10 flex-1 py-1.5 text-sm font-bold"
                        />
                      </div>

                      {exceedsWarning ? (
                        <div className="flex items-center gap-2 rounded-xl bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-800">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          <span>
                            Is tarikh ko kul hazri {projectedTotal} din ho
                            jayegi (1.5 se zyada)
                          </span>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-20 z-30 mx-auto max-w-lg px-4">
        <button
          type="button"
          disabled={saving || selectedItems.length === 0}
          onClick={handleSaveClick}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-ink px-4 py-3.5 text-sm font-extrabold text-primary-foreground shadow-elevated active:scale-[0.99] disabled:opacity-50"
        >
          <Check className="h-5 w-5" />
          <span>
            {saving
              ? "Saving…"
              : selectedItems.length === 0
                ? "Majdoor chunein"
                : `Sabki Hazri Save Karein (${selectedItems.length} · ${formatINR(totalBatchAmount)})`}
          </span>
        </button>
      </div>

      <AlertDialog
        open={!!warnings}
        onOpenChange={(open) => {
          if (!open) setWarnings(null);
        }}
      >
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Kul hazri 1.5 din se zyada ho rahi hai
            </AlertDialogTitle>
            <AlertDialogDescription>
              {warnings
                ? warnings
                    .map(
                      (w) =>
                        `${w.workerName}: pehle ${w.existingFraction} + abhi ${w.addingFraction} = ${w.totalFraction} din`,
                    )
                    .join(" · ")
                : ""}
              . Kya aap phir bhi yeh sabhi entries save karna chahte hain?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              type="button"
              onClick={() => {
                setWarnings(null);
                void persistBatch();
              }}
            >
              Haan, save karein
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
