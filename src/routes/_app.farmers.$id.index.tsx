import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import {
  Banknote,
  Droplets,
  MessageCircle,
  Pencil,
  Phone,
  Share2,
  Trash2,
} from "lucide-react";
import { SubHeader } from "@/components/layout/SubHeader";
import { LedgerTimeline } from "@/components/ledger/LedgerTimeline";
import {
  useFarmer,
  useFarmerLedger,
  useVillages,
} from "@/hooks/use-farmer-data";
import { getRepositories } from "@/lib/db/repositories";
import { formatINR, formatDate } from "@/lib/format";
import {
  buildDuesMessage,
  buildFarmerShareText,
  dialNumber,
  openWhatsApp,
  shareText,
} from "@/lib/sharing";

export const Route = createFileRoute("/_app/farmers/$id/")({
  head: () => ({ meta: [{ title: "Farmer — Aadi FarmOS" }] }),
  component: FarmerProfilePage,
});

function FarmerProfilePage() {
  const { id } = Route.useParams();
  const farmer = useFarmer(id);
  const villages = useVillages() ?? [];
  const { entries, summary, loading } = useFarmerLedger(id);
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (farmer === undefined) {
    return (
      <>
        <SubHeader title="Farmer" fallbackTo="/farmers" />
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">Loading…</p>
      </>
    );
  }
  if (farmer === null) {
    navigate({ to: "/farmers" });
    return null;
  }

  const village = farmer.villageId ? villages.find((v) => v.id === farmer.villageId) : null;

  async function onDelete() {
    if (!farmer) return;
    await getRepositories().farmers.remove(farmer.id);
    toast.success("Farmer moved to trash");
    navigate({ to: "/farmers" });
  }

  function callPhone() {
    dialNumber(farmer?.phone);
  }
  function whatsapp() {
    if (!farmer) return;
    openWhatsApp(farmer.phone, buildDuesMessage(farmer.name, summary.currentDue));
  }
  async function share() {
    if (!farmer) return;
    await shareText(
      farmer.name,
      buildFarmerShareText(farmer, summary, village?.name),
    );
  }

  return (
    <>
      <SubHeader
        title={farmer.name}
        subtitle={village?.name ?? farmer.address ?? ""}
        fallbackTo="/farmers"
      />

      <div className="px-4 py-4 space-y-4">
        <header className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-card)]">
          <Avatar name={farmer.name} photo={farmer.photo} />
          <div className="min-w-0 flex-1">
            <p className="font-display text-xl font-bold text-foreground">{farmer.name}</p>
            {farmer.phone ? (
              <p className="text-sm text-muted-foreground">{farmer.phone}</p>
            ) : null}
            <p className="mt-1 text-xs text-muted-foreground">
              Rate: {formatINR(farmer.ratePerBigha)} / bigha
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Current due
            </p>
            <p
              className={
                "font-display text-2xl font-bold " +
                (summary.currentDue > 0
                  ? "text-destructive"
                  : summary.currentDue < 0
                    ? "text-success"
                    : "text-foreground")
              }
            >
              {formatINR(Math.abs(summary.currentDue))}
            </p>
            {summary.currentDue < 0 ? (
              <p className="text-[10px] text-success">advance</p>
            ) : null}
          </div>
        </header>

        <section className="grid grid-cols-3 gap-2">
          <Stat label="Irrigations" value={String(summary.totalIrrigations)} />
          <Stat label="Bigha" value={summary.totalBigha.toFixed(2)} />
          <Stat label="Last" value={summary.lastIrrigationAt ? formatDate(summary.lastIrrigationAt) : "—"} />
          <Stat label="Total bills" value={formatINR(summary.totalBilled)} />
          <Stat label="Received" value={formatINR(summary.totalReceived)} />
          <Stat
            label="Balance"
            value={formatINR(summary.currentDue)}
            tone={summary.currentDue > 0 ? "destructive" : summary.currentDue < 0 ? "success" : "default"}
          />
        </section>

        <section className="grid grid-cols-5 gap-2">
          <ActionBtn icon={Phone} label="Call" onClick={callPhone} disabled={!farmer.phone} />
          <ActionBtn icon={MessageCircle} label="WhatsApp" onClick={whatsapp} disabled={!farmer.phone} />
          <ActionBtn icon={Share2} label="Share" onClick={share} />
          <ActionLink
            icon={Banknote}
            label="Payment"
            to="/farmers/$id/payment"
            params={{ id: farmer.id }}
            tone="success"
          />
          <ActionLink
            icon={Droplets}
            label="Paani"
            to="/irrigation/new"
            search={{ farmer: farmer.id }}
            tone="primary"
          />
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-foreground">Ledger</h2>
            <span className="text-xs text-muted-foreground">
              {entries.length} {entries.length === 1 ? "entry" : "entries"}
            </span>
          </div>
          {loading ? (
            <p className="px-2 py-6 text-center text-sm text-muted-foreground">Loading…</p>
          ) : (
            <LedgerTimeline entries={entries} farmerName={farmer.name} />
          )}
        </section>

        <section className="grid grid-cols-2 gap-2">
          <Link
            to="/farmers/$id/edit"
            params={{ id: farmer.id }}
            className="flex items-center justify-center gap-2 rounded-2xl border border-input bg-surface py-3 text-sm font-semibold text-foreground"
          >
            <Pencil className="h-4 w-4" /> Edit
          </Link>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex items-center justify-center gap-2 rounded-2xl border border-destructive/40 bg-destructive/5 py-3 text-sm font-semibold text-destructive"
          >
            <Trash2 className="h-4 w-4" /> Delete
          </button>
        </section>

        {farmer.notes ? (
          <section className="rounded-2xl border border-border bg-surface p-3 text-sm text-muted-foreground">
            <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">
              Notes
            </p>
            <p className="mt-1 whitespace-pre-wrap">{farmer.notes}</p>
          </section>
        ) : null}
      </div>

      {confirmDelete ? (
        <ConfirmDialog
          title="Move farmer to Trash?"
          body={`${farmer.name} and their ledger will be hidden from lists, dashboard, and reports. You can restore this farmer later from More → Trash.`}
          confirmLabel="Move to Trash"
          onCancel={() => setConfirmDelete(false)}
          onConfirm={onDelete}
        />
      ) : null}
    </>
  );
}

