import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Nest's dependency injection needs decorator metadata, which SWC emits.
  plugins: [swc.vite()],
  test: {
    include: ["src/**/*.{spec,e2e-spec}.ts"],
    silent: "passed-only",
  },
});
