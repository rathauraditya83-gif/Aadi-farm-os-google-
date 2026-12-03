/**
 * Branded splash overlay — full-bleed terracotta gradient with brand wordmark.
 */

interface SplashScreenProps {
  tagline?: string;
}

export function SplashScreen({ tagline = "Har Kisan Ka Digital Saathi" }: SplashScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-gradient-hero noise text-primary-foreground"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      <div className="animate-float-soft flex h-28 w-28 items-center justify-center rounded-[32px] bg-white/15 ring-1 ring-white/30 backdrop-blur-md shadow-elevated">
        <span className="font-display text-5xl font-black tracking-tight">आ</span>
      </div>
      <div className="px-6 text-center">
        <h1 className="font-display text-4xl font-black tracking-tight">
          Aadi <span className="text-gold-soft">FarmOS</span>
        </h1>
        <p className="mt-2 text-sm font-medium opacity-90">{tagline}</p>
      </div>
      <div className="mt-2 h-1 w-32 overflow-hidden rounded-full bg-white/20">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-white/80" />
      </div>
    </div>
  );
}
