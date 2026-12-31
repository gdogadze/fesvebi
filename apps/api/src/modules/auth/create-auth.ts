import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@fesvebi/shared/auth";
import { Logger } from "@nestjs/common";
import { betterAuth, type GenericEndpointContext } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { createAuthMiddleware, isAPIError } from "better-auth/api";
import { magicLink, organization, twoFactor } from "better-auth/plugins";
import { defaultAc } from "better-auth/plugins/organization/access";
import type { Env } from "../../common/config/env";
import { PlatformRole, SchoolRole } from "../../generated/prisma/enums";
import type { PrismaClient } from "../../generated/prisma/client";
import type { AuditService } from "../audit/audit.service";
import type { DonationsService } from "../donations/donations.service";
import type { MailService } from "../notifications/mail.service";
import { auditAcceptance, exposeTransactions } from "./audit-acceptance";
import { INVITATION_HOURS, invitationEmail } from "./invitation-email";
import { DISABLED_MEMBERSHIP_PATHS, refuseSecondMembership } from "./membership";
import { confirmEmailAfterReset, DISABLED_PASSWORD_PATHS, resetPasswordLink } from "./password";
import { PasswordAttempts } from "./password-attempts";
import { DISABLED_TWO_FACTOR_PATHS, limitTwoFactorAttempts, verifySession } from "./two-factor";

const SESSION_DAYS = 30;
/** How long a session of a school member or an operator lives without a visit. */
const STAFF_IDLE_HOURS = 12;
/** A visit is written to `session.updatedAt` at most this often, so idle time can start early. */
const VISIT_INTERVAL_MINUTES = 5;
const MAGIC_LINK_MINUTES = 5;
const CONFIRMATION_LINK_HOURS = 24;
const RESET_LINK_MINUTES = 60;

/**
 * Nothing here needs them: Google is linked by signing in with it, and nobody has a name. With them
 * a user could still store Google's tokens, a name and a picture.
 */
const DISABLED_ACCOUNT_PATHS = ["/link-social", "/update-user"];

interface ConfirmableUser {
  id: string;
  email: string;
  emailVerified: boolean;
}

/** Google is only asked who the user is. Its tokens are never used, so none is stored. */
const NO_TOKENS = { accessToken: null, refreshToken: null, idToken: null };

export type Auth = ReturnType<typeof createAuth>;

