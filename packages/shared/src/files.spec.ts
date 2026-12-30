import { describe, expect, it } from "vitest";
import { filePurposes, presignFileSchema } from "./files.js";

describe("file purposes", () => {
  it("keeps the authorization letter private and the logo public", () => {
    expect(filePurposes.AUTHORIZATION_LETTER.bucket).toBe("PRIVATE");
    expect(filePurposes.SCHOOL_LOGO.bucket).toBe("PUBLIC");
  });

  it("lets guests upload nothing but the authorization letter", () => {
    const open = Object.entries(filePurposes).filter(([, { uploader }]) => uploader === "ANYONE");
    expect(open.map(([purpose]) => purpose)).toEqual(["AUTHORIZATION_LETTER"]);
  });
});

describe("presignFileSchema", () => {
  const request = { purpose: "SCHOOL_LOGO", mimeType: "image/png", size: 1 };

  it("accepts a known purpose and a positive size", () => {
    expect(presignFileSchema.safeParse(request).success).toBe(true);
  });

  it.each([{ purpose: "OTHER" }, { size: 0 }, { size: 1.5 }, { size: "1" }])(
    "rejects %j",
    (change) => {
      expect(presignFileSchema.safeParse({ ...request, ...change }).success).toBe(false);
    },
  );
});
