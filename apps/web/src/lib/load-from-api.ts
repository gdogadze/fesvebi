import type { z } from "zod";

/** A refused or failed request for public data. */
export class LoadError extends Error {
  constructor(
    pathname: string,
    status: number,
    /** The stable code of the API. Without one the answer came from something in front of it. */
    readonly code: string | undefined,
  ) {
    super(`GET ${pathname} failed: ${status}`);
  }
}

/** Reads public data for a Server Component. `path` is relative to `/api/v1/`. */
export async function loadFromApi<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  options?: RequestInit,
): Promise<z.output<Schema>> {
  const url = new URL(`/api/v1/${path}`, process.env.API_INTERNAL_URL);
  const response = await fetch(url, options);
  // Without the query: it holds what the visitor searched for, and errors are reported.
  if (!response.ok) throw new LoadError(url.pathname, response.status, await codeOf(response));
  return schema.parse(await response.json());
}

async function codeOf(response: Response): Promise<string | undefined> {
  const { code } = Object(await response.json().catch(() => null)) as { code?: unknown };
  return typeof code === "string" ? code : undefined;
}
