import path from "node:path";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import { apiBoundaries, baseConfig, webBoundaries } from "../eslint/index.js";

const noBoundaries = () => [];

async function violatedRules(fixture, file, boundaries) {
  const rootDir = path.join(import.meta.dirname, "fixtures", fixture);
  const eslint = new ESLint({
    cwd: rootDir,
    overrideConfigFile: true,
    overrideConfig: [...baseConfig(rootDir), ...boundaries(rootDir)],
  });
  const [result] = await eslint.lintFiles([file]);
  return result.messages.map((message) => message.ruleId);
}

describe("ESLint preset", () => {
  it.each([
    ["import cycle", "cycle", "src/a.ts", noBoundaries, ["import-x/no-cycle"]],
    [
      "module → other module's service",
      "api",
      "src/modules/donations/imports-service.ts",
      apiBoundaries,
      [],
    ],
    ["module → own internals", "api", "src/modules/ledger/ledger.service.ts", apiBoundaries, []],
    [
      "module → other module's internals",
      "api",
      "src/modules/donations/imports-repository.ts",
      apiBoundaries,
      ["boundaries/dependencies"],
    ],
    [
      "common → module",
      "api",
      "src/common/imports-module.ts",
      apiBoundaries,
      ["boundaries/dependencies"],
    ],
    ["app → feature", "web", "src/app/page.ts", webBoundaries, []],
    ["feature → lib", "web", "src/features/pledge/pledge.ts", webBoundaries, []],
    [
      "feature → app",
      "web",
      "src/features/pledge/imports-app.ts",
      webBoundaries,
      ["boundaries/dependencies"],
    ],
    [
      "component → feature",
      "web",
      "src/components/imports-feature.ts",
      webBoundaries,
      ["boundaries/dependencies"],
    ],
  ])("%s", async (_name, fixture, file, boundaries, expected) => {
    expect(await violatedRules(fixture, file, boundaries)).toEqual(expected);
  });
});
