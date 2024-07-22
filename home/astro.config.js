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
    partytown({
      config: {
        resolveUrl: (url, location) => {
          const proxiedHosts = [
            "googletagmanager.com",
            "connect.facebook.net",
            "googleads.g.doubleclick.net",
          ];

          if (proxiedHosts.includes(url.hostname)) {
            const proxyUrl = new URL(location.origin);
            proxyUrl.searchParams.append("url", url.href);
            return proxyUrl;
          }

          return url;
        },
        forward: ["dataLayer.push", "fbq"],
      },
    }),
  ],
  server: {
    port: 8080,
    host: "postdaddy.internal",
  },
  output: "static",
});
