import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "gita-website",
    compatibilityDate: "2026-12-14",
    compatibilityFlags: ["nodejs_compat"],
    observability: {
      enabled: true,
    },
  },
});
