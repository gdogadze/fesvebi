import { randomUUID } from "node:crypto";
import type { FilePurpose } from "@fesvebi/shared/files";
import sharp from "sharp";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { createBuckets, type TestBuckets } from "../../../test/create-buckets";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createFile } from "../../../test/factories/file.factory";
import { createMember } from "../../../test/factories/member.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { FakeTurnstileService } from "../../../test/fake-turnstile.service";
import { sessionCookie } from "../../../test/session-cookie";
import type { AuditContext } from "../../common/decorators/audited.decorator";
import type { SchoolRole } from "../../generated/prisma/enums";
import { FilesService } from "./files.service";
import { StorageService } from "./storage.service";

const PDF = Buffer.from("%PDF-1.7\n%test document\n%%EOF\n");
const MAX_BYTES = 10 * 1024 * 1024;

interface Presigned {
  id: string;
  uploadUrl: string;
  uploadToken: string;
}

let buckets: TestBuckets;
let test: TestApp;
let photo: Buffer;

beforeAll(async () => {
  buckets = await createBuckets();
  test = await createTestApp(buckets.env);
  photo = await sharp({ create: { width: 40, height: 20, channels: 3, background: "#336699" } })
    .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 3230/100" } })
    .jpeg()
    .toBuffer();
});

afterEach(() => vi.useRealTimers());

afterAll(() => test.app.close());

function post(path: string, body: object, headers: Record<string, string> = {}) {
  return request(test.app.getHttpServer()).post(`/api/v1/files/${path}`).set(headers).send(body);
}

const GUEST = { "X-Turnstile-Token": FakeTurnstileService.VALID_TOKEN };
const letter = (size = PDF.length, mimeType = "application/pdf") => ({
  purpose: "AUTHORIZATION_LETTER",
  mimeType,
  size,
});
const logo = (size = photo.length, mimeType = "image/jpeg") => ({
  purpose: "SCHOOL_LOGO",
  mimeType,
  size,
});

/** The headers of a signed-in member of a new school, which is active in the session. */
async function signInToSchool(role: SchoolRole) {
  const school = await createSchool(test.prisma);
  const { organizationId } = school;
  const { id: userId } = await createUser(test.prisma);
  await createMember(test.prisma, { organizationId, userId, role });
  const session = await createSession(test.prisma, {
    userId,
    activeOrganizationId: organizationId,
  });
  return { school, userId, headers: { cookie: await sessionCookie(session) } };
}

async function presign(body: object, headers: Record<string, string>): Promise<Presigned> {
  return (await post("presign", body, headers).expect(201)).body as Presigned;
}

function put({ uploadUrl }: Presigned, content: Buffer, mimeType: string) {
  return fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": mimeType },
    body: new Uint8Array(content),
  });
}

/** Presigns and sends the file, so that only `complete` is left. */
async function upload(purpose: object, content: Buffer, headers: Record<string, string>) {
  const presigned = await presign(purpose, headers);
  const { mimeType } = purpose as { mimeType: string };
  expect((await put(presigned, content, mimeType)).status).toBe(200);
  return presigned;
}

function complete({ id, uploadToken }: Presigned, headers: Record<string, string> = {}) {
  return post(`${id}/complete`, { uploadToken }, headers);
}

const fileOf = ({ id }: Presigned) => test.prisma.fileObject.findUnique({ where: { id } });
const privateKeys = () => buckets.keys(buckets.env.S3_BUCKET_PRIVATE);

