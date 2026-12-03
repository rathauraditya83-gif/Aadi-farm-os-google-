import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Banknote,
  Droplets,
  IndianRupee,
  Plus,
  Sprout,
  Users,
  Wallet,
} from "lucide-react";
import { useFarmers, useFarmerSummaries } from "@/hooks/use-farmer-data";
import { formatINR } from "@/lib/format";

export const Route = createFileRoute("/_app/")({
  head: () => ({
    meta: [
      { title: "Aadi FarmOS — Har Kisan Ka Digital Saathi" },
      {
        name: "description",
        content:
          "Offline-first farm operations app for irrigation, labour, and expense tracking — built for Indian farmers.",
      },
      { property: "og:title", content: "Aadi FarmOS" },
      { property: "og:description", content: "Har Kisan Ka Digital Saathi" },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const farmers = useFarmers();
  const summaries = useFarmerSummaries();

  let totalDue = 0;
  let farmersWithDue = 0;
  let totalCollected = 0;
  if (summaries) {
    for (const s of summaries.values()) {
      if (s.currentDue > 0) {
        totalDue += s.currentDue;
        farmersWithDue += 1;
      }
      totalCollected += s.totalReceived ?? 0;
    }
  }

  const greeting = getGreeting();

  return (
    <div className="pb-8">
      {/* HERO — full-bleed terracotta gradient */}
      <section className="relative overflow-hidden rounded-b-[36px] bg-gradient-hero noise px-5 pb-10 pt-8 text-primary-foreground shadow-elevated">
        <FieldLines className="pointer-events-none absolute -bottom-2 left-0 right-0 h-24 w-full opacity-30" />

        <div className="relative flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] opacity-80">
              {greeting}
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold leading-tight">
              Aadi <span className="text-gold-soft">FarmOS</span>
            </h1>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20 backdrop-blur-md">
            <Sprout className="h-6 w-6" />
          </div>
        </div>

        <div className="relative mt-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] opacity-80">
            Total outstanding
          </p>
          <p className="mt-1 flex items-baseline font-display text-[56px] font-black leading-none tracking-tight">
            <IndianRupee className="mr-1 h-9 w-9 opacity-80" strokeWidth={2.5} />
            <span>{summaries ? totalDue.toLocaleString("en-IN") : "—"}</span>
          </p>
          <p className="mt-3 text-sm font-medium opacity-90">
            {summaries
              ? `${farmersWithDue} of ${farmers?.length ?? 0} farmer${farmers?.length === 1 ? "" : "s"} have pending dues`
              : "Loading your ledger…"}
          </p>
        </div>

        <div className="relative mt-6 grid grid-cols-2 gap-3">
          <MiniStat
            label="Farmers"
            value={farmers ? String(farmers.length) : "—"}
            icon={Users}
          />
          <MiniStat
            label="Collected"
            value={summaries ? formatCompactINR(totalCollected) : "—"}
            icon={Wallet}
          />
        </div>
      </section>

      {/* QUICK ACTIONS */}
      <section className="-mt-6 px-5">
        <div className="grid grid-cols-2 gap-3">
          <ActionTile
            to="/irrigation/new"
            icon={Droplets}
            title="New paani"
            sub="Bigha × rate"
            gradient="bg-gradient-ink"
          />
          <ActionTile
            to="/payments/new"
            icon={Banknote}
            title="Receive payment"
            sub="Cash · UPI · Bank"
            gradient="bg-gradient-gold"
            dark
          />
          <ActionTile
            to="/farmers/new"
            icon={Plus}
            title="Add farmer"
            sub="Name · village · rate"
            gradient="bg-gradient-olive"
          />
          <ActionTile
            to="/farmers"
            icon={Users}
            title="All farmers"
            sub={farmers ? `${farmers.length} on roll` : "—"}
            gradient="bg-gradient-cream"
            dark
          />
        </div>
      </section>

      {/* TOP DUES */}
      {summaries && farmers && farmers.length > 0 ? (
        <section className="mt-8 px-5">
          <div className="mb-3 flex items-end justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
                Khaata
              </p>
              <h2 className="font-display text-xl font-extrabold text-ink">
                Top dues
              </h2>
            </div>
            <Link
              to="/farmers"
              className="text-xs font-bold uppercase tracking-wider text-primary"
            >
              See all →
            </Link>
          </div>

          <ul className="space-y-2.5">
            {farmers
              .slice()
              .map((f) => ({ f, due: summaries.get(f.id)?.currentDue ?? 0 }))
              .filter((x) => x.due > 0)
              .sort((a, b) => b.due - a.due)
              .slice(0, 5)
              .map(({ f, due }) => (
                <li key={f.id}>
                  <Link
                    to="/farmers/$id"
                    params={{ id: f.id }}
                    className="flex items-center gap-3 rounded-3xl bg-surface p-4 shadow-card transition-transform active:scale-[0.99]"
                  >
                    <DueAvatar name={f.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-base font-bold text-ink">
                        {f.name}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-ink-muted">
                        Tap to view ledger
                      </p>
                    </div>
                    <div className="shrink-0 rounded-2xl bg-clay-soft px-3 py-2 text-right">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-primary/80">
                        Due
                      </p>
                      <p className="font-display text-base font-extrabold text-primary">
                        {formatINR(due)}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            {farmers.every((f) => (summaries.get(f.id)?.currentDue ?? 0) <= 0) ? (
              <li className="rounded-3xl border border-dashed border-border bg-surface px-4 py-8 text-center">
                <p className="font-display text-base font-bold text-ink">
                  All settled
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Shabaash — every farmer is up to date.
                </p>
              </li>
            ) : null}
          </ul>
        </section>
      ) : null}

      {/* OFFLINE FOOTER */}
      <section className="mt-8 px-5">
        <div className="flex items-center gap-3 rounded-3xl bg-surface/80 p-4 ring-1 ring-border/60">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-olive-soft text-olive">
            <Sprout className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-ink">
              100% offline
            </p>
            <p className="text-xs text-ink-muted">
              Sab data sirf is phone par. Install karein for full-screen experience.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function formatCompactINR(n: number) {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(1)}Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(1)}L`;
  if (n >= 1e3) return `₹${(n / 1e3).toFixed(1)}k`;
  return `₹${n}`;
}

import type { LucideIcon } from "lucide-react";

function MiniStat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
}) {
  return (
    <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20 backdrop-blur-md">
      <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider opacity-80">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <p className="mt-1 font-display text-xl font-extrabold tracking-tight">
        {value}
      </p>
    </div>
  );
}

function ActionTile({
  to,
  icon: Icon,
  title,
  sub,
  gradient,
  dark,
}: {
  to: string;
  icon: LucideIcon;
  title: string;
  sub: string;
  gradient: string;
  dark?: boolean;
}) {
  const textColor = dark ? "text-ink" : "text-primary-foreground";
  const subColor = dark ? "text-ink-muted" : "text-primary-foreground/80";
  const iconBg = dark
    ? "bg-ink/10 text-ink"
    : "bg-white/20 text-primary-foreground";
  return (
    <Link
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      to={to as any}
      className={`group relative flex h-32 flex-col justify-between overflow-hidden rounded-[28px] p-4 shadow-card transition-transform active:scale-[0.98] ${gradient} ${textColor}`}
    >
      <span
        className={`flex h-10 w-10 items-center justify-center rounded-2xl ${iconBg} backdrop-blur-md`}
      >
        <Icon className="h-5 w-5" strokeWidth={2.25} />
      </span>
      <div>
        <p className="font-display text-base font-extrabold leading-tight tracking-tight">
          {title}
        </p>
        <p className={`mt-0.5 text-[11px] font-medium ${subColor}`}>{sub}</p>
      </div>
    </Link>
  );
}

function DueAvatar({ name }: { name: string }) {
  const initials = name
    .split(" ")
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-ink font-display text-base font-extrabold text-primary-foreground">
      {initials || "?"}
    </div>
  );
}

function FieldLines({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 80"
      preserveAspectRatio="none"
      className={className}
      aria-hidden
    >
      <path
        d="M0 60 Q 100 20 200 60 T 400 60 L 400 80 L 0 80 Z"
        fill="white"
        opacity="0.08"
      />
      <path
        d="M0 70 Q 100 40 200 70 T 400 70 L 400 80 L 0 80 Z"
        fill="white"
        opacity="0.12"
      />
    </svg>
  );
}
