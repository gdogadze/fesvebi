import { schoolSearchQuerySchema } from "@fesvebi/shared/school-search";
import type { z } from "zod";

const searchSchema = schoolSearchQuerySchema.omit({ limit: true });

/** What the address of `/schools` holds. */
export type SchoolSearch = z.infer<typeof searchSchema>;

/** Anyone can write anything into an address. What makes no sense shows the whole list. */
export function parseSchoolSearch(params: Record<string, string | string[] | undefined>) {
  return searchSchema.safeParse(params).data ?? {};
}

export function searchParamsOf(search: SchoolSearch): URLSearchParams {
  return new URLSearchParams(Object.entries(search).filter(([, value]) => value));
}
