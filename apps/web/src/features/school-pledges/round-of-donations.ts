import type { SchoolRoundDto } from "@fesvebi/api-client";
import { financialOperations } from "@fesvebi/shared/rounds/financial-operations";

/**
 * The round to which the accountant goes from the menu: the one that collects money, or else the
 * one for which a late confirmation is most likely. None when nothing can be confirmed.
 */
export function roundOfDonations(rounds: readonly SchoolRoundDto[]): SchoolRoundDto | undefined {
  return financialOperations.confirmDonation
    .map((status) => rounds.find((round) => round.status === status))
    .find((round) => round !== undefined);
}

export const donationsPathOf = ({ id }: Pick<SchoolRoundDto, "id">) =>
  `/school/rounds/${id}/pledges`;

/** Whether the page with the donations of some round is open. */
export const isDonationsPath = (pathname: string) =>
  /^\/school\/rounds\/[^/]+\/pledges$/.test(pathname);
