import type { z } from "zod";
import type { pageQuerySchema } from "@fesvebi/shared/pagination";

/**
 * The part of a Prisma query that reads one page, the newest first, and one row more. The cursor
 * is the first row of the next page, not the last one of this page. That one may leave a filtered
 * list in the meantime, and skipping it would skip another.
 */
export function newestFirst({ cursor, limit }: z.infer<typeof pageQuerySchema>) {
  return {
    orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
    cursor: cursor ? { id: cursor } : undefined,
    take: limit + 1,
  };
}

/** Turns the rows of a `newestFirst` query into the response. */
export function toPage<Row extends { id: string }, Item>(
  rows: Row[],
  limit: number,
  toItem: (row: Row) => Item,
): { items: Item[]; nextCursor: string | null } {
  return { items: rows.slice(0, limit).map(toItem), nextCursor: rows[limit]?.id ?? null };
}
