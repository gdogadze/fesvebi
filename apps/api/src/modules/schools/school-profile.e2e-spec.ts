import { randomUUID } from "node:crypto";
import type { FilePurpose } from "@fesvebi/shared/files";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createBuckets, type TestBuckets } from "../../../test/create-buckets";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createFile } from "../../../test/factories/file.factory";
import { createMember } from "../../../test/factories/member.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import type { School } from "../../generated/prisma/client";
import type { SchoolRole } from "../../generated/prisma/enums";

let buckets: TestBuckets;
let test: TestApp;

beforeAll(async () => {
  buckets = await createBuckets();
  test = await createTestApp(buckets.env);
});

afterAll(() => test.app.close());

/** A signed-in member of a school, by default of a new one, which is active in the session. */
async function signInToSchool(role: SchoolRole, existing?: School) {
  const school = existing ?? (await createSchool(test.prisma));
  const { organizationId } = school;
  const { id: userId } = await createUser(test.prisma);
  await createMember(test.prisma, { organizationId, userId, role });
  const session = await createSession(test.prisma, {
    userId,
    activeOrganizationId: organizationId,
  });
  return { school, userId, cookie: await sessionCookie(session) };
}

const get = (cookie = "") =>
  request(test.app.getHttpServer()).get("/api/v1/school").set({ cookie });
const patch = (body: object, cookie = "") =>
  request(test.app.getHttpServer()).patch("/api/v1/school").set({ cookie }).send(body);

const stored = ({ id }: School) => test.prisma.school.findUniqueOrThrow({ where: { id } });
const auditOf = ({ id }: School) => test.prisma.auditLog.findMany({ where: { entityId: id } });
const slugsOf = async ({ id }: School) =>
  (await test.prisma.schoolSlug.findMany({ where: { schoolId: id } })).map(({ slug }) => slug);
const logoOf = ({ id }: School) => createFile(test.prisma, "SCHOOL_LOGO", id);

describe("access", () => {
  async function donor() {
    const { id: userId } = await createUser(test.prisma);
    return sessionCookie(await createSession(test.prisma, { userId }));
  }
  async function operator() {
    const { organizationId } = await createSchool(test.prisma);
    const { id: userId } = await createUser(test.prisma, {
      platformRole: "OPERATOR",
      twoFactorEnabled: true,
    });
    const session = { userId, activeOrganizationId: organizationId, twoFactorVerified: true };
    return sessionCookie(await createSession(test.prisma, session));
  }

  it.each([
    ["a guest", () => Promise.resolve(""), 401, "UNAUTHORIZED"],
    ["a donor", donor, 403, "FORBIDDEN"],
    ["an operator who is not a member", operator, 403, "FORBIDDEN"],
  ] as const)("is refused to %s", async (_name, signIn, status, code) => {
    const cookie = await signIn();

    for (const response of [await get(cookie), await patch({ address: "სატესტო" }, cookie)]) {
      expect(response.body).toMatchObject({ status, code });
    }
  });

  it("lets the accountant read the profile but not change it", async () => {
    const { school, cookie } = await signInToSchool("SCHOOL_ACCOUNTANT");

    await get(cookie).expect(200);
    const response = await patch({ slug: "accountant-slug" }, cookie).expect(403);

    expect(response.body).toMatchObject({ code: "FORBIDDEN" });
    expect(await stored(school)).toEqual(school);
    expect(await slugsOf(school)).toEqual([school.slug]);
    expect(await auditOf(school)).toEqual([]);
  });
});

describe("GET /school", () => {
  it("shows the profile of the active school only", async () => {
    await createSchool(test.prisma);
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");

    await get(cookie).expect(200, {
      name: school.name,
      slug: school.slug,
      address: null,
      description: null,
      logoUrl: null,
      status: "ACTIVE",
    });
  });
});

