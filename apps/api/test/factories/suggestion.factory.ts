import type { Prisma, SchoolSuggestion } from "../../src/generated/prisma/client";

let sequence = 0;

/** Creates a suggestion of a school with an obviously made-up name and nothing else. */
export function createSuggestion(
  prisma: Prisma.TransactionClient,
  overrides: Partial<SchoolSuggestion> = {},
): Promise<SchoolSuggestion> {
  sequence += 1;
  return prisma.schoolSuggestion.create({
    data: { schoolName: `სატესტო სკოლა ${sequence}`, ...overrides },
  });
}
