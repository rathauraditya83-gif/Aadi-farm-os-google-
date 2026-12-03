/**
 * Floating back-button header for detail and form pages.
 */

import { ChevronLeft } from "lucide-react";
import { useRouter } from "@tanstack/react-router";
import type { ReactNode } from "react";

interface Props {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  fallbackTo?: string;
}

export function SubHeader({ title, subtitle, action, fallbackTo = "/" }: Props) {
  const router = useRouter();
  return (
    <header className="sticky top-0 z-30 bg-background/75 backdrop-blur-xl">
      <div className="mx-auto grid max-w-2xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => {
            if (window.history.length > 1) router.history.back();
            else router.navigate({ to: fallbackTo });
          }}
          aria-label="Back"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-card transition-transform active:scale-95"
        >
          <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate font-display text-lg font-bold tracking-tight text-ink">
            {title}
          </h1>
          {subtitle ? (
            <p className="truncate text-xs font-medium text-ink-muted">
              {subtitle}
            </p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </header>
  );
}
