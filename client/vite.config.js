import { defineConfig, loadEnv } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";
import react from "@vitejs/plugin-react";
import topLevelAwait from "vite-plugin-top-level-await";
import path from "path";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    root: "src",
    build: {
      // Relative to the root
      outDir: "../dist",
    },
    plugins: [
      react({
        include: "**/*.{jsx,tsx}",
      }),
      viteStaticCopy({
        targets: [
          {
            src: env.DEV_REMOTE
              ? "../static/config-remote.json"
              : "../static/config-local.json",
            dest: ".",
            rename: "config.json",
          },
        ],
      }),
      topLevelAwait({
        promiseExportName: "__tla",
        promiseImportName: (i) => `__tla_${i}`,
      }),
      tsconfigPaths(),
    ],
    publicDir: "../public",
    server: {
      port: 8081,
      host: "app.postdaddy.internal",
      strictPort: true,
      https: false,
      cors: false,
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
