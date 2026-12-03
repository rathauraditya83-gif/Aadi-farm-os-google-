import type { ReactNode } from "react";

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  transparent?: boolean;
}

export function AppHeader({ title, subtitle, action, transparent }: AppHeaderProps) {
  return (
    <header
      className={
        "sticky top-0 z-30 " +
        (transparent
          ? "bg-transparent"
          : "bg-background/70 backdrop-blur-xl")
      }
    >
      <div className="mx-auto grid max-w-2xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-0.5 truncate text-sm font-medium text-ink-muted">
              {subtitle}
            </p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </header>
  );
}
