/**
 * Consistent, on-brand empty state: soft chip icon + heading + subtitle
 * + optional CTA. Reused wherever a module has zero records.
 */
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface Props {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  tone?: "primary" | "olive" | "gold" | "ink";
  className?: string;
}

const TONE: Record<NonNullable<Props["tone"]>, string> = {
  primary: "bg-clay-soft text-primary",
  olive: "bg-olive-soft text-olive",
  gold: "bg-gold-soft text-gold",
  ink: "bg-ink/10 text-ink",
};

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  tone = "primary",
  className = "",
}: Props) {
  return (
    <div
      className={
        "rounded-[28px] bg-surface px-6 py-12 text-center shadow-card ring-1 ring-border/40 " +
        className
      }
    >
      <div
        className={`mx-auto flex h-16 w-16 items-center justify-center rounded-3xl ${TONE[tone]}`}
        aria-hidden
      >
        <Icon className="h-7 w-7" strokeWidth={2.25} />
      </div>
      <p className="mt-4 font-display text-xl font-extrabold text-ink">{title}</p>
      {description ? (
        <p className="mx-auto mt-1 max-w-xs text-sm text-ink-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}
