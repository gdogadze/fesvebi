import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";

/** Above the photos of current phones. A small file can unpack to an image that fills the memory. */
const MAX_PIXELS = 64_000_000;

/**
 * Returns the content that is safe to store, or `null` when it is not what `mimeType` says. An
 * image is encoded again: that drops all metadata, such as EXIF and the GPS position, and anything
 * hidden in the file.
 */
export async function cleanContent(content: Buffer, mimeType: string): Promise<Buffer | null> {
  const detected = await fileTypeFromBuffer(content);
  if (detected?.mime !== mimeType) return null;
  if (!mimeType.startsWith("image/")) return content;
  try {
    // The orientation is metadata too, so it has to be applied before it is dropped.
    return await sharp(content, { autoOrient: true, limitInputPixels: MAX_PIXELS }).toBuffer();
  } catch {
    return null;
  }
}
