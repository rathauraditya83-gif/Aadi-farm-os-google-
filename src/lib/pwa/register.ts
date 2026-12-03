/**
 * Guarded PWA service-worker registration.
 *
 * Rules (per Lovable PWA skill):
 *   - Never register in dev, Lovable preview hosts, iframes, or when ?sw=off.
 *   - In those contexts, actively unregister any stale /sw.js registration
 *     so old caches don't keep the page on a broken build.
 *   - The wrapper is the only registrar — `injectRegister: null` is set in
 *     vite.config so vite-plugin-pwa never injects its own.
 */

const SW_URL = "/sw.js";

function isPreviewHost(host: string): boolean {
  return (
    host.startsWith("id-preview--") ||
    host.startsWith("preview--") ||
    host === "lovableproject.com" ||
    host.endsWith(".lovableproject.com") ||
    host === "lovableproject-dev.com" ||
    host.endsWith(".lovableproject-dev.com") ||
    host === "beta.lovable.dev" ||
    host.endsWith(".beta.lovable.dev")
  );
}

function shouldRegister(): boolean {
  if (typeof window === "undefined") return false;
  if (!("serviceWorker" in navigator)) return false;
  if (!import.meta.env.PROD) return false;
  try {
    if (window.self !== window.top) return false;
  } catch {
    return false; // cross-origin iframe access throws → treat as iframe
  }
  const url = new URL(window.location.href);
  if (url.searchParams.get("sw") === "off") return false;
  if (isPreviewHost(url.hostname)) return false;
  return true;
}

async function unregisterMatching(): Promise<void> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      regs
        .filter((r) => {
          const url = r.active?.scriptURL ?? r.installing?.scriptURL ?? r.waiting?.scriptURL ?? "";
          return url.endsWith(SW_URL);
        })
        .map((r) => r.unregister()),
    );
  } catch (err) {
    console.warn("[aadi-farmos] SW unregister failed", err);
  }
}

export async function registerServiceWorker(): Promise<void> {
  if (!shouldRegister()) {
    await unregisterMatching();
    return;
  }
  try {
    await navigator.serviceWorker.register(SW_URL, { scope: "/" });
  } catch (err) {
    console.warn("[aadi-farmos] SW registration failed", err);
  }
}
