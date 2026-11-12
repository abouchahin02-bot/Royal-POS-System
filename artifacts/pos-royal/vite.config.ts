import { defineConfig } from "vite";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

const rawPort = process.env.PORT;

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH;

if (!basePath) {
  throw new Error(
    "BASE_PATH environment variable is required but was not provided.",
  );
}

function serviceWorkerPlugin(appBasePath: string): Plugin {
  return {
    name: "royal-pos-service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      const basePrefix = appBasePath.endsWith("/") ? appBasePath : `${appBasePath}/`;
      const buildAssets = Object.values(bundle)
        .filter((output) =>
          output.type === "chunk" ||
          (output.type === "asset" && /\.(css|svg|png|jpe?g|webp|woff2?)$/i.test(output.fileName)),
        )
        .map((output) => `${basePrefix}${output.fileName}`);
      const precacheUrls = [...new Set([
        basePrefix,
        `${basePrefix}index.html`,
        `${basePrefix}manifest.webmanifest`,
        `${basePrefix}favicon.svg`,
        `${basePrefix}pwa-icon.svg`,
        ...buildAssets,
      ])];
      const cacheVersion = createHash("sha256")
        .update(precacheUrls.join("\n"))
        .digest("hex")
        .slice(0, 10);
      const sourcePath = path.resolve(import.meta.dirname, "src/service-worker.js");
      const source = readFileSync(sourcePath, "utf8")
        .replace("__CACHE_NAME__", JSON.stringify(`royal-pos-shell-${cacheVersion}`))
        .replace("__PRECACHE_URLS__", JSON.stringify(precacheUrls))
        .replace("__APP_SHELL_PATH__", JSON.stringify(`${basePrefix}index.html`))
        .replace("__APP_BASE_PATH__", JSON.stringify(basePrefix));

      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source,
      });
    },
  };
}

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
    serviceWorkerPlugin(basePath),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, ".."),
            }),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