describe("PATCH /school", () => {
  it("changes the profile and answers with the new one", async () => {
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const { id: logoFileId, key } = await logoOf(school);
    const texts = { slug: "new-address", address: "სატესტო ქუჩა 1", description: "ერთი\nორი" };

    const response = await patch({ ...texts, logoFileId }, cookie).expect(200);

    const profile = {
      name: school.name,
      ...texts,
      logoUrl: `${buckets.env.PUBLIC_FILES_BASE_URL}/${key}`,
      status: "ACTIVE",
    };
    expect(response.body).toEqual(profile);
    await get(cookie).expect(200, profile);
    expect(await stored(school)).toEqual({ ...school, ...texts, logoFileId });
  });

  it("keeps the fields that were not sent and removes a text sent as null", async () => {
    const existing = await createSchool(test.prisma, { address: "ძველი", description: "ძველი" });
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN", existing);

    await patch({ address: null }, cookie).expect(200);

    expect(await stored(school)).toEqual({ ...school, address: null });
  });

  it("cannot change what the operator has verified, nor the status", async () => {
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const other = await createSchool(test.prisma);
    const { name, registryCode, municipalityId } = other;

    await patch(
      { name, registryCode, municipalityId, status: "SUSPENDED", address: "სატესტო" },
      cookie,
    ).expect(200);

    expect(await stored(school)).toEqual({ ...school, address: "სატესტო" });
  });

  it("changes only the active school, whatever the request names", async () => {
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");
    const { school: other } = await signInToSchool("SCHOOL_ADMIN");
    const named = { id: other.id, schoolId: other.id, organizationId: other.organizationId };

    await patch({ ...named, address: "სატესტო" }, cookie)
      .query(named)
      .expect(200);

    expect(await stored(school)).toEqual({ ...school, address: "სატესტო" });
    expect(await stored(other)).toEqual(other);
    expect(await auditOf(other)).toEqual([]);
  });

  it.each([
    ["slug", "Not A Slug"],
    ["slug", "apply"],
    ["address", " "],
    ["description", "ა".repeat(2001)],
    ["logoFileId", "not-an-id"],
  ])("refuses the %s %j", async (path, value) => {
    const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");

    const response = await patch({ [path]: value }, cookie).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED", errors: [{ path }] });
    expect(await stored(school)).toEqual(school);
  });

  describe("the slug", () => {
    it("keeps every old one for the school, which can take it back", async () => {
      const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");

      await patch({ slug: "second-slug" }, cookie).expect(200);
      expect(await slugsOf(school)).toEqual([school.slug, "second-slug"]);
      await patch({ slug: school.slug }, cookie).expect(200);

      expect((await stored(school)).slug).toBe(school.slug);
      expect(await slugsOf(school)).toEqual([school.slug, "second-slug"]);
    });

    it("cannot be the current or an old one of another school", async () => {
      const other = await signInToSchool("SCHOOL_ADMIN");
      await patch({ slug: "others-current" }, other.cookie).expect(200);
      const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");

      for (const slug of ["others-current", other.school.slug]) {
        const response = await patch({ slug, address: "სატესტო" }, cookie).expect(409);
        expect(response.body).toMatchObject({ code: "SCHOOL_SLUG_TAKEN" });
      }

      expect(await stored(school)).toEqual(school);
      expect(await slugsOf(school)).toEqual([school.slug]);
      expect(await auditOf(school)).toEqual([]);
    });

    it("goes to one of two schools that want it at the same moment", async () => {
      const slug = "wanted-by-two";
      const schools = [await signInToSchool("SCHOOL_ADMIN"), await signInToSchool("SCHOOL_ADMIN")];

      const responses = await Promise.all(schools.map(({ cookie }) => patch({ slug }, cookie)));

      expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
      expect(await test.prisma.school.count({ where: { slug } })).toBe(1);
    });
  });

  describe("the logo", () => {
    it("can be uploaded, is public and has no metadata", async () => {
      const { cookie } = await signInToSchool("SCHOOL_ADMIN");
      const logo = await sharp({
        create: { width: 40, height: 20, channels: 3, background: "#336699" },
      })
        .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 3230/100" } })
        .png()
        .toBuffer();
      expect((await sharp(logo).metadata()).exif).toBeDefined();

      const logoFileId = await upload(logo, cookie);
      const response = await patch({ logoFileId }, cookie).expect(200);

      const served = await fetch((response.body as { logoUrl: string }).logoUrl);
      expect(served.status).toBe(200);
      const metadata = await sharp(await served.arrayBuffer()).metadata();
      expect(metadata).toMatchObject({ format: "png", width: 40, height: 20 });
      expect(metadata.exif).toBeUndefined();
    });

    async function upload(content: Buffer, cookie: string): Promise<string> {
      const post = (path: string, body: object) =>
        request(test.app.getHttpServer())
          .post(`/api/v1/files/${path}`)
          .set({ cookie })
          .send(body)
          .expect(201);
      const announced = { purpose: "SCHOOL_LOGO", mimeType: "image/png", size: content.length };
      const presigned = await post("presign", announced);
      const { id, uploadUrl, uploadToken } = presigned.body as Record<
        "id" | "uploadUrl" | "uploadToken",
        string
      >;
      const headers = { "Content-Type": "image/png" };
      await fetch(uploadUrl, { method: "PUT", headers, body: new Uint8Array(content) });
      await post(`${id}/complete`, { uploadToken });
      return id;
    }

    const fileOf = async (purpose: FilePurpose, school?: School) =>
      (await createFile(test.prisma, purpose, school?.id)).id;
    const unusable: [string, (own: School) => Promise<string>][] = [
      ["of another school", async () => fileOf("SCHOOL_LOGO", await createSchool(test.prisma))],
      ["of no school", () => fileOf("SCHOOL_LOGO")],
      ["with another purpose", (own) => fileOf("AUTHORIZATION_LETTER", own)],
      ["that was never completed", () => Promise.resolve(randomUUID())],
    ];

    it.each(unusable)("cannot be a file %s", async (_name, createUnusable) => {
      const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");
      const logoFileId = await createUnusable(school);

      const response = await patch({ logoFileId, slug: "with-bad-logo" }, cookie).expect(422);

      expect(response.body).toMatchObject({ code: "SCHOOL_LOGO_UNUSABLE" });
      expect(await stored(school)).toEqual(school);
      expect(await slugsOf(school)).toEqual([school.slug]);
    });
  });

  describe("the audit log", () => {
    it("records who changed what, without the free texts", async () => {
      const { school, userId, cookie } = await signInToSchool("SCHOOL_ADMIN");
      const { id: logoFileId } = await logoOf(school);
      const slug = "audited-slug";

      await patch({ slug, logoFileId, address: "TEXT", description: "TEXT" }, cookie).expect(200);

      const entries = await auditOf(school);
      expect(entries).toMatchObject([
        {
          actorId: userId,
          action: "school.update",
          entityType: "school",
          before: { slug: school.slug, logoFileId: null },
          after: { slug, logoFileId },
        },
      ]);
      expect(JSON.stringify(entries)).not.toContain("TEXT");
    });

    it("stops the change when the entry cannot be written", async () => {
      const { school, cookie } = await signInToSchool("SCHOOL_ADMIN");
      await test.prisma.$executeRawUnsafe(
        `ALTER TABLE "audit_log" ADD CONSTRAINT "refuse_all" CHECK (false) NOT VALID`,
      );
      try {
        await patch({ slug: "not-audited" }, cookie).expect(500);
      } finally {
        await test.prisma.$executeRawUnsafe(`ALTER TABLE "audit_log" DROP CONSTRAINT "refuse_all"`);
      }

      expect(await stored(school)).toEqual(school);
      expect(await slugsOf(school)).toEqual([school.slug]);
    });
  });
});
