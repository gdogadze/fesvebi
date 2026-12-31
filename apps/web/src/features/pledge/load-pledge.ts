import {
  PLEDGE_NOT_FOUND,
  type PledgeStatusResponse,
  pledgeStatusResponseSchema,
  referenceCodeSchema,
} from "@fesvebi/shared/pledge";
import { LoadError, loadFromApi } from "@/lib/load-from-api";

/** The pledge that the link of a donor opens, or `null`. Never cached: only the donor may see it. */
export async function loadPledge(
  code: string,
  token: string,
): Promise<PledgeStatusResponse | null> {
  // The code keeps the address inside `/pledges/`.
  if (!referenceCodeSchema.safeParse(code).success) return null;
  const query = new URLSearchParams({ t: token }).toString();
  try {
    return await loadFromApi(`pledges/${code}?${query}`, pledgeStatusResponseSchema, {
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof LoadError && error.code === PLEDGE_NOT_FOUND) return null;
    throw error;
  }
}
