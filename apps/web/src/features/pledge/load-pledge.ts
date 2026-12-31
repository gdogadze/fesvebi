import {
  PLEDGE_NOT_FOUND,
  type PledgeStatusResponse,
  pledgeStatusResponseSchema,
  referenceCodeSchema,
  transferBlockSchema,
} from "@fesvebi/shared/pledge";
import { LoadError, loadFromApi } from "@/lib/load-from-api";

/**
 * The web can be deployed before the API, and the previous API sends no `transferBlock`: there, a
 * pending pledge without instructions waits for the check of the bank details. Remove this, and use
 * `pledgeStatusResponseSchema` itself, in the first release after the one that adds `transferBlock`.
 */
const pledgeSchema = pledgeStatusResponseSchema
  .extend({ transferBlock: transferBlockSchema.nullable().optional() })
  .transform(({ transferBlock, ...pledge }) => {
    const isChecking = pledge.status === "PENDING" && !pledge.transferInstructions;
    const previousMeaning = isChecking ? ("RECIPIENT_NOT_VERIFIED" as const) : null;
    return {
      ...pledge,
      transferBlock: transferBlock === undefined ? previousMeaning : transferBlock,
    };
  });

/** The pledge that the link of a donor opens, or `null`. Never cached: only the donor may see it. */
export async function loadPledge(
  code: string,
  token: string,
): Promise<PledgeStatusResponse | null> {
  // The code keeps the address inside `/pledges/`.
  if (!referenceCodeSchema.safeParse(code).success) return null;
  const query = new URLSearchParams({ t: token }).toString();
  try {
    return await loadFromApi(`pledges/${code}?${query}`, pledgeSchema, {
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof LoadError && error.code === PLEDGE_NOT_FOUND) return null;
    throw error;
  }
}
