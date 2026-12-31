import { z } from "zod";
import { ibanSchema } from "./iban.js";

/** Who receives the money: the school itself or a partner organization. */
export const recipientTypeSchema = z.enum(["SCHOOL", "PARTNER"]);
export type RecipientType = z.infer<typeof recipientTypeSchema>;

/** Stands in the payment purpose for the reference code of a donation. */
export const PAYMENT_CODE_PLACEHOLDER = "{code}";

const requiredText = (maxLength: number) => z.string().trim().min(1).max(maxLength);

/** The bank details that the admin of a school enters. Donors send money to them. */
export const recipientEntitySchema = z.object({
  type: recipientTypeSchema,
  legalName: requiredText(200),
  /** The code of the organization in the public registry. */
  identificationCode: z
    .string()
    .trim()
    .regex(/^\d{9}$/),
  accountHolder: requiredText(200),
  iban: ibanSchema,
  bankName: requiredText(100),
  /** Only for an account in the treasury. `null` removes it. */
  treasuryCode: z
    .string()
    .trim()
    .regex(/^\d{6,20}$/)
    .nullish(),
  paymentPurposeTemplate: requiredText(140).includes(PAYMENT_CODE_PLACEHOLDER),
});

/** Only the sent fields change. */
export const recipientEntityUpdateSchema = recipientEntitySchema.partial();

/** Bank details as the admin of the school and the operator see them, with the full IBAN. */
export const recipientEntityDetailSchema = z.object({
  id: z.string(),
  type: recipientTypeSchema,
  legalName: z.string(),
  identificationCode: z.string(),
  accountHolder: z.string(),
  iban: z.string(),
  bankName: z.string(),
  treasuryCode: z.string().nullable(),
  paymentPurposeTemplate: z.string(),
  /** Grows with every change, so that the operator verifies exactly what was on the screen. */
  revision: z.int(),
  /** `null` until the operator verifies the details, and again after every change. */
  verifiedAt: z.iso.datetime().nullable(),
});

export const recipientVerificationSchema = recipientEntityDetailSchema.pick({ revision: true });

/** The error code when donors may not see the bank details, because nobody has checked them. */
export const RECIPIENT_NOT_VERIFIED = "RECIPIENT_NOT_VERIFIED";

/** The error code when the school has changed the details that the operator verifies. */
export const RECIPIENT_CHANGED = "RECIPIENT_CHANGED";
