import { z } from "zod";

const MAX_LIMIT = 100;

/** The query of a list that is read in pages: `?cursor=&limit=`. */
export const pageQuerySchema = z.object({
  /** `nextCursor` of the previous page. Without it the list starts from the beginning. */
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(20),
});

export function pageSchema<Item extends z.ZodType>(item: Item) {
  return z.object({
    items: z.array(item),
    /** `null` on the last page. */
    nextCursor: z.string().nullable(),
  });
}
