/**
 * Pathless layout route — wraps every in-app page with the navigation shell,
 * the splash gate (boots Dexie + registers SW), and consistent safe-area padding.
 *
 * Children render inside <Outlet />. URLs under this layout omit the
 * "_app" segment (e.g. /irrigation, /labour).
 */

import { Outlet, createFileRoute } from "@tanstack/react-router";
import { BottomNav } from "@/components/layout/BottomNav";
import { SplashScreen } from "@/components/layout/SplashScreen";
import { useAppReady } from "@/hooks/use-app-ready";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  const { ready, error } = useAppReady();

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-6 text-center">
        <div className="max-w-sm">
          <h1 className="font-display text-xl font-semibold text-destructive">
            Database unavailable
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Aadi FarmOS could not open local storage. Reload the app or reinstall.
          </p>
          <p className="mt-3 break-words text-xs text-muted-foreground/80">
            {error.message}
          </p>
        </div>
      </div>
    );
  }

  if (!ready) return <SplashScreen />;

  return (
    <div className="relative min-h-dvh bg-background">
      <main className="mx-auto max-w-2xl pb-[calc(env(safe-area-inset-bottom)+76px)]">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}
