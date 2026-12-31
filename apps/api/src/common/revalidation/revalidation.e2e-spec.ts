import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { text } from "node:stream/consumers";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createApplication } from "../../../test/factories/application.factory";
import { createMember } from "../../../test/factories/member.factory";
import { createProgram } from "../../../test/factories/program.factory";
import { createRecipient } from "../../../test/factories/recipient.factory";
import { createRound } from "../../../test/factories/round.factory";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { FakeTurnstileService } from "../../../test/fake-turnstile.service";
import { sessionCookie } from "../../../test/session-cookie";
import type { School } from "../../generated/prisma/client";

interface Received {
  method?: string;
  authorization?: string;
  tags: string[];
  /** The addresses of the schools in the database when the request came. */
  saved: (string | null)[];
}

let test: TestApp;
let operatorCookie: string;
/** Stands in for the web app. */
let web: Server;
let received: Received[];
let answer: number;

beforeAll(async () => {
  web = createServer((req, res) => {
    void (async () => {
      const { tags } = JSON.parse(await text(req)) as { tags: string[] };
      const schools = await test.prisma.school.findMany();
      const { method } = req;
      const { authorization } = req.headers;
      received.push({ method, authorization, tags, saved: schools.map((s) => s.address) });
      res.writeHead(answer).end();
    })();
  });
  await new Promise<void>((resolve) => web.listen(0, "127.0.0.1", resolve));
  const { port } = web.address() as AddressInfo;
  test = await createTestApp({
    WEB_REVALIDATE_URL: `http://127.0.0.1:${port}/api/revalidate`,
    WEB_REVALIDATE_SECRET: "test-revalidate-secret-of-32-or-more",
  });
  const operator = await createUser(test.prisma, {
    platformRole: "OPERATOR",
    twoFactorEnabled: true,
  });
  operatorCookie = await sessionCookie(
    await createSession(test.prisma, { userId: operator.id, twoFactorVerified: true }),
  );
});

beforeEach(async () => {
  await test.prisma.schoolApplication.deleteMany();
  await test.prisma.pledge.deleteMany();
  await test.prisma.round.deleteMany();
  await test.prisma.scholarshipProgram.deleteMany();
  await test.prisma.recipientEntity.deleteMany();
  await test.prisma.schoolSlug.deleteMany();
  await test.prisma.school.deleteMany();
  received = [];
  answer = 204;
});

afterAll(async () => {
  await test.app.close();
  web.closeAllConnections();
  await new Promise((resolve) => web.close(resolve));
});

async function adminOf({ organizationId }: School): Promise<string> {
  const { id: userId } = await createUser(test.prisma);
  await createMember(test.prisma, { organizationId, userId, role: "SCHOOL_ADMIN" });
  return sessionCookie(
    await createSession(test.prisma, { userId, activeOrganizationId: organizationId }),
  );
}
const patchOwn = (path: string, body: object, cookie: string) =>
  request(test.app.getHttpServer()).patch(`/api/v1/${path}`).set({ cookie }).send(body);
const patchProfile = (body: object, cookie: string) => patchOwn("school", body, cookie);
const operate = (method: "post" | "patch", path: string, body: object = {}) =>
  request(test.app.getHttpServer())
    [method](`/api/v1/operator/${path}`)
    .set({ cookie: operatorCookie })
    .send(body);
/** The request leaves after the response. */
const receive = (count: number) => vi.waitFor(() => expect(received).toHaveLength(count));

describe("PATCH /school", () => {
  it("refreshes the pages of every slug of the school after the commit", async () => {
    const school = await createSchool(test.prisma, { slug: "first-slug" });
    const cookie = await adminOf(school);

    await patchProfile({ slug: "second-slug", address: "ახალი" }, cookie).expect(200);

    await receive(1);
    expect(received[0]).toMatchObject({
      method: "POST",
      authorization: "Bearer test-revalidate-secret-of-32-or-more",
      saved: ["ახალი"],
    });
    expect(received[0]?.tags.sort()).toEqual(["school:first-slug", "school:second-slug"]);
  });

  it("refreshes nothing when the change is rolled back", async () => {
    const school = await createSchool(test.prisma);
    const cookie = await adminOf(school);
    await test.prisma.$executeRawUnsafe(
      `ALTER TABLE "audit_log" ADD CONSTRAINT "refuse_all" CHECK (false) NOT VALID`,
    );
    try {
      await patchProfile({ address: "უარყოფილი" }, cookie).expect(500);
    } finally {
      await test.prisma.$executeRawUnsafe(`ALTER TABLE "audit_log" DROP CONSTRAINT "refuse_all"`);
    }

    // A later request shows that the first was never sent.
    await patchProfile({ address: "მიღებული" }, cookie).expect(200);
    await receive(1);
    expect(received[0]?.saved).toEqual(["მიღებული"]);
  });

  it("succeeds when the web app fails", async () => {
    answer = 500;
    const school = await createSchool(test.prisma);
    const cookie = await adminOf(school);

    await patchProfile({ address: "პირველი" }, cookie).expect(200);
    await receive(1);
    await patchProfile({ address: "მეორე" }, cookie).expect(200);
    await receive(2);
  });
});

