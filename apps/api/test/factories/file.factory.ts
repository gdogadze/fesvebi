import { randomUUID } from "node:crypto";
import { type FilePurpose, filePurposes } from "@fesvebi/shared/files";
import type { FileObject, Prisma } from "../../src/generated/prisma/client";

/** Creates only the row of a completed upload. The storage has no object for it. */
export function createFile(
  prisma: Prisma.TransactionClient,
  purpose: FilePurpose = "AUTHORIZATION_LETTER",
  schoolId?: string,
): Promise<FileObject> {
  return prisma.fileObject.create({
    data: {
      id: randomUUID(),
      bucket: filePurposes[purpose].bucket,
      key: `test/${randomUUID()}`,
      mimeType: "application/pdf",
      sizeBytes: 1,
      purpose,
      schoolId,
    },
  });
}
