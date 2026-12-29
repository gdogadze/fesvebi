import type { Municipality, Prisma } from "../../src/generated/prisma/client";

let sequence = 0;

/** Creates a municipality with an obviously made-up name. */
export function createMunicipality(
  prisma: Prisma.TransactionClient,
  overrides: Partial<Municipality> = {},
): Promise<Municipality> {
  sequence += 1;
  return prisma.municipality.create({
    data: {
      id: `test-municipality-${sequence}`,
      nameKa: `სატესტო მუნიციპალიტეტი ${sequence}`,
      ...overrides,
    },
  });
}
