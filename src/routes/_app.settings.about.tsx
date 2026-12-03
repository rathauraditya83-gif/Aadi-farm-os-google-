import { createFileRoute } from "@tanstack/react-router";
import { HeartHandshake, Leaf, ShieldCheck, WifiOff } from "lucide-react";
import { SubHeader } from "@/components/layout/SubHeader";

export const Route = createFileRoute("/_app/settings/about")({
  head: () => ({ meta: [{ title: "About — Aadi FarmOS" }] }),
  component: AboutPage,
});

const APP_VERSION = "1.0.0";

function AboutPage() {
  return (
    <>
      <SubHeader title="About" subtitle="Aadi FarmOS" fallbackTo="/settings" />
      <div className="space-y-4 px-4 py-4">
        <section className="rounded-3xl bg-gradient-hero p-6 text-center text-primary-foreground shadow-card">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-white/20 backdrop-blur">
            <Leaf className="h-8 w-8" strokeWidth={2.25} />
          </div>
          <h1 className="mt-3 font-display text-2xl font-black tracking-tight">
            Aadi FarmOS
          </h1>
          <p className="text-sm font-medium opacity-90">Har Kisan Ka Digital Saathi</p>
          <p className="mt-3 inline-block rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-widest">
            v{APP_VERSION}
          </p>
        </section>

        <Card icon={WifiOff} title="Works offline">
          Every farmer, irrigation and payment is stored on your device. No
          internet required after installation.
        </Card>
        <Card icon={ShieldCheck} title="Private by design">
          Your data never leaves your phone. There is no cloud sync, no
          analytics tracking, and no account.
        </Card>
        <Card icon={HeartHandshake} title="Built for Indian farmers">
          Warm, calm design. Hindi-friendly labels. Made to feel like a paper
          khaata — only faster.
        </Card>

        <section className="rounded-3xl bg-surface p-4 text-center shadow-card ring-1 ring-border/40">
          <p className="text-xs text-ink-muted">
            Aadi FarmOS · Offline-first PWA · Made with care in India
          </p>
        </section>
      </div>
    </>
  );
}

function Card({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Leaf;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex gap-3 rounded-3xl bg-surface p-4 shadow-card ring-1 ring-border/40">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-olive-soft text-olive">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <h3 className="font-display text-base font-extrabold text-ink">{title}</h3>
        <p className="text-sm text-ink-muted">{children}</p>
      </div>
    </section>
  );
}
