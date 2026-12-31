import type { PrismaService } from "../src/common/prisma.service";

/** How many queries of the test database stand behind a lock now. */
export async function countLockWaits(prisma: PrismaService): Promise<number> {
  const waiting = await prisma.$queryRaw<unknown[]>`
    SELECT 1 FROM pg_stat_activity
    WHERE datname = current_database() AND wait_event_type = 'Lock'`;
  return waiting.length;
}
