/**
 * On-brand skeleton loaders. Uses the shadcn Skeleton primitive under the
 * hood but with sand/clay-friendly rounding and spacing that mirrors the
 * real cards, so the transition from loading → loaded is imperceptible.
 */
import { Skeleton } from "@/components/ui/skeleton";

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <ul className="space-y-3" aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <li
          key={i}
          className="flex items-center gap-4 rounded-[28px] bg-surface p-4 shadow-card ring-1 ring-border/40"
        >
          <Skeleton className="h-14 w-14 shrink-0 rounded-2xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3 rounded-full" />
            <Skeleton className="h-3 w-1/2 rounded-full" />
          </div>
          <Skeleton className="h-11 w-16 shrink-0 rounded-2xl" />
        </li>
      ))}
    </ul>
  );
}

export function CardSkeleton({ className = "" }: { className?: string }) {
  return (
    <div
      className={
        "rounded-[28px] bg-surface p-5 shadow-card ring-1 ring-border/40 " + className
      }
      aria-hidden
    >
      <Skeleton className="h-4 w-24 rounded-full" />
      <Skeleton className="mt-3 h-8 w-40 rounded-full" />
      <Skeleton className="mt-2 h-3 w-32 rounded-full" />
    </div>
  );
}

export function StatGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <section className="grid grid-cols-2 gap-3" aria-hidden>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-3xl bg-surface p-4 shadow-card ring-1 ring-border/40"
        >
          <Skeleton className="h-9 w-9 rounded-2xl" />
          <Skeleton className="mt-3 h-3 w-16 rounded-full" />
          <Skeleton className="mt-2 h-5 w-24 rounded-full" />
        </div>
      ))}
    </section>
  );
}

export function TimelineSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <ul className="space-y-2" aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <li
          key={i}
          className="flex items-center gap-3 rounded-2xl bg-surface p-3 shadow-card ring-1 ring-border/40"
        >
          <Skeleton className="h-10 w-10 rounded-full" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-2/5 rounded-full" />
            <Skeleton className="h-3 w-1/3 rounded-full" />
          </div>
          <Skeleton className="h-4 w-16 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

export function ChartSkeleton({ height = 200 }: { height?: number }) {
  return (
    <div
      className="rounded-3xl bg-surface p-4 shadow-card ring-1 ring-border/40"
      aria-hidden
    >
      <Skeleton className="h-3 w-24 rounded-full" />
      <Skeleton className="mt-2 h-4 w-40 rounded-full" />
      <Skeleton
        className="mt-4 w-full rounded-2xl"
        style={{ height }}
      />
    </div>
  );
}
