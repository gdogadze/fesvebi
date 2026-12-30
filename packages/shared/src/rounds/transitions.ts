import { z } from "zod";
import type { SchoolRole } from "../auth.js";
import { type RoundStatus, roundStatusSchema } from "./status.js";

/** Who changes the status of a round. `SYSTEM` is the scheduled job. */
export type RoundActor = SchoolRole | "OPERATOR" | "SYSTEM";

interface RoundTransition {
  from: RoundStatus;
  to: RoundStatus;
  actors: readonly RoundActor[];
  reasonRequired: boolean;
}

/**
 * Who may move a round where: §8.2 of the technical design. The API checks requests with it and the
 * web app shows its buttons with it. What a transition needs from the data is checked in the API.
 */
export const roundTransitions = [
  { from: "DRAFT", to: "IN_REVIEW", actors: ["SCHOOL_ADMIN"], reasonRequired: false },
  { from: "IN_REVIEW", to: "DRAFT", actors: ["OPERATOR"], reasonRequired: true },
  { from: "READY", to: "DRAFT", actors: ["OPERATOR"], reasonRequired: true },
  { from: "IN_REVIEW", to: "READY", actors: ["OPERATOR"], reasonRequired: false },
  { from: "READY", to: "FUNDRAISING", actors: ["SYSTEM", "SCHOOL_ADMIN"], reasonRequired: false },
  {
    from: "FUNDRAISING",
    to: "DISBURSING",
    actors: ["SYSTEM", "SCHOOL_ADMIN"],
    reasonRequired: false,
  },
  {
    from: "DISBURSING",
    to: "CLOSED",
    actors: ["SCHOOL_ACCOUNTANT", "OPERATOR"],
    reasonRequired: false,
  },
  { from: "READY", to: "SUSPENDED", actors: ["OPERATOR", "SCHOOL_ADMIN"], reasonRequired: true },
  {
    from: "FUNDRAISING",
    to: "SUSPENDED",
    actors: ["OPERATOR", "SCHOOL_ADMIN"],
    reasonRequired: true,
  },
  { from: "DRAFT", to: "CANCELLED", actors: ["OPERATOR"], reasonRequired: true },
  { from: "IN_REVIEW", to: "CANCELLED", actors: ["OPERATOR"], reasonRequired: true },
  { from: "READY", to: "CANCELLED", actors: ["OPERATOR"], reasonRequired: true },
  { from: "FUNDRAISING", to: "CANCELLED", actors: ["OPERATOR"], reasonRequired: true },
  { from: "SUSPENDED", to: "CANCELLED", actors: ["OPERATOR"], reasonRequired: true },
  {
    from: "CANCELLED",
    to: "CLOSED",
    actors: ["SCHOOL_ACCOUNTANT", "OPERATOR"],
    reasonRequired: false,
  },
] as const satisfies readonly RoundTransition[];

/** What `actor` may do with a round in `status`. Resuming is not here: see `canResume`. */
export function allowedTransitions(status: RoundStatus, actor: RoundActor): RoundTransition[] {
  const transitions: readonly RoundTransition[] = roundTransitions;
  return transitions.filter(({ from, actors }) => from === status && actors.includes(actor));
}

export function canTransition(from: RoundStatus, to: RoundStatus, actor: RoundActor): boolean {
  return allowedTransitions(from, actor).some((transition) => transition.to === to);
}

/** A suspended round returns only to the status that it had before, so no table row can name it. */
export function canResume(
  round: { status: RoundStatus; statusBeforeSuspend: RoundStatus | null },
  to: RoundStatus,
  actor: RoundActor,
): boolean {
  return round.status === "SUSPENDED" && round.statusBeforeSuspend === to && actor === "OPERATOR";
}

/** §8.1 of the technical design. */
export function isPublicStatus(status: RoundStatus): boolean {
  return status !== "DRAFT" && status !== "IN_REVIEW";
}

/**
 * The request to move a round. The reason becomes the note for the school when a round returns to
 * `DRAFT`, and is public when it is suspended or cancelled.
 */
export const roundTransitionSchema = z.object({
  to: roundStatusSchema,
  reason: z.string().trim().max(1000).optional(),
});

/** The error code when the table has no such transition for this user. */
export const ROUND_TRANSITION_NOT_ALLOWED = "ROUND_TRANSITION_NOT_ALLOWED";

/** The error code when the round is not ready for it. `errors` have a `RoundCondition` each. */
export const ROUND_TRANSITION_CONDITION_NOT_MET = "ROUND_TRANSITION_CONDITION_NOT_MET";

export const ROUND_TRANSITION_REASON_REQUIRED = "ROUND_TRANSITION_REASON_REQUIRED";

/** The error code of a transition that is in the table but does not work yet. */
export const ROUND_TRANSITION_NOT_AVAILABLE = "ROUND_TRANSITION_NOT_AVAILABLE";

/** What can be missing for a transition. */
export const roundConditionSchema = z.enum([
  "TERMS_INCOMPLETE",
  "FUNDRAISING_STARTS_IN_PAST",
  "RECIPIENT_NOT_VERIFIED",
  "FUNDRAISING_NOT_STARTED",
  "FUNDRAISING_NOT_ENDED",
]);
export type RoundCondition = z.infer<typeof roundConditionSchema>;
