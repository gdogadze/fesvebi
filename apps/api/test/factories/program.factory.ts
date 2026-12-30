import type { Prisma, ScholarshipProgram } from "../../src/generated/prisma/client";

/** Creates the scholarship program of a school. */
export function createProgram(
  prisma: Prisma.TransactionClient,
  { schoolId, ...overrides }: Pick<ScholarshipProgram, "schoolId"> & Partial<ScholarshipProgram>,
): Promise<ScholarshipProgram> {
  return prisma.scholarshipProgram.create({
    data: {
      schoolId,
      slug: "test-program",
      title: "სატესტო პროგრამა",
      description: "სატესტო აღწერა",
      ...overrides,
    },
  });
}