describe("a text that the rounds of a school show", () => {
  it.each([
    ["the program", "title", "programs"],
    ["the program", "description", "programs"],
    ["the bank details", "legalName", "recipients"],
  ])("refreshes the page and the rounds when %s get another %s", async (_name, field, path) => {
    const school = await createSchool(test.prisma);
    const program = await createProgram(test.prisma, { schoolId: school.id });
    const recipient = await createRecipient(test.prisma, { schoolId: school.id });
    const rounds = [
      await createRound(test.prisma, { programId: program.id, status: "CLOSED" }),
      await createRound(test.prisma, { programId: program.id, number: 2, status: "FUNDRAISING" }),
    ];
    const cookie = await adminOf(school);
    const { id } = path === "programs" ? program : recipient;
    const change = (text: string) =>
      patchOwn(`school/${path}/${id}`, { [field]: text }, cookie).expect(200);

    await change("პირველი");
    await receive(1);
    // Nothing changes, so only the request after it is sent.
    await change("პირველი");
    await change("მეორე");
    await receive(2);

    const tags = [`school:${school.slug}`, ...rounds.map((round) => `round:${round.id}`)];
    for (const { tags: refreshed } of received) expect(refreshed.sort()).toEqual(tags.sort());
  });
});

describe("the operator", () => {
  it("refreshes the page and the rounds by correcting, suspending and reactivating a school", async () => {
    const { id, slug } = await createSchool(test.prisma);
    const program = await createProgram(test.prisma, { schoolId: id });
    const round = await createRound(test.prisma, { programId: program.id, status: "FUNDRAISING" });

    await operate("patch", `schools/${id}`, { name: "ახალი სატესტო სახელი" }).expect(200);
    await receive(1);
    await operate("post", `schools/${id}/suspend`).expect(200);
    await receive(2);
    await operate("post", `schools/${id}/reactivate`).expect(200);
    await receive(3);

    for (const { tags } of received) expect(tags).toEqual([`school:${slug}`, `round:${round.id}`]);
  });

  it("refreshes the page and the rounds by verifying the bank details, but not by repeating it", async () => {
    const { id: schoolId, slug } = await createSchool(test.prisma);
    const { id: programId } = await createProgram(test.prisma, { schoolId });
    const { id: recipientId } = await createRecipient(test.prisma, { schoolId });
    const round = await createRound(test.prisma, { programId, recipientId, status: "FUNDRAISING" });
    const verify = () => operate("post", `recipients/${recipientId}/verify`, { revision: 1 });

    await verify().expect(200);
    await receive(1);
    await verify().expect(200);
    // A later change shows that the repeat sent nothing.
    await operate("patch", `schools/${schoolId}`, { name: "ახალი სატესტო სახელი" }).expect(200);
    await receive(2);

    expect(received[0]?.tags).toEqual([`school:${slug}`, `round:${round.id}`]);
  });

  it("refreshes the address of a new school, which may be cached as not found", async () => {
    const { id } = await createApplication(test.prisma);

    await operate("post", `applications/${id}/approve`).expect(200);

    await receive(1);
    const { slug } = await test.prisma.school.findFirstOrThrow();
    expect(received[0]?.tags).toEqual([`school:${slug}`]);
  });
});

describe("the first pledge", () => {
  it("refreshes the page of the round, which shows that the terms are frozen", async () => {
    const { id: schoolId } = await createSchool(test.prisma);
    const { id: programId } = await createProgram(test.prisma, { schoolId });
    const { id: recipientId } = await createRecipient(test.prisma, {
      schoolId,
      verifiedAt: new Date(),
    });
    const rounds = [1, 2].map((number) =>
      createRound(test.prisma, {
        programId,
        number,
        recipientId,
        status: "FUNDRAISING",
        fundraisingStartsAt: new Date(Date.now() - 60_000),
        fundraisingEndsAt: new Date(Date.now() + 60_000),
      }),
    );
    const [first, second] = await Promise.all(rounds);
    const pledge = (roundId = "") =>
      request(test.app.getHttpServer())
        .post(`/api/v1/rounds/${roundId}/pledges`)
        .set("X-Turnstile-Token", FakeTurnstileService.VALID_TOKEN)
        .set("Idempotency-Key", randomUUID())
        .send({ amountTetri: "5000", donorEmail: "donor@example.com" })
        .expect(201);

    await pledge(first?.id);
    await receive(1);
    // The terms are frozen already, so only the request of the other round is sent.
    await pledge(first?.id);
    await pledge(second?.id);
    await receive(2);

    expect(received.map(({ tags }) => tags)).toEqual([
      [`round:${first?.id}`],
      [`round:${second?.id}`],
    ]);
  });
});
