import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bell,
  ChevronRight,
  Database,
  Info,
  LifeBuoy,
  Palette,
  Settings2,
  Shield,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";

export const Route = createFileRoute("/_app/settings/")({
  head: () => ({ meta: [{ title: "Settings — Aadi FarmOS" }] }),
  component: SettingsIndexPage,
});

function SettingsIndexPage() {
  return (
    <>
      <AppHeader title="Settings" subtitle="Configure your Aadi FarmOS" />
      <div className="space-y-4 px-4 py-4">
        <Group title="General">
          <Row
            icon={Settings2}
            label="General"
            hint="Language, currency, defaults"
            to="/settings/about"
          />
          <Row
            icon={Database}
            label="Data Management"
            hint="Backup, restore, stats"
            to="/settings/data"
          />
        </Group>
        <Group title="Appearance & alerts">
          <Row icon={Palette} label="Appearance" hint="Warm theme, cream & clay" to="/settings/about" />
          <Row icon={Bell} label="Notifications" hint="Reminders & tips" to="/settings/about" />
        </Group>
        <Group title="Privacy & support">
          <Row icon={Shield} label="Security" hint="Offline, on this device only" to="/settings/about" />
          <Row icon={ShieldCheck} label="Privacy" hint="No cloud, no tracking" to="/settings/about" />
          <Row icon={LifeBuoy} label="Support" hint="How to reach us" to="/settings/about" />
          <Row icon={Info} label="About Aadi FarmOS" hint="Version & credits" to="/settings/about" />
        </Group>
      </div>
    </>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="px-2 pb-2 text-[11px] font-bold uppercase tracking-widest text-ink-muted">
        {title}
      </h2>
      <ul className="overflow-hidden rounded-[24px] bg-surface shadow-card ring-1 ring-border/40">
        {children}
      </ul>
    </section>
  );
}

function Row({
  icon: Icon,
  label,
  hint,
  to,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  to: string;
}) {
  return (
    <li className="border-b border-border/50 last:border-b-0">
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <Link to={to as any} className="flex items-center gap-3 px-4 py-3.5 active:bg-muted/40">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-clay-soft text-primary">
          <Icon className="h-5 w-5" strokeWidth={2.25} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-[15px] font-bold text-ink">{label}</span>
          {hint ? <span className="block truncate text-xs text-ink-muted">{hint}</span> : null}
        </span>
        <ChevronRight className="h-5 w-5 text-ink-muted" />
      </Link>
    </li>
  );
}
