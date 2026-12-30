import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { cleanContent } from "./clean-content";

const PDF = Buffer.from("%PDF-1.7\n%test document\n%%EOF\n");

/** The EXIF tag that points to the GPS data, in the byte order that sharp writes. */
const GPS_TAG = Buffer.from([0x25, 0x88]);

/** A plain image with the metadata that a phone adds. */
function photo(format: "jpeg" | "png" | "webp", size = { width: 40, height: 20 }) {
  return sharp({ create: { ...size, channels: 3, background: "#336699" } })
    .withMetadata({ orientation: 6 })
    .withExif({
      IFD0: { Orientation: "6", Copyright: "TEST-COPYRIGHT" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 3230/100" },
    })
    .toFormat(format)
    .toBuffer();
}

describe("cleanContent", () => {
  it.each(["jpeg", "png", "webp"] as const)(
    "drops the EXIF data and the GPS position of a %s image, but not its orientation",
    async (format) => {
      const original = await photo(format);
      const { exif } = await sharp(original).metadata();
      expect(exif?.includes(GPS_TAG)).toBe(true);
      expect(original.includes("TEST-COPYRIGHT")).toBe(true);

      const cleaned = await cleanContent(original, `image/${format}`);

      expect(cleaned?.includes("TEST-COPYRIGHT")).toBe(false);
      const metadata = await sharp(cleaned ?? undefined).metadata();
      expect(metadata).toMatchObject({ format, width: 20, height: 40 });
      expect(metadata.exif).toBeUndefined();
      expect(metadata.xmp).toBeUndefined();
      expect(metadata.orientation).toBeUndefined();
    },
  );

  it("keeps a PDF as it is", async () => {
    expect(await cleanContent(PDF, "application/pdf")).toEqual(PDF);
  });

  it.each([
    ["a PDF sent as an image", PDF, "image/png"],
    ["text sent as a PDF", Buffer.from("just text"), "application/pdf"],
    ["HTML sent as an image", Buffer.from("<html><script>1</script></html>"), "image/jpeg"],
    ["an image that is cut off", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), "image/jpeg"],
  ])("refuses %s", async (_name, content, mimeType) => {
    expect(await cleanContent(content, mimeType)).toBeNull();
  });

  it("refuses one image type sent as another", async () => {
    expect(await cleanContent(await photo("png"), "image/jpeg")).toBeNull();
  });

  it("refuses a small file that unpacks to a huge image", async () => {
    const huge = await photo("png", { width: 10_000, height: 10_000 });
    expect(huge.length).toBeLessThan(2 * 1024 * 1024);

    expect(await cleanContent(huge, "image/png")).toBeNull();
  });
});