describe("POST /files/presign", () => {
  it("refuses an unknown purpose", async () => {
    const response = await post("presign", { ...letter(), purpose: "OTHER" }, GUEST).expect(400);

    expect(response.body).toMatchObject({
      code: "VALIDATION_FAILED",
      errors: [{ path: "purpose" }],
    });
  });

  it.each([
    ["AUTHORIZATION_LETTER", "text/html"],
    ["AUTHORIZATION_LETTER", "image/svg+xml"],
    ["SCHOOL_LOGO", "application/pdf"],
  ] satisfies [FilePurpose, string][])("refuses a %s of the type %s", async (purpose, mimeType) => {
    const { headers } = await signInToSchool("SCHOOL_ADMIN");

    const response = await post("presign", { purpose, mimeType, size: 1 }, headers).expect(422);

    expect(response.body).toMatchObject({ code: "FILE_TYPE_NOT_ALLOWED" });
  });

  it("accepts up to 10 MB and refuses more", async () => {
    await presign(letter(MAX_BYTES), GUEST);

    const response = await post("presign", letter(MAX_BYTES + 1), GUEST).expect(422);

    expect(response.body).toMatchObject({ code: "FILE_TOO_LARGE" });
  });

  it.each([0, -1, 1.5, "10"])("refuses the size %j", async (size) => {
    const response = await post("presign", { ...letter(), size }, GUEST).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED", errors: [{ path: "size" }] });
  });

  it("refuses a guest without a Turnstile token", async () => {
    const response = await post("presign", letter()).expect(403);

    expect(response.body).toMatchObject({ code: "TURNSTILE_FAILED" });
  });

  it("does not ask a signed-in user for a Turnstile token", async () => {
    const { id: userId } = await createUser(test.prisma);
    const cookie = await sessionCookie(await createSession(test.prisma, { userId }));

    await presign(letter(), { cookie });
  });

  it("does not let a guest upload a logo", async () => {
    const response = await post("presign", logo(), GUEST).expect(401);

    expect(response.body).toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("lets only the admin of the active school upload a logo", async () => {
    const accountant = await signInToSchool("SCHOOL_ACCOUNTANT");
    const { id: userId } = await createUser(test.prisma);
    const donor = { cookie: await sessionCookie(await createSession(test.prisma, { userId })) };

    await post("presign", logo(), accountant.headers).expect(403);
    await post("presign", logo(), donor).expect(403);
    await presign(logo(), (await signInToSchool("SCHOOL_ADMIN")).headers);
  });

  it("takes no logo for a suspended school, not even one that was started before", async () => {
    const { school, headers } = await signInToSchool("SCHOOL_ADMIN");
    const started = await upload(logo(), photo, headers);
    await test.prisma.school.update({ where: { id: school.id }, data: { status: "SUSPENDED" } });

    for (const response of [
      await post("presign", logo(), headers).expect(403),
      await complete(started, headers).expect(403),
    ]) {
      expect(response.body).toMatchObject({ code: "SCHOOL_SUSPENDED" });
    }
    expect(await fileOf(started)).toBeNull();
  });

  it("allows the PUT only under incoming/ in the private bucket", async () => {
    const { headers } = await signInToSchool("SCHOOL_ADMIN");
    const { id, uploadUrl } = await presign(logo(), headers);

    const { pathname } = new URL(uploadUrl);
    expect(pathname).toBe(`/${buckets.env.S3_BUCKET_PRIVATE}/incoming/${id}`);
    const elsewhere = uploadUrl.replace("/incoming/", "/school_logo/");
    expect((await put({ uploadUrl: elsewhere } as Presigned, photo, "image/jpeg")).status).toBe(
      403,
    );
  });

  it("signs the announced size and type into the upload URL", async () => {
    const presigned = await presign(letter(), GUEST);

    const longer = Buffer.concat([PDF, PDF]);
    expect((await put(presigned, longer, "application/pdf")).status).toBe(403);
    expect((await put(presigned, PDF, "text/html")).status).toBe(403);
    expect((await put(presigned, PDF, "application/pdf")).status).toBe(200);
  });
});

describe("POST /files/:id/complete", () => {
  it("stores the letter of a guest as a private file", async () => {
    const presigned = await upload(letter(), PDF, GUEST);
    expect(await fileOf(presigned)).toBeNull();

    await complete(presigned).expect(201, { id: presigned.id, publicUrl: null });

    const file = await fileOf(presigned);
    expect(file).toEqual({
      id: presigned.id,
      bucket: "PRIVATE",
      key: expect.stringMatching(/^authorization_letter\/[\da-f-]{36}$/) as string,
      mimeType: "application/pdf",
      sizeBytes: PDF.length,
      purpose: "AUTHORIZATION_LETTER",
      schoolId: null,
      uploadedById: null,
      createdAt: expect.any(Date) as Date,
    });
    const keys = await privateKeys();
    expect(keys).toContain(file?.key);
    expect(keys).not.toContain(`incoming/${presigned.id}`);
  });

  it("stores a logo without its GPS position and serves it from the public URL", async () => {
    expect((await sharp(photo).metadata()).exif).toBeDefined();
    const { school, userId, headers } = await signInToSchool("SCHOOL_ADMIN");
    const presigned = await upload(logo(), photo, headers);

    const response = await complete(presigned, headers).expect(201);

    const file = await fileOf(presigned);
    expect(file).toMatchObject({
      bucket: "PUBLIC",
      mimeType: "image/jpeg",
      purpose: "SCHOOL_LOGO",
      schoolId: school.id,
      uploadedById: userId,
    });
    const { publicUrl } = response.body as { publicUrl: string };
    expect(publicUrl).toBe(`${buckets.env.PUBLIC_FILES_BASE_URL}/${file?.key}`);
    const served = await fetch(publicUrl);
    expect(served.status).toBe(200);
    expect(served.headers.get("content-type")).toBe("image/jpeg");
    const content = Buffer.from(await served.arrayBuffer());
    expect(content).toHaveLength(file?.sizeBytes ?? 0);
    const metadata = await sharp(content).metadata();
    expect(metadata).toMatchObject({ width: 40, height: 20 });
    expect(metadata.exif).toBeUndefined();
  });

  it("refuses content that is not what was announced and creates no file", async () => {
    const text = Buffer.from("this is not a PDF");
    const presigned = await upload(letter(text.length), text, GUEST);

    const response = await complete(presigned).expect(422);

    expect(response.body).toMatchObject({ code: "FILE_CONTENT_INVALID" });
    expect(await fileOf(presigned)).toBeNull();
    expect(await privateKeys()).not.toContain(`incoming/${presigned.id}`);
  });

  it("refuses content that is larger than announced and keeps nothing of it", async () => {
    const presigned = await presign(letter(), GUEST);
    // The signed URL allows only the announced size, so this one goes past it.
    await test.app
      .get(StorageService)
      .write(
        { bucket: "PRIVATE", key: `incoming/${presigned.id}` },
        Buffer.alloc(10 * 1024 * 1024 + 1),
        "application/pdf",
      );
    expect(await privateKeys()).toContain(`incoming/${presigned.id}`);

    const response = await complete(presigned).expect(422);

    expect(response.body).toMatchObject({ code: "FILE_TOO_LARGE" });
    expect(await privateKeys()).not.toContain(`incoming/${presigned.id}`);
  });

  it("refuses an upload that has not arrived", async () => {
    const presigned = await presign(letter(), GUEST);

    const response = await complete(presigned).expect(409);

    expect(response.body).toMatchObject({ code: "FILE_NOT_UPLOADED" });
    expect(await fileOf(presigned)).toBeNull();
  });

  it("gives the same answer when it is repeated, and keeps the first content", async () => {
    const presigned = await upload(letter(), PDF, GUEST);
    const first = await complete(presigned).expect(201);
    const file = await fileOf(presigned);
    await put(presigned, Buffer.from(PDF).fill("x", 9, 20), "application/pdf");

    await complete(presigned).expect(201, first.body as object);

    expect(await fileOf(presigned)).toEqual(file);
  });

  it("stores one file when it is sent twice at the same time", async () => {
    const before = await letters();
    const presigned = await upload(letter(), PDF, GUEST);

    const responses = await Promise.all([complete(presigned), complete(presigned)]);

    // The slower request may find the upload already gone.
    expect(responses.map(({ status }) => status)).toContain(201);
    for (const { status } of responses) expect([201, 409]).toContain(status);
    expect(await letters()).toHaveLength(before.length + 1);

    async function letters() {
      return (await privateKeys()).filter((key) => key.startsWith("authorization_letter/"));
    }
  });

  describe("without the right to the upload", () => {
    it.each(["", "forged", "a.b.c"])("refuses the token %j", async (uploadToken) => {
      const presigned = await upload(letter(), PDF, GUEST);

      const response = await complete({ ...presigned, uploadToken }).expect(403);

      expect(response.body).toMatchObject({ code: "UPLOAD_TOKEN_INVALID" });
      expect(await fileOf(presigned)).toBeNull();
    });

    it("refuses the token of another upload", async () => {
      const victim = await upload(letter(), PDF, GUEST);
      const { uploadToken } = await presign(letter(), GUEST);

      await complete({ ...victim, uploadToken }).expect(403);

      expect(await fileOf(victim)).toBeNull();
    });

    it("refuses an expired token", async () => {
      const presigned = await upload(letter(), PDF, GUEST);

      vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 61 * 60 * 1_000 });
      await complete(presigned).expect(403);

      expect(await fileOf(presigned)).toBeNull();
    });

    it("does not let a guest or another school complete the upload of a school", async () => {
      const { headers } = await signInToSchool("SCHOOL_ADMIN");
      const presigned = await upload(logo(), photo, headers);
      const other = await signInToSchool("SCHOOL_ADMIN");

      await complete(presigned).expect(401);
      await complete(presigned, other.headers).expect(404);

      expect(await fileOf(presigned)).toBeNull();
    });
  });
});

