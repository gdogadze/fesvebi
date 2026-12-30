import { createHmac } from "node:crypto";
import type { FilePurpose } from "@fesvebi/shared/files";
import { signJWT, verifyJWT } from "better-auth/crypto";

/** Longer than the upload URL works, so that a slow upload can still be completed. */
const LIFETIME_SECONDS = 60 * 60;

/** What was agreed when an upload started. The client keeps it, signed, until it completes. */
export interface Upload {
  fileId: string;
  purpose: FilePurpose;
  mimeType: string;
  schoolId: string | null;
  uploadedById: string | null;
}

export function signUploadToken(upload: Upload, secret: string): Promise<string> {
  return signJWT(upload, uploadKey(secret), LIFETIME_SECONDS);
}

/** `null` when the token is forged or has expired. */
export function verifyUploadToken(token: string, secret: string): Promise<Upload | null> {
  return verifyJWT<Upload>(token, uploadKey(secret));
}

/** A key of its own, so that no other token signed with the same secret passes for an upload. */
function uploadKey(secret: string): string {
  return createHmac("sha256", secret).update("file-upload").digest("hex");
}
