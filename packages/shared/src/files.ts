import { z } from "zod";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** What a file is for. It decides everything else about the upload. */
export const filePurposeSchema = z.enum(["AUTHORIZATION_LETTER", "SCHOOL_LOGO"]);
export type FilePurpose = z.infer<typeof filePurposeSchema>;

interface FilePurposeRules {
  /** Only files in the public bucket have a URL that works for everyone. */
  bucket: "PUBLIC" | "PRIVATE";
  mimeTypes: readonly string[];
  maxBytes: number;
  /** `ANYONE` includes guests, who have to pass Turnstile. */
  uploader: "ANYONE" | "SCHOOL_ADMIN";
}

export const filePurposes: Record<FilePurpose, FilePurposeRules> = {
  AUTHORIZATION_LETTER: {
    bucket: "PRIVATE",
    mimeTypes: ["application/pdf", ...IMAGE_TYPES],
    maxBytes: MAX_FILE_BYTES,
    uploader: "ANYONE",
  },
  SCHOOL_LOGO: {
    bucket: "PUBLIC",
    mimeTypes: IMAGE_TYPES,
    maxBytes: MAX_FILE_BYTES,
    uploader: "SCHOOL_ADMIN",
  },
};

/** Step 1 of an upload. `size` is in bytes. */
export const presignFileSchema = z.object({
  purpose: filePurposeSchema,
  mimeType: z.string(),
  size: z.int().positive(),
});

/**
 * Step 2 is a PUT of the file to `uploadUrl`, with exactly the announced size and with the announced
 * type as `Content-Type`. `uploadToken` proves in step 3 that the caller is the one who started the
 * upload, so it is as secret as a password.
 */
export const presignedFileSchema = z.object({
  id: z.string(),
  uploadUrl: z.url(),
  uploadToken: z.string(),
});

/** Step 3 of an upload. */
export const completeFileSchema = z.object({ uploadToken: z.string() });

export const completedFileSchema = z.object({
  id: z.string(),
  /** `null` for a private file. */
  publicUrl: z.url().nullable(),
});