export function createAuth(
  env: Env,
  prisma: PrismaClient,
  mail: MailService,
  audit: AuditService,
  donations: DonationsService,
) {
  /** Gives a donor the pledges they made as a guest, once the address is known to be theirs. */
  const attachPledges = async ({ id, email, emailVerified }: ConfirmableUser): Promise<void> => {
    if (emailVerified) await donations.attachGuestPledges(id, email);
  };
  /** The requests that are confirming an address now. Both hooks of an update get the same one. */
  const confirmingRequests = new WeakSet<GenericEndpointContext>();
  const logger = new Logger("BetterAuth");
  const passwordAttempts = new PasswordAttempts();
  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    // Also decides `Secure` on the cookies: https has it, http (local development) does not.
    baseURL: env.BETTER_AUTH_URL,
    basePath: "/api/auth",
    trustedOrigins: [env.BETTER_AUTH_URL],
    database: prismaAdapter(exposeTransactions(prisma), {
      provider: "postgresql",
      transaction: true,
    }),
    session: {
      expiresIn: SESSION_DAYS * 24 * 60 * 60,
      updateAge: VISIT_INTERVAL_MINUTES * 60,
      additionalFields: {
        // `input: false`: no request can set it, only `verifySession`.
        twoFactorVerified: {
          type: "boolean",
          required: false,
          defaultValue: false,
          input: false,
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        passwordAttempts.count(ctx.path, ctx.body);
        const { authCookies, secret } = ctx.context;
        const token = await ctx.getSignedCookie(authCookies.sessionToken.name, secret);
        if (!token) return;
        await endIdleStaffSession(prisma, token);
        await limitTwoFactorAttempts(prisma, ctx.path, token);
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (isAPIError(ctx.context.returned)) return;
        passwordAttempts.reset(ctx.path, ctx.body);
        await verifySession(prisma, ctx);
      }),
    },
    disabledPaths: [
      ...DISABLED_ACCOUNT_PATHS,
      ...DISABLED_PASSWORD_PATHS,
      ...DISABLED_TWO_FACTOR_PATHS,
      ...DISABLED_MEMBERSHIP_PATHS,
    ],
    user: {
      additionalFields: {
        // `input: false`: no request can set it.
        platformRole: { type: Object.values(PlatformRole), required: false, input: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      // Anybody can register any address. It also hides from them whether it has an account.
      requireEmailVerification: true,
      // The answer for an address with an account. It has to look like a new user, whose name and
      // picture are dropped below.
      customSyntheticUser: ({ coreFields, additionalFields, id }) => ({
        ...coreFields,
        ...additionalFields,
        name: "",
        image: null,
        twoFactorEnabled: false,
        id,
      }),
      onExistingUserSignUp: ({ user }) =>
        mail.send({
          to: user.email,
          template: "accountExists",
          props: { link: `${env.BETTER_AUTH_URL}/forgot-password` },
        }),
      resetPasswordTokenExpiresIn: RESET_LINK_MINUTES * 60,
      revokeSessionsOnPasswordReset: true,
      // Not awaited: the time it takes would tell that the address has an account.
      sendResetPassword: ({ user, url, token }) => {
        void mail.send({
          to: user.email,
          template: "resetPassword",
          props: { link: resetPasswordLink(env, url, token), validMinutes: RESET_LINK_MINUTES },
        });
        return Promise.resolve();
      },
      onPasswordReset: async ({ user }) => {
        if (user.emailVerified) return;
        await confirmEmailAfterReset(prisma, user);
        await attachPledges({ ...user, emailVerified: true });
      },
    },
    emailVerification: {
      expiresIn: CONFIRMATION_LINK_HOURS * 60 * 60,
      sendOnSignUp: true,
      // Only after the right password, so a lost or expired link needs no form of its own.
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: ({ user, url }) =>
        mail.send({
          to: user.email,
          template: "confirmEmail",
          props: { link: url, validHours: CONFIRMATION_LINK_HOURS },
        }),
    },
    // The identifier of a password reset has the token of its link.
    verification: {
      storeIdentifier: { default: "plain", overrides: { "reset-password": "hashed" } },
    },
    socialProviders: googleProvider(env),
    account: { updateAccountOnSignIn: false },
    databaseHooks: {
      user: {
        create: {
          // Of a user only the email is kept (design doc §15).
          before: () => Promise.resolve({ data: { name: "", image: null } }),
          // A sign-in link or Google: the address is confirmed from the start.
          after: attachPledges,
        },
        // The address is confirmed later, by the link in an email or by Google. Better Auth sends
        // `emailVerified: true` only then, and only `before` sees what an update changes. Any other
        // update, such as turning 2FA on, must not attach what was pledged after the confirmation.
        update: {
          before: ({ emailVerified }, ctx) => {
            if (emailVerified && ctx) confirmingRequests.add(ctx);
            return Promise.resolve();
          },
          after: async (user, ctx) => {
            if (ctx && confirmingRequests.delete(ctx)) await attachPledges(user);
          },
        },
      },
      session: {
        create: {
          before: async ({ userId, activeOrganizationId }) => ({
            data: {
              // Turning 2FA on replaces the session with a copy, which keeps the chosen school.
              // After a sign-in the only school of a member would have to be chosen every time.
              activeOrganizationId:
                activeOrganizationId ?? (await findOnlyOrganization(prisma, userId)),
              // Like the address below: nobody uses it, so it is not collected.
              userAgent: null,
            },
          }),
        },
        update: { before: (session, ctx) => auditAcceptance(audit, session, ctx) },
      },
      verification: {
        create: { before: ({ value }) => Promise.resolve({ data: { value: withoutName(value) } }) },
      },
      account: {
        create: { before: () => Promise.resolve({ data: NO_TOKENS }) },
        update: { before: () => Promise.resolve({ data: NO_TOKENS }) },
      },
    },
    plugins: [
      magicLink({
        expiresIn: MAGIC_LINK_MINUTES * 60,
        storeToken: "hashed",
        sendMagicLink: ({ email, url }) =>
          mail.send({
            to: email,
            template: "magicLink",
            props: { link: url, validMinutes: MAGIC_LINK_MINUTES },
          }),
      }),
      organization({
        // An organization is a school. Only an operator's approval creates one, and only an
        // invitation makes a member.
        allowUserToCreateOrganization: false,
        creatorRole: SchoolRole.SCHOOL_ADMIN,
        invitationExpiresIn: INVITATION_HOURS * 60 * 60,
        // Only the owner of the invited address may accept, and Google can also sign in a user whose
        // address it has not verified.
        requireEmailVerificationOnInvitation: true,
        organizationHooks: { beforeAcceptInvitation: refuseSecondMembership(prisma) },
        sendInvitationEmail: (invitation) => mail.send(invitationEmail(env, invitation)),
        // No permissions: members are managed only through our own audited endpoints, and Better
        // Auth's `/organization/*` endpoints would go around them.
        roles: {
          [SchoolRole.SCHOOL_ADMIN]: defaultAc.newRole({}),
          [SchoolRole.SCHOOL_ACCOUNTANT]: defaultAc.newRole({}),
        },
      }),
      // Turning 2FA on needs the password only from a user who has one.
      twoFactor({ issuer: "Fesvebi", allowPasswordless: true }),
    ],
    advanced: {
      // A session would store the address of every donor. Audited actions record their own.
      ipAddress: { disableIpTracking: true },
    },
    onAPIError: {
      errorURL: `${env.BETTER_AUTH_URL}/login`,
      // Otherwise an unexpected error is printed with console.error, past the redacting logger.
      throw: true,
    },
    logger: {
      log: (level, message, ...details: unknown[]) => {
        const err = details.find((detail) => detail instanceof Error);
        logger[level === "info" ? "log" : level](
          { err, details: details.filter((detail) => detail !== err) },
          message,
        );
      },
    },
  });
}

