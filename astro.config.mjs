// @ts-check
import { defineConfig } from "astro/config";
import wix from "@wix/astro";
import tailwind from "@astrojs/tailwind";
import react from "@astrojs/react";
import cloudflare from "@astrojs/cloudflare";

// https://astro.build/config
export default defineConfig({
  output: "server",
  integrations: [wix(), tailwind(), react()],

  image: {
    domains: ["static.wixstatic.com"],
  },

  adapter: cloudflare({
    platformProxy: {
      enabled: false,
    },
  }),
});
