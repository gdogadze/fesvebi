import type { Prisma, School } from "../../src/generated/prisma/client";
import { createMunicipality } from "./municipality.factory";

let sequence = 0;

/** Creates a school with an obviously made-up name, with its organization and municipality. */
export async function createSchool(
  prisma: Prisma.TransactionClient,
  overrides: Partial<School> = {},
): Promise<School> {
  sequence += 1;
  const slug = overrides.slug ?? `test-school-${sequence}`;
  const name = overrides.name ?? `სატესტო სკოლა ${sequence}`;
  const organizationId = overrides.organizationId ?? (await createOrganization(prisma, slug, name));
  const municipalityId = overrides.municipalityId ?? (await createMunicipality(prisma)).id;
  return prisma.school.create({
    data: {
      registryCode: `test-code-${sequence}`,
      ...overrides,
      slug,
      name,
      organizationId,
      municipalityId,
      slugs: { create: { slug } },
    },
  });
}

async function createOrganization(prisma: Prisma.TransactionClient, slug: string, name: string) {
  const { id } = await prisma.organization.create({
    data: { id: `test-organization-${slug}`, slug, name, createdAt: new Date() },
  });
  return id;
}
