import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    silent: "passed-only",
    // Only with --coverage, which `pnpm test` adds. A run of a single file does not need it.
    coverage: {
      include: ["src/modules/{donations,ledger}/**/*.ts"],
      exclude: ["**/*.spec.ts", "**/*.e2e-spec.ts"],
      reporter: ["text"],
      thresholds: { statements: 90, branches: 90, functions: 90, lines: 90 },
    },
    projects: [
      {
        // Nest's dependency injection needs decorator metadata, which SWC emits.
        plugins: [swc.vite()],
        test: { name: "unit", include: ["src/**/*.spec.ts"] },
      },
      {
        plugins: [swc.vite()],
        test: {
          name: "integration",
          include: ["{src,test}/**/*.e2e-spec.ts"],
          globalSetup: ["test/database.global-setup.ts", "test/storage.global-setup.ts"],
        },
      },
    ],
  },
});
