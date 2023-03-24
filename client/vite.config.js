import { defineConfig, loadEnv } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";
import react from "@vitejs/plugin-react";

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
    ],
    publicDir: "../public",
    server: {
      port: 8081,
      host: "app.postdaddy.internal",
      strictPort: true,
      https: false,
      cors: false,
    },
  };
});
