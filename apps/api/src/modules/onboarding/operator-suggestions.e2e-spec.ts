import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMember } from "../../../test/factories/member.factory";
import { createMunicipality } from "../../../test/factories/municipality.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createSuggestion } from "../../../test/factories/suggestion.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import type { User } from "../../generated/prisma/client";

let test: TestApp;
let operator: User;
let operatorCookie: string;

beforeAll(async () => {
  test = await createTestApp();
  operator = await createUser(test.prisma, { platformRole: "OPERATOR", twoFactorEnabled: true });
  operatorCookie = await cookieOf(operator, { twoFactorVerified: true });
});

beforeEach(async () => {
  await test.prisma.schoolSuggestion.deleteMany();
});

afterAll(() => test.app.close());

async function cookieOf({ id: userId }: User, session: object = {}) {
  return sessionCookie(await createSession(test.prisma, { userId, ...session }));
}

const list = (query = "", cookie = operatorCookie) =>
  request(test.app.getHttpServer()).get(`/api/v1/operator/suggestions${query}`).set({ cookie });

describe("GET /operator/suggestions", () => {
  async function schoolAdmin() {
    const user = await createUser(test.prisma);
    const { organizationId } = await createSchool(test.prisma);
    await createMember(test.prisma, { organizationId, userId: user.id, role: "SCHOOL_ADMIN" });
    return cookieOf(user, { activeOrganizationId: organizationId });
  }
  const visitors = [
    ["a guest", () => Promise.resolve(""), 401, "UNAUTHORIZED"],
    ["a donor", async () => cookieOf(await createUser(test.prisma)), 403, "FORBIDDEN"],
    ["a school admin", schoolAdmin, 403, "FORBIDDEN"],
    ["an operator without 2FA", () => cookieOf(operator), 403, "TWO_FACTOR_REQUIRED"],
  ] as const;

  it.each(visitors)("is refused to %s", async (_name, signIn, status, code) => {
    await createSuggestion(test.prisma);

    const response = await list("", await signIn());

    expect(response.body).toMatchObject({ status, code });
    expect(response.body).not.toHaveProperty("items");
  });

  it("shows everything that the visitors sent", async () => {
    const municipality = await createMunicipality(test.prisma);
    const full = await createSuggestion(test.prisma, {
      municipalityId: municipality.id,
      message: "სატესტო მიზეზი",
      suggesterEmail: "guest@example.com",
      createdAt: new Date("2027-01-02"),
    });
    const short = await createSuggestion(test.prisma, { createdAt: new Date("2027-01-01") });

    const response = await list().expect(200);

    expect(response.body).toEqual({
      items: [
        {
          id: full.id,
          schoolName: full.schoolName,
          municipality,
          message: "სატესტო მიზეზი",
          suggesterEmail: "guest@example.com",
          createdAt: "2027-01-02T00:00:00.000Z",
        },
        {
          id: short.id,
          schoolName: short.schoolName,
          municipality: null,
          message: null,
          suggesterEmail: null,
          createdAt: "2027-01-01T00:00:00.000Z",
        },
      ],
      nextCursor: null,
    });
  });

  it("gives the newest first, page by page", async () => {
    const created = [];
    for (let day = 1; day <= 5; day += 1) {
      const createdAt = new Date(Date.UTC(2027, 0, day));
      created.unshift((await createSuggestion(test.prisma, { createdAt })).id);
    }

    const pages: string[][] = [];
    let cursor: string | null = "";
    while (cursor !== null) {
      const response = await list(`?limit=2${cursor && `&cursor=${cursor}`}`).expect(200);
      const page = response.body as { items: { id: string }[]; nextCursor: string | null };
      pages.push(page.items.map(({ id }) => id));
      cursor = page.nextCursor;
    }

    expect(pages).toEqual([created.slice(0, 2), created.slice(2, 4), created.slice(4)]);
  });

  it.each(["?limit=0", "?limit=101", "?limit=x", "?cursor="])("refuses %s", async (query) => {
    const response = await list(query).expect(400);

    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED" });
  });
});
