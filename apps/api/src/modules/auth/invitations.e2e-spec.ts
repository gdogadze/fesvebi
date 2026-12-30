import request from "supertest";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createSchool } from "../../../test/factories/school.factory";
import { createSession } from "../../../test/factories/session.factory";
import { createUser } from "../../../test/factories/user.factory";
import { sessionCookie } from "../../../test/session-cookie";
import { TransactionService } from "../../common/transaction.service";
import { AuthService } from "./auth.service";
import { InvitationsService } from "./invitations.service";

const INVITED = "invited@example.com";

let test: TestApp;

beforeAll(async () => {
  test = await createTestApp();
});

beforeEach(() => {
  test.mail.sent.length = 0;
});

afterAll(() => test.app.close());

it("creates an invitation that Better Auth accepts from the invited address", async () => {
  const { organizationId } = await createSchool(test.prisma);
  const { id: inviterId } = await createUser(test.prisma, { platformRole: "OPERATOR" });
  await test.app.get(TransactionService).run((tx, emitAfterCommit) =>
    test.app.get(InvitationsService).create(tx, emitAfterCommit, {
      organizationId,
      email: INVITED,
      role: "SCHOOL_ADMIN",
      inviterId,
    }),
  );
  const { id: invitationId } = await test.prisma.invitation.findFirstOrThrow();
  const { id: userId } = await createUser(test.prisma, { email: INVITED });

  await request(test.app.getHttpServer())
    .post("/api/auth/organization/accept-invitation")
    .set({
      cookie: await sessionCookie(await createSession(test.prisma, { userId })),
      origin: "http://localhost:3000",
    })
    .send({ invitationId })
    .expect(200);

  const members = await test.prisma.member.findMany({ where: { organizationId } });
  expect(members).toMatchObject([{ userId, role: "SCHOOL_ADMIN" }]);
});

it("sends the same email when Better Auth itself creates an invitation", async () => {
  const { organizationId } = await createSchool(test.prisma);
  const organization = await test.prisma.organization.findUniqueOrThrow({
    where: { id: organizationId },
  });
  const { plugins } = test.app.get(AuthService).auth.options;
  const { options } = plugins.find(({ id }) => id === "organization") as unknown as {
    options: { sendInvitationEmail: (invitation: object) => Promise<void> };
  };

  await options.sendInvitationEmail({ id: "test-token", email: INVITED, organization });

  await vi.waitFor(() => expect(test.mail.sent).toHaveLength(1));
  const [message] = test.mail.sent;
  expect(message).toMatchObject({ to: INVITED, subject: "მოწვევა სკოლის პანელში" });
  expect(message?.html).toContain('href="http://localhost:3000/invite/test-token"');
  expect(message?.html).toContain(organization.name);
});
