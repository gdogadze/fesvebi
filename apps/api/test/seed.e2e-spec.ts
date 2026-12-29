import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { municipalities, seedMunicipalities } from "../prisma/municipalities";
import { createTestApp, type TestApp } from "./create-test-app";

describe("seedMunicipalities", () => {
  let test: TestApp;

  beforeEach(async () => {
    test = await createTestApp();
  });

  afterEach(() => test.app.close());

  function storedMunicipalities() {
    return test.prisma.municipality.findMany({ orderBy: { id: "asc" } });
  }

  it("stores all 69 registered municipalities", async () => {
    await seedMunicipalities(test.prisma);

    const stored = await storedMunicipalities();
    expect(stored).toHaveLength(69);
    expect(stored).toEqual(expect.arrayContaining(municipalities));
  });

  it("changes nothing when it runs again", async () => {
    await seedMunicipalities(test.prisma);
    const afterFirstRun = await storedMunicipalities();

    await seedMunicipalities(test.prisma);

    expect(await storedMunicipalities()).toEqual(afterFirstRun);
  });
});
