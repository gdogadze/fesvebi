import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    silent: "passed-only",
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
