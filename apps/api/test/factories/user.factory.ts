import type { Prisma, User } from "../../src/generated/prisma/client";

let sequence = 0;

/** Creates a donor, unless `overrides` give a platform role. */
export function createUser(
  prisma: Prisma.TransactionClient,
  overrides: Partial<User> = {},
): Promise<User> {
  sequence += 1;
  return prisma.user.create({
    data: {
      id: `test-user-${sequence}`,
      name: "",
      email: `user-${sequence}@example.com`,
      emailVerified: true,
      ...overrides,
    },
  });
}
