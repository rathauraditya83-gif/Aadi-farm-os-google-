/**
 * Boots the Dexie database, ensures the singleton AppMeta row exists,
 * and registers the PWA service worker. Returns `ready` once safe to render.
 */

import { useEffect, useState } from "react";
import { getDbOrNull, SCHEMA_VERSION } from "@/lib/db/client";
import { getRepositories } from "@/lib/db/repositories";
import { registerServiceWorker } from "@/lib/pwa/register";

export function useAppReady(): { ready: boolean; error: Error | null } {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const db = getDbOrNull();
        if (!db) {
          // SSR / unsupported env — nothing to boot.
          if (!cancelled) setReady(true);
          return;
        }
        await db.open();

        const repos = getRepositories();
        const meta = await repos.meta.raw.get("singleton");
        if (!meta) {
          await repos.meta.put({
            id: "singleton",
            createdAt: Date.now(),
            updatedAt: Date.now(),
            deletedAt: null,
            currency: "INR",
            language: "hi",
            schemaVersion: SCHEMA_VERSION,
          });
        }

        // Fire-and-forget; SW registration must not block UI.
        void registerServiceWorker();

        if (!cancelled) setReady(true);
      } catch (err) {
        console.error("[aadi-farmos] boot failed", err);
        if (!cancelled) setError(err instanceof Error ? err : new Error(String(err)));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { ready, error };
}
