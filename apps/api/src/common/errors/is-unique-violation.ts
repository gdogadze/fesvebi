import { Prisma } from "../../generated/prisma/client";

/** Whether the database refused a value that another row already has. */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
