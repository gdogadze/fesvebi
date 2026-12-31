import { z } from "zod";
import { positiveTetriCodec, tetriCodec } from "./money.js";
import { PAYMENT_CODE_PLACEHOLDER, recipientEntityDetailSchema } from "./recipient.js";

const CODE_PREFIX = "FSV-";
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

/** The error code when the round does not collect money now. */
export const ROUND_NOT_ACCEPTING_PLEDGES = "ROUND_NOT_ACCEPTING_PLEDGES";
