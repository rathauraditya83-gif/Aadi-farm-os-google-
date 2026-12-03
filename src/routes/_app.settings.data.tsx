import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  BadgeCheck,
  Database,
  Download,
  History,
  Upload,
} from "lucide-react";
import { SubHeader } from "@/components/layout/SubHeader";
import {
  clearAllData,
  computeStats,
  exportBackup,
  formatBytes,
  importBackup,
  readAutoSettings,
  readHistory,
  writeAutoSettings,
  type AutoBackupSettings,
  type BackupHistoryEntry,
} from "@/lib/backup";
import { formatDate, formatTime } from "@/lib/format";

export const Route = createFileRoute("/_app/settings/data")({
  head: () => ({ meta: [{ title: "Data Management — Aadi FarmOS" }] }),
  component: DataManagementPage,
});

function DataManagementPage() {
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [history, setHistory] = useState<BackupHistoryEntry[]>([]);
  const [auto, setAuto] = useState<AutoBackupSettings>(readAutoSettings());
  const [busy, setBusy] = useState<"export" | "import" | "clear" | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmImport, setConfirmImport] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = () => {
    computeStats().then(setStats).catch(() => setStats(null));
    setHistory(readHistory());
    setAuto(readAutoSettings());
  };

  useEffect(() => {
    refresh();
  }, []);

  const lastBackup = history.find((h) => h.kind === "export") ?? null;
  const overdue =
    auto.enabled &&
    lastBackup &&
    Date.now() - lastBackup.at > auto.frequencyDays * 86_400_000;
  const noBackupYet = auto.enabled && !lastBackup;

  async function onExport() {
    setBusy("export");
    try {
      await exportBackup();
      toast.success("Backup exported");
      refresh();
    } catch (err) {
      console.error(err);
      toast.error("Backup failed");
    } finally {
      setBusy(null);
    }
  }

  function onPickImport() {
    fileRef.current?.click();
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setConfirmImport(file);
  }

  async function confirmImportRun(mode: "merge" | "replace") {
    if (!confirmImport) return;
    setBusy("import");
    try {
      await importBackup(confirmImport, mode);
      toast.success(
        mode === "replace"
          ? "Backup restored. Safety copy saved on this device."
          : "Backup restored (merge)",
      );
      refresh();
    } catch (err) {
      console.error(err);
      toast.error(
        err instanceof Error
          ? err.message
          : "Backup import failed. No data was changed.",
      );
    } finally {
      setBusy(null);
      setConfirmImport(null);
    }
  }

  async function onClear() {
    setBusy("clear");
    try {
      await clearAllData();
      toast.success("All local data cleared");
      refresh();
    } catch (err) {
      console.error(err);
      toast.error("Could not clear data");
    } finally {
      setBusy(null);
      setConfirmClear(false);
    }
  }

  const totalRows = stats
    ? Object.values(stats).reduce((a, b) => a + b, 0)
    : 0;

  return (
    <>
      <SubHeader title="Data Management" subtitle="Backup, restore & stats" fallbackTo="/settings" />
      <div className="space-y-5 px-4 py-4">
        {(overdue || noBackupYet) && (
          <div className="flex items-start gap-3 rounded-2xl bg-clay-soft p-3.5 text-sm text-primary ring-1 ring-primary/20">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-bold">Backup reminder</p>
              <p className="text-xs opacity-80">
                {noBackupYet
                  ? "You haven't exported a backup yet. Export one now to stay safe."
                  : `It has been more than ${auto.frequencyDays} days since your last backup.`}
              </p>
            </div>
          </div>
        )}

        <section className="rounded-3xl bg-gradient-hero p-5 text-primary-foreground shadow-card">
          <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
            Last backup
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold">
            {lastBackup ? formatDate(lastBackup.at) : "Never"}
          </p>
          <p className="text-xs opacity-90">
            {lastBackup
              ? `${formatTime(lastBackup.at)} · ${formatBytes(lastBackup.size)} · ${lastBackup.totalRows} rows`
              : "Export your first backup to keep data safe."}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              onClick={onExport}
              disabled={busy !== null}
              className="flex items-center justify-center gap-2 rounded-2xl bg-white/20 py-3 text-sm font-bold ring-1 ring-white/30 backdrop-blur active:scale-95 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {busy === "export" ? "Exporting…" : "Export .json"}
            </button>
            <button
              onClick={onPickImport}
              disabled={busy !== null}
              className="flex items-center justify-center gap-2 rounded-2xl bg-white/20 py-3 text-sm font-bold ring-1 ring-white/30 backdrop-blur active:scale-95 disabled:opacity-60"
            >
              <Upload className="h-4 w-4" />
              Import .json
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleFile}
          />
        </section>

        <section className="rounded-3xl bg-surface p-4 shadow-card ring-1 ring-border/40">
          <div className="mb-3 flex items-center gap-2">
            <Database className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-extrabold text-ink">
              Database statistics
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {stats
              ? Object.entries(stats).map(([k, v]) => (
                  <div
                    key={k}
                    className="flex items-baseline justify-between rounded-2xl bg-background px-3 py-2 ring-1 ring-border/50"
                  >
                    <span className="text-xs capitalize text-ink-muted">{k}</span>
                    <span className="font-display text-sm font-extrabold text-ink">
                      {v}
                    </span>
                  </div>
                ))
              : Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-9 animate-pulse rounded-2xl bg-background"
                  />
                ))}
          </div>
          <p className="mt-3 text-center text-[11px] uppercase tracking-wider text-ink-muted">
            {totalRows} total rows across {stats ? Object.keys(stats).length : 0} tables
          </p>
        </section>

        <section className="rounded-3xl bg-surface p-4 shadow-card ring-1 ring-border/40">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-extrabold text-ink">
                Auto backup reminder
              </h2>
              <p className="text-xs text-ink-muted">
                We'll nudge you to export a backup on schedule.
              </p>
            </div>
            <Toggle
              checked={auto.enabled}
              onChange={(v) => {
                const next = { ...auto, enabled: v };
                setAuto(next);
                writeAutoSettings(next);
              }}
            />
          </div>
          {auto.enabled ? (
            <div className="mt-3 flex items-center gap-2">
              <span className="text-xs text-ink-muted">Every</span>
              <select
                value={auto.frequencyDays}
                onChange={(e) => {
                  const next = { ...auto, frequencyDays: Number(e.target.value) };
                  setAuto(next);
                  writeAutoSettings(next);
                }}
                className="rounded-xl bg-background px-3 py-1.5 text-sm ring-1 ring-border"
              >
                <option value={1}>day</option>
                <option value={3}>3 days</option>
                <option value={7}>week</option>
                <option value={14}>2 weeks</option>
                <option value={30}>month</option>
              </select>
            </div>
          ) : null}
        </section>

        <section className="rounded-3xl bg-surface p-4 shadow-card ring-1 ring-border/40">
          <div className="mb-3 flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-extrabold text-ink">
              Backup history
            </h2>
          </div>
          {history.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-xs text-ink-muted">
              No backups yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {history.map((h, i) => (
                <li
                  key={i}
                  className="flex items-center gap-3 rounded-2xl bg-background px-3 py-2 ring-1 ring-border/50"
                >
                  <span
                    className={
                      "flex h-8 w-8 items-center justify-center rounded-full " +
                      (h.kind === "export"
                        ? "bg-olive-soft text-olive"
                        : "bg-gold-soft text-gold")
                    }
                  >
                    {h.kind === "export" ? (
                      <Download className="h-4 w-4" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-ink">
                      {h.kind === "export" ? "Exported" : "Imported"} · {h.totalRows} rows
                    </p>
                    <p className="truncate text-[11px] text-ink-muted">
                      {formatDate(h.at)} · {formatTime(h.at)} · {formatBytes(h.size)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-destructive/30 bg-destructive/5 p-4">
          <div className="mb-2 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-destructive" />
            <h2 className="font-display text-base font-extrabold text-destructive">
              Danger zone
            </h2>
          </div>
          <p className="text-xs text-destructive/80">
            Clear all local data. Export a backup first — this cannot be undone.
          </p>
          <button
            onClick={() => setConfirmClear(true)}
            disabled={busy !== null}
            className="mt-3 w-full rounded-2xl bg-destructive py-3 text-sm font-bold text-destructive-foreground active:scale-95 disabled:opacity-60"
          >
            Clear all local data
          </button>
        </section>

        <p className="pb-2 pt-2 text-center text-[11px] text-ink-muted">
          <BadgeCheck className="mr-1 inline h-3 w-3 text-olive" />
          All operations run offline on your device.
        </p>
      </div>

      {confirmClear ? (
        <Modal
          title="Clear all local data?"
          body="Every farmer, irrigation, payment, expense, worker and note will be permanently deleted from this device. Export a backup first."
          confirmLabel={busy === "clear" ? "Clearing…" : "Yes, clear everything"}
          destructive
          onCancel={() => setConfirmClear(false)}
          onConfirm={onClear}
          disabled={busy !== null}
        />
      ) : null}

      {confirmImport ? (
        <Modal
          title="Restore backup?"
          body={`Restore data from "${confirmImport.name}". Merge adds records and updates matching IDs. Replace saves a safety copy on this device first; if it fails, the database transaction rolls back and your current data stays unchanged.`}
          confirmLabel={busy === "import" ? "Restoring…" : "Merge"}
          secondaryLabel="Replace"
          onSecondary={() => confirmImportRun("replace")}
          onCancel={() => setConfirmImport(null)}
          onConfirm={() => confirmImportRun("merge")}
          disabled={busy !== null}
        />
      ) : null}
    </>
  );
}

function Toggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={
        "relative h-7 w-12 rounded-full transition-colors " +
        (checked ? "bg-primary" : "bg-muted")
      }
      aria-pressed={checked}
    >
      <span
        className={
          "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all " +
          (checked ? "left-[22px]" : "left-0.5")
        }
      />
    </button>
  );
}

function Modal({
  title,
  body,
  confirmLabel,
  secondaryLabel,
  destructive,
  onCancel,
  onConfirm,
  onSecondary,
  disabled,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  secondaryLabel?: string;
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  onSecondary?: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center">
      <div className="w-full max-w-sm rounded-3xl bg-card p-5 shadow-elevated">
        <h3 className="font-display text-lg font-extrabold text-ink">{title}</h3>
        <p className="mt-1 text-sm text-ink-muted">{body}</p>
        <div className={"mt-4 grid gap-2 " + (secondaryLabel ? "grid-cols-3" : "grid-cols-2")}>
          <button
            onClick={onCancel}
            disabled={disabled}
            className="rounded-2xl bg-surface py-3 text-sm font-bold ring-1 ring-border disabled:opacity-60"
          >
            Cancel
          </button>
          {secondaryLabel ? (
            <button
              onClick={onSecondary}
              disabled={disabled}
              className="rounded-2xl bg-destructive/10 py-3 text-sm font-bold text-destructive ring-1 ring-destructive/40 disabled:opacity-60"
            >
              {secondaryLabel}
            </button>
          ) : null}
          <button
            onClick={onConfirm}
            disabled={disabled}
            className={
              "rounded-2xl py-3 text-sm font-bold text-primary-foreground disabled:opacity-60 " +
              (destructive ? "bg-destructive" : "bg-primary")
            }
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
