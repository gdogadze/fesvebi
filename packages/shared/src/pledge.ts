import { z } from "zod";
import { firstDayCodec, startOfDay } from "./day.js";
import { positiveTetriCodec, tetriCodec } from "./money.js";
import { pageSchema } from "./pagination.js";
import { PAYMENT_CODE_PLACEHOLDER, recipientEntityDetailSchema } from "./recipient.js";
import { isOperationAllowed } from "./rounds/financial-operations.js";
import { publicRoundSchema } from "./rounds/public-round.js";
import type { RoundStatus } from "./rounds/status.js";

export const CODE_PREFIX = "FSV-";
const CODE_LENGTH = 4;
/** Crockford base32, which has no I, L, O and U, also without the 0 and 1 that look like them. */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

/** What the donor writes in the purpose of the transfer, for example `FSV-7K3Q`. */
export const referenceCodeSchema = z
  .string()
  .regex(new RegExp(`^${CODE_PREFIX}[${CODE_ALPHABET}]{${CODE_LENGTH}}$`));

/**
 * A random code. It can already belong to another pledge. `randomInt` gives a number from 0 up to,
 * but not including, its argument.
 */
export function generateReferenceCode(randomInt: (max: number) => number): string {
  const randomCharacter = () => CODE_ALPHABET.charAt(randomInt(CODE_ALPHABET.length));
  return CODE_PREFIX + Array.from({ length: CODE_LENGTH }, randomCharacter).join("");
}

export const DONOR_EMAIL_MAX_LENGTH = 254;
export const PUBLIC_NAME_MAX_LENGTH = 100;

/** What a donor fills in. The Turnstile token and the idempotency key travel in headers. */
export const createPledgeSchema = z.object({
  amountTetri: positiveTetriCodec,
  /** In lower case, so that the pledges of a guest are found when the guest registers. */
  donorEmail: z.string().trim().toLowerCase().max(DONOR_EMAIL_MAX_LENGTH).check(z.email()),
  /** `null` when it is empty: the donor is then anonymous in public. */
  publicName: z
    .string()
    .trim()
    .max(PUBLIC_NAME_MAX_LENGTH)
    .nullish()
    .transform((name) => name || null),
});

export const transferInstructionsSchema = recipientEntityDetailSchema
  .pick({ accountHolder: true, iban: true, bankName: true, treasuryCode: true })
  .extend({
    /** The text for the bank, with the reference code in it. */
    purpose: z.string(),
  });
export type TransferInstructions = z.infer<typeof transferInstructionsSchema>;

export const pledgeCreatedResponseSchema = z.object({
  referenceCode: referenceCodeSchema,
  /** The page of the pledge. It holds a token, so only the donor may get it. */
  statusUrl: z.url(),
  amountTetri: tetriCodec,
  expiresAt: z.iso.datetime(),
  transferInstructions: transferInstructionsSchema,
});

export const pledgeStatusSchema = z.enum(["PENDING", "CONFIRMED", "EXPIRED", "CANCELLED"]);
export type PledgeStatus = z.infer<typeof pledgeStatusSchema>;

/** Why the donor must not transfer the money of a pending pledge now (§9.3). */
export const transferBlockSchema = z.enum([
  "DEADLINE_PASSED",
  "ROUND_CANCELLED",
  "ROUND_SUSPENDED",
  "SCHOOL_SUSPENDED",
  "RECIPIENT_NOT_VERIFIED",
]);
export type TransferBlock = z.infer<typeof transferBlockSchema>;

const roundShape = publicRoundSchema.shape;

/** What the donor sees of a pledge everywhere. Never the email: the link can reach other people. */
const donorPledgeSchema = pledgeCreatedResponseSchema
  .pick({ referenceCode: true, amountTetri: true, expiresAt: true })
  .extend({
    status: pledgeStatusSchema,
    createdAt: z.iso.datetime(),
    round: publicRoundSchema
      .pick({ id: true, number: true })
      .extend({ program: roundShape.program.pick({ title: true }) }),
    school: roundShape.school.pick({ name: true, slug: true }),
  });

