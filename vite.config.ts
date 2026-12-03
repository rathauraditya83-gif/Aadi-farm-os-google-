// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";
import type { UserConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

type RolldownOnwarn = NonNullable<
  NonNullable<NonNullable<UserConfig["build"]>["rolldownOptions"]>["onwarn"]
>;

const ignoreModuleLevelDirective: RolldownOnwarn = (warning, warn) => {
  if (
    warning.code === "MODULE_LEVEL_DIRECTIVE" ||
    warning.message.includes("[MODULE_LEVEL_DIRECTIVE]")
  ) {
    return;
  }
  warn(warning);
};

const nitroConfig = {
  preset: "node-server",
  rolldownConfig: {
    onwarn: ignoreModuleLevelDirective,
  },
} as const;

export default defineConfig({
  nitro: nitroConfig as { preset: string },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    build: {
      rolldownOptions: {
        onwarn: ignoreModuleLevelDirective,
      },
    },
    server: {
      host: "0.0.0.0",
      port: 3000,
      allowedHosts: true,
    },
    plugins: [
      mcpPlugin(),
      VitePWA({
        // Generated SW served at /sw.js. Our guarded wrapper in src/lib/pwa/register.ts
        // is the only registrar — never auto-inject.
        strategies: "generateSW",
        registerType: "autoUpdate",
        injectRegister: null,
        filename: "sw.js",
        manifest: false, // we ship a hand-tuned /public/manifest.webmanifest
        devOptions: { enabled: false },
        workbox: {
          globPatterns: ["**/*.{js,css,html,svg,png,ico,webp,woff2}"],
          navigateFallback: "/index.html",
          navigateFallbackDenylist: [/^\/api\//, /^\/~oauth/, /^\/sitemap\.xml/, /^\/robots\.txt/],
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              // HTML navigations — always try the network first so updates ship fast.
              urlPattern: ({ request }) => request.mode === "navigate",
              handler: "NetworkFirst",
              options: {
                cacheName: "aadi-html",
                networkTimeoutSeconds: 4,
                expiration: { maxEntries: 32, maxAgeSeconds: 60 * 60 * 24 * 7 },
              },
            },
            {
              // Hashed build assets — safe to cache aggressively.
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin && /\.(?:js|css|woff2?)$/.test(url.pathname),
              handler: "CacheFirst",
              options: {
                cacheName: "aadi-assets",
                expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 60 },
              },
            },
            {
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin && /\.(?:png|jpg|jpeg|svg|webp|ico)$/.test(url.pathname),
              handler: "CacheFirst",
              options: {
                cacheName: "aadi-images",
                expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 60 },
              },
            },
            {
              // Google Fonts — runtime cache so first launch online primes them
              // and later launches work offline.
              urlPattern: ({ url }) => url.origin === "https://fonts.gstatic.com",
              handler: "CacheFirst",
              options: {
                cacheName: "aadi-google-fonts",
                expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
      }),
    ],
  },
});