function Avatar({ name, photo }: { name: string; photo?: string }) {
  if (photo) {
    return <img src={photo} alt="" className="h-16 w-16 shrink-0 rounded-full object-cover" />;
  }
  const initials = name.split(" ").map((s) => s[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return (
    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary-soft font-display text-xl font-bold text-primary">
      {initials || "?"}
    </div>
  );
}

function Stat({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "destructive" | "success" }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-3 shadow-[var(--shadow-card)]">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p
        className={
          "mt-0.5 font-display text-base font-bold " +
          (tone === "destructive" ? "text-destructive" : tone === "success" ? "text-success" : "text-foreground")
        }
      >
        {value}
      </p>
    </div>
  );
}

import type { LucideIcon } from "lucide-react";

function ActionBtn({
  icon: Icon,
  label,
  onClick,
  disabled,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex flex-col items-center gap-1 rounded-2xl border border-input bg-surface px-2 py-3 text-xs font-semibold text-foreground disabled:opacity-50"
    >
      <Icon className="h-5 w-5" />
      {label}
    </button>
  );
}

function ActionLink(props: {
  icon: LucideIcon;
  label: string;
  to: string;
  params?: Record<string, string>;
  search?: Record<string, string>;
  tone?: "primary" | "success";
}) {
  const { icon: Icon, label, to, params, search, tone } = props;
  const cls =
    tone === "success"
      ? "bg-success/10 text-success border-success/30"
      : tone === "primary"
        ? "bg-primary-soft text-primary border-primary/30"
        : "bg-surface text-foreground border-input";
  return (
    <Link
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      to={to as any}
      params={params as never}
      search={search as never}
      className={`flex flex-col items-center gap-1 rounded-2xl border px-2 py-3 text-xs font-semibold ${cls}`}
    >
      <Icon className="h-5 w-5" />
      {label}
    </Link>
  );
}

function ConfirmDialog({
  title,
  body,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div className="w-full max-w-sm rounded-3xl bg-card p-5 shadow-[var(--shadow-elevated)]">
        <h3 className="font-display text-lg font-semibold text-foreground">{title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{body}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            onClick={onCancel}
            className="rounded-2xl border border-input bg-surface py-3 text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="rounded-2xl bg-destructive py-3 text-sm font-semibold text-destructive-foreground"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
