import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  base: "/HOGRAZR-199x/",
  build: {
    outDir: "../docs",
    emptyOutDir: true,
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        jaguar: resolve(import.meta.dirname, "jaguar/index.html"),
      },
    },
  },
});
