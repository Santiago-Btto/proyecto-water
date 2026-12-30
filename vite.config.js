import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { APP_BRAND_NAME, APP_VARIANT, APP_VERSION } from "./src/appVersion.js";

function versionManifestPlugin() {
  const payload = JSON.stringify(
    { version: APP_VERSION, variant: APP_VARIANT },
    null,
    2
  );

  return {
    name: "reparto-version-manifest",
    configureServer(server) {
      server.middlewares.use("/version.json", (_req, res) => {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader(
          "Cache-Control",
          "no-store, no-cache, must-revalidate, max-age=0"
        );
        res.end(payload);
      });
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "version.json",
        source: payload,
      });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    versionManifestPlugin(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon-192.png", "icon-512.png"],
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallbackDenylist: [/^\/version\.json$/],
        runtimeCaching: [
          {
            urlPattern: /\/version\.json(\?.*)?$/,
            handler: "NetworkOnly",
          },
        ],
      },
      manifest: {
        name: `${APP_BRAND_NAME} · Reparto de Agua`,
        short_name: APP_BRAND_NAME,
        description: "Gestión de reparto de agua: clientes, recorridos, envases y caja.",
        theme_color: "#082C38",
        background_color: "#F2F8F9",
        display: "standalone",
        start_url: "/",
        scope: "/",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
});
