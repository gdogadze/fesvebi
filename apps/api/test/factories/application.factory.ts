import type { Prisma, SchoolApplication } from "../../src/generated/prisma/client";
import { createFile } from "./file.factory";
import { createMunicipality } from "./municipality.factory";

let sequence = 0;

/** Creates a submitted application with obviously made-up details and a letter of its own. */
export async function createApplication(
  prisma: Prisma.TransactionClient,
  overrides: Partial<SchoolApplication> = {},
): Promise<SchoolApplication> {
  sequence += 1;
  const municipalityId = overrides.municipalityId ?? (await createMunicipality(prisma)).id;
  const authorizationLetterFileId =
    overrides.authorizationLetterFileId ?? (await createFile(prisma)).id;
  return prisma.schoolApplication.create({
    data: {
      schoolName: `სატესტო სკოლა ${sequence}`,
      registryCode: String(sequence).padStart(9, "0"),
      contactName: "სატესტო კონტაქტი",
      contactEmail: `contact-${sequence}@example.com`,
      ...overrides,
      municipalityId,
      authorizationLetterFileId,
    },
  });
}
