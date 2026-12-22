import type { Municipality } from "../../src/generated/prisma/client";
import type { PrismaService } from "../../src/common/prisma.service";

let sequence = 0;

/** Creates a municipality with an obviously made-up name. */
export function createMunicipality(
  prisma: PrismaService,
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
