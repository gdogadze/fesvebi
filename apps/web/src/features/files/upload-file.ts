import { type CompletedFileDtoOutput, filesComplete, filesPresign } from "@fesvebi/api-client";
import type { FilePurpose } from "@fesvebi/shared/files";
import { TURNSTILE_TOKEN_HEADER } from "@fesvebi/shared/turnstile";
import type { WithTurnstileToken } from "@/components/use-turnstile";

/** Sends a file straight to the storage. A guest needs `withToken`. */
export async function uploadFile(
  purpose: FilePurpose,
  file: File,
  withToken?: WithTurnstileToken,
): Promise<CompletedFileDtoOutput> {
  const announced = { purpose, mimeType: file.type, size: file.size };
  const { id, uploadUrl, uploadToken } = await (withToken
    ? withToken((token) =>
        filesPresign(announced, { headers: { [TURNSTILE_TOKEN_HEADER]: token } }),
      )
    : filesPresign(announced));

  // The storage refuses another type than the announced one.
  const stored = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
  });
  if (!stored.ok) throw new Error(`The storage answered ${stored.status}`);

  return filesComplete(id, { uploadToken });
}
