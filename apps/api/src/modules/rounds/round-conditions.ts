import { startOfDay } from "@fesvebi/shared/day";
import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import { roundTermsSchema } from "@fesvebi/shared/rounds/terms";
import type { RoundActor, RoundCondition } from "@fesvebi/shared/rounds/transitions";
import type { z } from "zod";
import type { FieldError } from "../../common/errors/problem";
import type { Prisma } from "../../generated/prisma/client";

export type RoundWithRecipients = Prisma.RoundGetPayload<{
  include: { recipient: true; disburser: true };
}>;

/** What the data of the round still lacks for the transition (§8.2). Empty when nothing. */
export function unmetConditions(
  round: RoundWithRecipients,
  to: RoundStatus,
  actor: RoundActor,
  now: Date,
): FieldError[] {
  if (round.status === "DRAFT" && to === "IN_REVIEW") return missingForReview(round, now);
  if (round.status === "READY" && to === "FUNDRAISING") {
    return isReached(round.fundraisingStartsAt, now)
      ? []
      : [unmet("fundraisingStartsAt", "FUNDRAISING_NOT_STARTED")];
  }
  // The school may stop collecting early, the scheduled job may not.
  if (round.status === "FUNDRAISING" && to === "DISBURSING" && actor === "SYSTEM") {
    return isReached(round.fundraisingEndsAt, now)
      ? []
      : [unmet("fundraisingEndsAt", "FUNDRAISING_NOT_ENDED")];
  }
  return [];
}

function missingForReview(round: RoundWithRecipients, now: Date): FieldError[] {
  // The type promises complete terms, and whether they are is the question here.
  const { error } = roundTermsSchema.safeEncode(round as z.output<typeof roundTermsSchema>);
  const missing = (error?.issues ?? []).map(({ path }) =>
    unmet(path.join("."), "TERMS_INCOMPLETE"),
  );
  if (round.fundraisingStartsAt && round.fundraisingStartsAt < startOfDay(now)) {
    missing.push(unmet("fundraisingStartsAt", "FUNDRAISING_STARTS_IN_PAST"));
  }
  for (const [path, entity] of [
    ["recipientId", round.recipient],
    ["disburserId", round.disburser],
  ] as const) {
    if (entity && !entity.verifiedAt) missing.push(unmet(path, "RECIPIENT_NOT_VERIFIED"));
  }
  return missing;
}

function isReached(moment: Date | null, now: Date): boolean {
  return moment !== null && now >= moment;
}

const MESSAGES: Record<RoundCondition, string> = {
  TERMS_INCOMPLETE: "Must be filled in and follow the rules of the terms",
  FUNDRAISING_STARTS_IN_PAST: "Must be today or later",
  RECIPIENT_NOT_VERIFIED: "Must be verified by the operator",
  FUNDRAISING_NOT_STARTED: "Has not come yet",
  FUNDRAISING_NOT_ENDED: "Has not come yet",
};

function unmet(path: string, code: RoundCondition): FieldError {
  return { path, code, message: MESSAGES[code] };
}
