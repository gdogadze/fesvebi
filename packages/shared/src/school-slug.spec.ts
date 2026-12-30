import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { firstFreeSlug, schoolSlugSchema, slugFromName } from "./school-slug.js";

describe("schoolSlugSchema", () => {
  it.each(["abc", "k-testis-n1-sajaro-skola", "a".repeat(60)])("accepts %s", (slug) => {
    expect(schoolSlugSchema.parse(slug)).toBe(slug);
  });

  it.each(["ab", "a".repeat(61), "Skola", "სკოლა", "a_b", "a b", "-abc", "abc-", "a--b", "apply"])(
    "refuses %j",
    (slug) => {
      expect(schoolSlugSchema.safeParse(slug).success).toBe(false);
    },
  );
});

describe("slugFromName", () => {
  it.each([
    ["სატესტო სკოლა", "satesto-skola"],
    ["ქ. ტესტის №1 საჯარო სკოლა", "k-testis-no1-sajaro-skola"],
    ["სსიპ „ჭყვიშის – N12“ სკოლა", "ssip-chqvishis-n12-skola"],
    ["აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ", "abgdevztiklmnopzhrstupkghqshchtsdztschkhjh"],
    ["ᲡᲐᲢᲔᲡᲢᲝ ᲡᲙᲝᲚᲐ", "satesto-skola"],
    ["Test École", "test-ecole"],
  ])("writes %s as %s", (name, slug) => {
    expect(slugFromName(name)).toBe(slug);
  });

  it.each([
    ["", "skola"],
    ["Школа", "skola"],
    ["№", "skola-no"],
    ["7", "skola-7"],
  ])("completes %j, which leaves too little, to %s", (name, slug) => {
    expect(slugFromName(name)).toBe(slug);
  });
});

describe("firstFreeSlug", () => {
  it("keeps a slug that nobody has", () => {
    expect(firstFreeSlug("satesto-skola", new Set(["satesto-skola-2"]))).toBe("satesto-skola");
  });

  it("adds the first free number to a taken one", () => {
    const taken = new Set(["satesto-skola", "satesto-skola-2", "satesto-skola-4"]);

    expect(firstFreeSlug("satesto-skola", taken)).toBe("satesto-skola-3");
  });

  it("does not give out the name of a page", () => {
    expect(firstFreeSlug("apply", new Set())).toBe("apply-2");
  });

  it("gives every school a valid slug of its own, whatever the names are", async () => {
    const names = fc.string({ unit: fc.constantFrom(..."აჭხ აz7-№é", "apply"), maxLength: 200 });
    await fc.assert(
      fc.property(fc.array(names, { maxLength: 30 }), (schools) => {
        const taken = new Set<string>();
        for (const name of schools) {
          const slug = firstFreeSlug(slugFromName(name), taken);
          expect(schoolSlugSchema.safeParse(slug).success).toBe(true);
          expect(taken.has(slug)).toBe(false);
          taken.add(slug);
        }
      }),
    );
  });
});