/**
 * `expiresIn` is one for all users, so the shorter limit of school members and operators is
 * enforced here. This runs before every Better Auth call, our session guard's included: with the
 * check only in the guard, `/api/auth/get-session` would renew an idle session first.
 */
async function endIdleStaffSession(prisma: PrismaClient, token: string): Promise<void> {
  await prisma.session.deleteMany({
    where: {
      token,
      updatedAt: { lte: new Date(Date.now() - STAFF_IDLE_HOURS * 60 * 60 * 1_000) },
      user: { OR: [{ platformRole: { not: null } }, { members: { some: {} } }] },
    },
  });
}

/** The request for a sign-in link can carry a name, which Better Auth would store with the email. */
function withoutName(value: string): string {
  if (!value.startsWith("{")) return value;
  const stored = JSON.parse(value) as Record<string, unknown>;
  delete stored.name;
  return JSON.stringify(stored);
}

/** The organization of a user who is a member of exactly one. */
async function findOnlyOrganization(prisma: PrismaClient, userId: string): Promise<string | null> {
  const memberships = await prisma.member.findMany({ where: { userId }, take: 2 });
  return memberships.length === 1 ? (memberships[0]?.organizationId ?? null) : null;
}

function googleProvider({ GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET }: Env) {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) return {};
  return {
    google: {
      clientId: GOOGLE_CLIENT_ID,
      clientSecret: GOOGLE_CLIENT_SECRET,
      // Without `profile`, Google does not send the name and the picture at all.
      disableDefaultScope: true,
      scope: ["openid", "email"],
      includeGrantedScopes: false,
    },
  };
}
