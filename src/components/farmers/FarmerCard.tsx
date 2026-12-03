import { Link } from "@tanstack/react-router";
import { Phone, MapPin } from "lucide-react";
import { memo } from "react";
import type { Farmer, Village } from "@/lib/db/types";
import { formatINR, formatDateShort } from "@/lib/format";
import type { FarmerSummary } from "@/lib/ledger";

interface Props {
  farmer: Farmer;
  village?: Village;
  summary?: FarmerSummary;
}

function FarmerCardInner({ farmer, village, summary }: Props) {
  const due = summary?.currentDue ?? 0;
  const tone: "due" | "advance" | "settled" =
    due > 0 ? "due" : due < 0 ? "advance" : "settled";

  return (
    <Link
      to="/farmers/$id"
      params={{ id: farmer.id }}
      className="group flex items-center gap-4 rounded-[28px] bg-surface p-4 shadow-card transition-all duration-200 active:scale-[0.99]"
    >
      <Avatar farmer={farmer} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-lg font-extrabold tracking-tight text-ink">
          {farmer.name}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-medium text-ink-muted">
          {village ? (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" /> {village.name}
            </span>
          ) : null}
          {farmer.phone ? (
            <span className="inline-flex items-center gap-1">
              <Phone className="h-3 w-3" /> {farmer.phone}
            </span>
          ) : null}
          {summary?.lastIrrigationAt ? (
            <span className="opacity-70">
              · {formatDateShort(summary.lastIrrigationAt)}
            </span>
          ) : null}
        </div>
      </div>
      <DueChip tone={tone} due={due} />
    </Link>
  );
}

export const FarmerCard = memo(FarmerCardInner);

function DueChip({ tone, due }: { tone: "due" | "advance" | "settled"; due: number }) {
  if (tone === "due") {
    return (
      <div className="shrink-0 rounded-2xl bg-clay-soft px-3 py-2 text-right">
        <p className="text-[9px] font-bold uppercase tracking-wider text-primary/80">
          Due
        </p>
        <p className="font-display text-sm font-extrabold leading-tight text-primary">
          {formatINR(due)}
        </p>
      </div>
    );
  }
  if (tone === "advance") {
    return (
      <div className="shrink-0 rounded-2xl bg-olive-soft px-3 py-2 text-right">
        <p className="text-[9px] font-bold uppercase tracking-wider text-olive">
          Advance
        </p>
        <p className="font-display text-sm font-extrabold leading-tight text-olive">
          {formatINR(-due)}
        </p>
      </div>
    );
  }
  return (
    <div className="shrink-0 rounded-2xl bg-muted px-3 py-2 text-right">
      <p className="text-[9px] font-bold uppercase tracking-wider text-ink-muted">
        Settled
      </p>
      <p className="font-display text-sm font-extrabold leading-tight text-ink/70">
        ₹0
      </p>
    </div>
  );
}

function Avatar({ farmer }: { farmer: Farmer }) {
  if (farmer.photo) {
    return (
      <img
        src={farmer.photo}
        alt=""
        className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-1 ring-border"
      />
    );
  }
  const initials = farmer.name
    .split(" ")
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-ink font-display text-lg font-extrabold text-primary-foreground">
      {initials || "?"}
    </div>
  );
}
