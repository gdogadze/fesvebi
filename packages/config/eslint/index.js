import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import { createTypeScriptImportResolver } from "eslint-import-resolver-typescript";
import boundaries from "eslint-plugin-boundaries";
import { importX } from "eslint-plugin-import-x";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

/**
 * Rules shared by every workspace.
 * @param {string} rootDir absolute path of the workspace (`import.meta.dirname`)
 */
export function baseConfig(rootDir) {
  return defineConfig(
    globalIgnores(["**/dist/", "**/generated/", "**/.next/", "**/coverage/", "**/.turbo/"]),
    js.configs.recommended,
    {
      languageOptions: { globals: globals.node },
      plugins: { "import-x": importX },
      settings: {
        // Without these the plugin does not follow imports into TypeScript files.
        ...importX.flatConfigs.typescript.settings,
        "import-x/resolver-next": [createTypeScriptImportResolver({ project: rootDir })],
      },
      rules: { "import-x/no-cycle": "error" },
    },
    {
      files: ["**/*.{ts,tsx}"],
      extends: [tseslint.configs.recommendedTypeChecked],
      languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: rootDir } },
      rules: { "@typescript-eslint/no-non-null-assertion": "error" },
    },
    prettier,
  );
}

/**
 * NestJS layout (design doc §5.1): a module reaches another module only through its
 * `*.service.ts` or `*.module.ts`, and `common/` never depends on a module.
 * @param {string} rootDir
 */
export function apiBoundaries(rootDir) {
  return boundariesConfig(
    rootDir,
    {
      "boundaries/elements": [
        { type: "common", pattern: "src/common", partialMatch: false },
        { type: "module", pattern: "src/modules/*", partialMatch: false },
      ],
      "boundaries/files": [{ pattern: "src/modules/*/*.{service,module}.ts", category: "public" }],
    },
    [
      { from: { element: { type: "module" } }, allow: { to: { element: { type: "common" } } } },
      {
        from: { element: { type: "module" } },
        allow: { to: { element: { type: "module" }, file: { categories: "public" } } },
      },
    ],
  );
}

/**
 * Next.js layout (design doc §5.2): `app/` composes features; nothing depends on `app/`,
 * and shared components and `lib/` never depend on a feature.
 * @param {string} rootDir
 */
export function webBoundaries(rootDir) {
  const allow = (from, to) => ({
    from: { element: { type: from } },
    allow: { to: { element: { types: to } } },
  });
  return boundariesConfig(
    rootDir,
    {
      "boundaries/elements": [
        { type: "app", pattern: "src/app", partialMatch: false },
        { type: "feature", pattern: "src/features/*", partialMatch: false },
        { type: "component", pattern: "src/components", partialMatch: false },
        { type: "lib", pattern: "src/lib", partialMatch: false },
      ],
    },
    [
      allow("app", ["feature", "component", "lib"]),
      allow("feature", ["feature", "component", "lib"]),
      allow("component", ["lib"]),
    ],
  );
}

function boundariesConfig(rootDir, settings, policies) {
  return defineConfig({
    files: ["src/**/*.{ts,tsx}"],
    plugins: { boundaries },
    settings: {
      ...settings,
      "boundaries/root-path": rootDir,
      "import/resolver": { typescript: { project: rootDir } },
    },
    rules: { "boundaries/dependencies": ["error", { default: "disallow", policies }] },
  });
}
