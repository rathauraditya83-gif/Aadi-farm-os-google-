import { Droplets, ArrowDownLeft, ArrowUpRight, FileText } from "lucide-react";
import { IrrigationRecordActions } from "@/components/irrigation/IrrigationRecordActions";
import { formatINR, formatDate, formatTime } from "@/lib/format";
import type { LedgerEntry } from "@/lib/ledger";

interface Props {
  entries: LedgerEntry[];
  farmerName?: string;
  emptyHint?: string;
}

export function LedgerTimeline({
  entries,
  farmerName = "this farmer",
  emptyHint = "No transactions yet — add the first irrigation or payment.",
}: Props) {
  if (entries.length === 0) {
    return (
      <div className="rounded-[28px] bg-surface px-6 py-10 text-center shadow-card">
        <p className="text-sm font-medium text-ink-muted">{emptyHint}</p>
      </div>
    );
  }

  return (
    <ol className="relative space-y-3 pl-6">
      <span
        aria-hidden
        className="absolute bottom-2 left-[11px] top-2 w-px bg-gradient-to-b from-clay-soft via-border to-transparent"
      />
      {entries.map((e) => (
        <li key={e.id} className="relative">
          <span
            aria-hidden
            className="absolute -left-[18px] top-5 h-2.5 w-2.5 rounded-full bg-primary ring-4 ring-background"
          />
          <div className="flex items-start gap-3 rounded-[24px] bg-surface p-4 shadow-card">
            <Icon kind={e.kind} delta={e.delta} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-display text-base font-bold text-ink">
                  {e.label}
                </p>
                <p
                  className={
                    "shrink-0 font-display text-lg font-extrabold tracking-tight " +
                    (e.delta > 0
                      ? "text-primary"
                      : e.delta < 0
                        ? "text-olive"
                        : "text-ink")
                  }
                >
                  {e.delta > 0 ? "+" : e.delta < 0 ? "−" : ""}
                  {formatINR(Math.abs(e.delta))}
                </p>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-xs font-medium text-ink-muted">
                <span>
                  {formatDate(e.occurredAt)}
                  {e.kind === "bill" ? ` · ${formatTime(e.occurredAt)}` : ""}
                </span>
                <span
                  className={
                    "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider " +
                    (e.runningBalance < 0 ? "bg-olive-soft text-olive" : "bg-muted")
                  }
                >
                  {e.runningBalance < 0
                    ? `Adv ${formatINR(Math.abs(e.runningBalance))}`
                    : `Bal ${formatINR(e.runningBalance)}`}
                </span>
              </div>
              <div className="mt-1.5 flex items-end justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {e.meta ? <Meta meta={e.meta} kind={e.kind} /> : null}
                </div>
                {e.kind === "bill" && e.refId ? (
                  <IrrigationRecordActions
                    irrigationId={e.refId}
                    farmerName={farmerName}
                    returnTo="profile"
                    compact
                  />
                ) : null}
              </div>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Icon({ kind, delta }: { kind: LedgerEntry["kind"]; delta: number }) {
  if (kind === "bill") {
    return (
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-clay-soft text-primary">
        <Droplets className="h-5 w-5" />
      </span>
    );
  }
  if (kind === "payment") {
    return (
      <span
        className={
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl " +
          (delta < 0 ? "bg-olive-soft text-olive" : "bg-clay-soft text-primary")
        }
      >
        {delta < 0 ? (
          <ArrowDownLeft className="h-5 w-5" />
        ) : (
          <ArrowUpRight className="h-5 w-5" />
        )}
      </span>
    );
  }
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-muted text-ink-muted">
      <FileText className="h-5 w-5" />
    </span>
  );
}

function Meta({
  meta,
  kind,
}: {
  meta: Record<string, string | number>;
  kind: LedgerEntry["kind"];
}) {
  if (kind === "bill") {
    const mins = typeof meta.durationMinutes === "number" ? meta.durationMinutes : 0;
    const remarks = typeof meta.remarks === "string" ? meta.remarks : "";
    return (
      <div className="space-y-0.5 text-xs font-medium text-ink-muted">
        <p>
          {meta.bigha} bigha × ₹{meta.rate}
          {mins > 0 ? ` · ${(mins / 60).toFixed(2).replace(/\.?0+$/, "")} hr` : ""}
        </p>
        {remarks ? <p className="truncate text-[11px] opacity-80">{remarks}</p> : null}
      </div>
    );
  }
  if (kind === "payment" && meta.method) {
    return (
      <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
        {meta.method}
      </p>
    );
  }
  return null;
}
