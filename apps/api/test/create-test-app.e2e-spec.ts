import { afterEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "./create-test-app";
import { createMunicipality } from "./factories/municipality.factory";

describe("createTestApp", () => {
  const started: TestApp[] = [];

  async function start(): Promise<TestApp> {
    const test = await createTestApp();
    started.push(test);
    return test;
  }

  afterEach(async () => {
    await Promise.all(started.splice(0).map(({ app }) => app.close()));
  });

  it("gives every app its own migrated database", async () => {
    const [first, second] = [await start(), await start()];

    const municipality = await createMunicipality(first.prisma);

    expect(await first.prisma.municipality.findMany()).toEqual([municipality]);
    expect(await second.prisma.municipality.count()).toBe(0);
  });
});
