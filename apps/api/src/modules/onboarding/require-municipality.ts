import { UnprocessableEntityException } from "@nestjs/common";
import type { Prisma } from "../../generated/prisma/client";

/** Refuses a request that names a municipality we do not have. */
export async function requireMunicipality(prisma: Prisma.TransactionClient, id: string) {
  if (!(await prisma.municipality.findUnique({ where: { id } }))) {
    throw new UnprocessableEntityException({ code: "MUNICIPALITY_NOT_FOUND" });
  }
}
