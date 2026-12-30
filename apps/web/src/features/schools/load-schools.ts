import { municipalitySchema } from "@fesvebi/shared/municipality";
import { type SchoolListItem, schoolPageSchema } from "@fesvebi/shared/school-search";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { z } from "zod";
import { loadFromApi } from "@/lib/load-from-api";
import { type SchoolSearch, searchParamsOf } from "./school-search";

const FIRST_SCHOOLS = 3;
/** Next.js gives up on a page after 60 seconds, and a sleeping API needs about that long. */
const BUILD_TIMEOUT_MS = 20_000;

export function loadSchools(search: SchoolSearch) {
  return loadFromApi(`schools?${searchParamsOf(search)}`, schoolPageSchema, { cache: "no-store" });
}

export function loadMunicipalities() {
  // The list changes only with a deploy of the API.
  return loadFromApi("municipalities", z.array(municipalitySchema), { next: { revalidate: 3600 } });
}

/**
 * The schools of the home page. A build must not need a running API, so it goes on without them
 * and the first revalidation adds them. Later an error keeps the last good page.
 */
export async function loadFirstSchools(): Promise<SchoolListItem[]> {
  const isBuild = process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;
  try {
    const { items } = await loadFromApi(`schools?limit=${FIRST_SCHOOLS}`, schoolPageSchema, {
      signal: isBuild ? AbortSignal.timeout(BUILD_TIMEOUT_MS) : undefined,
    });
    return items;
  } catch (error) {
    if (isBuild) return [];
    throw error;
  }
}