describe("FilesService.getPrivateUrl", () => {
  async function storedLetter() {
    const presigned = await upload(letter(), PDF, GUEST);
    await complete(presigned).expect(201);
    const { key } = (await fileOf(presigned)) ?? {};
    return { id: presigned.id, key };
  }

  const viewer: AuditContext = { actorId: "test-viewer", action: "file.view", ip: "203.0.113.7" };
  const getPrivateUrl = (id: string) => test.app.get(FilesService).getPrivateUrl(id, viewer);
  const auditEntries = (entityId: string) => test.prisma.auditLog.findMany({ where: { entityId } });

  it("gives the only way to read a private file", async () => {
    const { id, key } = await storedLetter();
    const address = `${inject("storageEndpoint")}/${buckets.env.S3_BUCKET_PRIVATE}/${key}`;
    expect((await fetch(address)).status).toBe(403);
    expect((await fetch(`${buckets.env.PUBLIC_FILES_BASE_URL}/${key}`)).status).toBe(404);

    const served = await fetch(await getPrivateUrl(id));

    expect(served.status).toBe(200);
    expect(Buffer.from(await served.arrayBuffer())).toEqual(PDF);
  });

  it("works for 5 minutes", async () => {
    const { id } = await storedLetter();
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() - 5 * 60 * 1_000 - 5_000 });
    const expired = await getPrivateUrl(id);
    vi.setSystemTime(Date.now() + 30_000);
    const almostExpired = await getPrivateUrl(id);

    expect((await fetch(expired)).status).toBe(403);
    expect((await fetch(almostExpired)).status).toBe(200);
  });

  it("records who got the link", async () => {
    const { id } = await createFile(test.prisma, "AUTHORIZATION_LETTER");

    await getPrivateUrl(id);

    expect(await auditEntries(id)).toMatchObject([
      { actorId: "test-viewer", action: "file.view", entityType: "file", ip: "203.0.113.7" },
    ]);
  });

  it("gives no link when the audit entry cannot be written", async () => {
    const { id } = await createFile(test.prisma, "AUTHORIZATION_LETTER");
    await test.prisma.$executeRawUnsafe(`ALTER TABLE "audit_log" RENAME TO "moved"`);

    try {
      await expect(getPrivateUrl(id)).rejects.toThrow();
    } finally {
      await test.prisma.$executeRawUnsafe(`ALTER TABLE "moved" RENAME TO "audit_log"`);
    }
  });

  it("knows no missing or public files", async () => {
    const { id } = await createFile(test.prisma, "SCHOOL_LOGO");

    await expect(getPrivateUrl(id)).rejects.toMatchObject({ status: 404 });
    await expect(getPrivateUrl(randomUUID())).rejects.toMatchObject({ status: 404 });
    expect(await auditEntries(id)).toEqual([]);
  });
});
