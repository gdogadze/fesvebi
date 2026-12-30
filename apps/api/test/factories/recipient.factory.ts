import type { Prisma, RecipientEntity } from "../../src/generated/prisma/client";

let sequence = 0;

/** Creates unverified bank details of a school. No bank has the code XX. */
export function createRecipient(
  prisma: Prisma.TransactionClient,
  { schoolId, ...overrides }: Pick<RecipientEntity, "schoolId"> & Partial<RecipientEntity>,
): Promise<RecipientEntity> {
  sequence += 1;
  return prisma.recipientEntity.create({
    data: {
      schoolId,
      type: "SCHOOL",
      legalName: `სატესტო მიმღები ${sequence}`,
      identificationCode: "000000000",
      accountHolder: `სატესტო მიმღები ${sequence}`,
      iban: "GE57XX0000000000001234",
      bankName: "სატესტო ბანკი",
      paymentPurposeTemplate: "შემოწირულობა {code}",
      ...overrides,
    },
  });
}
