import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import react from "@astrojs/react";

import tailwind from "@astrojs/tailwind";
import partytown from "@astrojs/partytown";

// https://astro.build/config
export default defineConfig({
  site: "https://postdaddy.com",
  integrations: [
    sitemap({
      filter: (page) => !page.endsWith("/not-found/"),
    }),
    react(),
    tailwind({
      applyBaseStyles: false,
    }),
  ],
  server: {
    port: 8080,
    host: "postdaddy.internal",
  },
  output: "static",
});