/** `t` is the token from the link of the donor. */
export const pledgeStatusQuerySchema = z.object({ t: z.string() });

/** The page of one pledge. */
export const pledgeStatusResponseSchema = donorPledgeSchema.extend({
  round: donorPledgeSchema.shape.round.extend({
    /** The transfer has to come before it too: `transferDeadline`. */
    fundraisingEndsAt: roundShape.fundraisingEndsAt,
    recipient: roundShape.recipient,
  }),
  /** Only for a `PENDING` pledge without a `transferBlock`. */
  transferInstructions: transferInstructionsSchema.nullable(),
  /** Why a `PENDING` pledge has no instructions. `null` in every other status. */
  transferBlock: transferBlockSchema.nullable(),
  /** What the school received, from the ledger. `null` until it confirms the transfer. */
  confirmation: z.object({ receivedTetri: tetriCodec, bankDate: firstDayCodec }).nullable(),
});
export type PledgeStatusResponse = z.infer<typeof pledgeStatusResponseSchema>;

/** The pledges of the signed-in donor. */
export const myPledgePageSchema = pageSchema(
  donorPledgeSchema.extend({
    statusUrl: pledgeCreatedResponseSchema.shape.statusUrl,
    /** What the school received, from the ledger. Only for a `CONFIRMED` pledge. */
    receivedTetri: tetriCodec.nullable(),
  }),
);

type BankDetails = Omit<TransferInstructions, "purpose"> & { paymentPurposeTemplate: string };

/** Where the donor sends the money, and with which text. */
export function transferInstructionsOf(
  { accountHolder, iban, bankName, treasuryCode, paymentPurposeTemplate }: BankDetails,
  referenceCode: string,
): TransferInstructions {
  const purpose = paymentPurposeTemplate.replaceAll(PAYMENT_CODE_PLACEHOLDER, referenceCode);
  return { accountHolder, iban, bankName, treasuryCode, purpose };
}

/**
 * The last moment for the transfer (§7.4): a pledge made shortly before the end of the fundraising
 * expires after it, but money that comes later than either of the two is not confirmed.
 */
export function transferDeadline(expiresAt: Date, fundraisingEndsAt: Date): Date {
  return expiresAt < fundraisingEndsAt ? expiresAt : fundraisingEndsAt;
}

interface AwaitedTransfer {
  expiresAt: Date;
  round: {
    status: RoundStatus;
    fundraisingEndsAt: Date | null;
    recipient: { verifiedAt: Date | null } | null;
    program: { school: { status: "ACTIVE" | "SUSPENDED" } };
  };
}

/**
 * Whether a pending pledge may still ask for its transfer. The first reason is the one that lasts
 * longest. The last day counts as a whole, as when the transfer is confirmed (§7.4).
 */
export function transferBlockOf(
  { expiresAt, round }: AwaitedTransfer,
  now: Date,
): TransferBlock | null {
  const { status, fundraisingEndsAt, recipient, program } = round;
  if (startOfDay(now) > transferDeadline(expiresAt, fundraisingEndsAt ?? expiresAt)) {
    return "DEADLINE_PASSED";
  }
  if (!isOperationAllowed("requestTransfer", status)) {
    return status === "SUSPENDED" ? "ROUND_SUSPENDED" : "ROUND_CANCELLED";
  }
  if (program.school.status !== "ACTIVE") return "SCHOOL_SUSPENDED";
  return recipient?.verifiedAt ? null : "RECIPIENT_NOT_VERIFIED";
}

/** The error code when the round does not collect money now. */
export const ROUND_NOT_ACCEPTING_PLEDGES = "ROUND_NOT_ACCEPTING_PLEDGES";

/** The error code of an unknown reference code and of a wrong token: nobody learns which it is. */
export const PLEDGE_NOT_FOUND = "PLEDGE_NOT_FOUND";
