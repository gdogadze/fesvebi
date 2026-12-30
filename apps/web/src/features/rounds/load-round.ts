import { cacheTags } from "@fesvebi/shared/revalidation";
import {
  type PublicRound,
  publicRoundSchema,
  ROUND_NOT_FOUND,
} from "@fesvebi/shared/rounds/public-round";
import { LoadError, loadFromApi } from "@/lib/load-from-api";

/**
 * A failed revalidation is not repeated, so removed text would stay public for good. After this
 * time the next visitor still gets the old page once, and that visit makes the new one.
 */
const MAX_AGE_SECONDS = 3600;

/** Keeps the address inside `/rounds/`. */
const ROUND_ID = /^[a-z0-9]+$/;

/**
 * The public round, or `null`. Only a clear answer of the API is `null`, because the page that it
 * gives is cached: any other failure is an error, which is not.
 */
export async function loadRound(id: string): Promise<PublicRound | null> {
  if (!ROUND_ID.test(id)) return null;
  try {
    return await loadFromApi(`rounds/${id}`, publicRoundSchema, {
      next: { revalidate: MAX_AGE_SECONDS, tags: [cacheTags.round(id)] },
    });
  } catch (error) {
    if (error instanceof LoadError && error.code === ROUND_NOT_FOUND) return null;
    throw error;
  }
}
