import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Nest's dependency injection needs decorator metadata, which SWC emits.
  plugins: [swc.vite()],
  test: {
    include: ["src/**/*.{spec,e2e-spec}.ts"],
    // Nothing listens on port 1: tests that need a database must bring their own.
    env: { DATABASE_URL: "postgresql://test:test@127.0.0.1:1/test" },
    silent: "passed-only",
  },
});
