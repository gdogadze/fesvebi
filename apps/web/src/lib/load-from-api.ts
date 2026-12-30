import type { z } from "zod";

/** Reads public data for a Server Component. `path` is relative to `/api/v1/`. */
export async function loadFromApi<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  options?: RequestInit,
): Promise<z.output<Schema>> {
  const url = new URL(`/api/v1/${path}`, process.env.API_INTERNAL_URL);
  const response = await fetch(url, options);
  // Without the query: it holds what the visitor searched for, and errors are reported.
  if (!response.ok) throw new Error(`GET ${url.pathname} failed: ${response.status}`);
  return schema.parse(await response.json());
}
