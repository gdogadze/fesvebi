import { createHash, timingSafeEqual } from "node:crypto";
import { revalidationSchema } from "@fesvebi/shared/revalidation";
import { revalidateTag } from "next/cache";

/** The API calls it after a change, so that the public pages with these tags are made again. */
export async function POST(request: Request): Promise<Response> {
  if (!isAuthorized(request)) return new Response(null, { status: 401 });
  const body = revalidationSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return new Response(null, { status: 400 });
  // At once: the next visitor must not see the old page, for example of a suspended school.
  for (const tag of body.data.tags) revalidateTag(tag, { expire: 0 });
  return new Response(null, { status: 204 });
}

function isAuthorized(request: Request): boolean {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return false;
  const received = request.headers.get("authorization") ?? "";
  // The hashes have the same length, which the comparison needs and which hides the real one.
  return timingSafeEqual(sha256(received), sha256(`Bearer ${secret}`));
}

function sha256(text: string): Buffer {
  return createHash("sha256").update(text).digest();
}
