import { fileURLToPath } from "node:url";
import { viewFormatPlugin } from "./src/i18n/view-format-plugin.mjs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { renderPdaTestHtml } from "./src/pda-test-static.mjs";

function pdaTestStaticPage() {
  let configuredApi = "";
  return {
    configResolved(config) { configuredApi = config.env.VITE_API_BASE_URL || ""; },
    generateBundle() { this.emitFile({ type: "asset", fileName: "pda-test/index.html", source: renderPdaTestHtml(configuredApi) }); },
    name: "pda-test-static-page",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0];
        if (path !== "/pda-test" && path !== "/pda-test/") {
          next();
          return;
        }

        res.statusCode = 200;
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(renderPdaTestHtml(configuredApi));
      });
    },
  };
}

export default defineConfig({
  resolve: { alias: {
    "@trade-locale/core": fileURLToPath(new URL("./src/i18n/locale.mjs", import.meta.url)),
    "@trade-locale/host": fileURLToPath(new URL("./src/i18n/localized-host.mjs", import.meta.url)),
    "@trade-locale/jsx-runtime": fileURLToPath(new URL("./src/i18n/jsx-runtime.mjs", import.meta.url)),
    "@trade-locale/jsx-dev-runtime": fileURLToPath(new URL("./src/i18n/jsx-dev-runtime.mjs", import.meta.url)),
  } },
  plugins: [pdaTestStaticPage(), viewFormatPlugin(), react({ jsxImportSource: "@trade-locale" })],
  server: {
    host: "127.0.0.1",
    port: 3000,
    strictPort: true,
  },
});
