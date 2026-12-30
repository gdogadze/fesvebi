import { AsyncLocalStorage } from "node:async_hooks";
import type { GenericEndpointContext } from "better-auth";
import { isPlainIp } from "../../common/decorators/audited.decorator";
import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import type { AuditService } from "../audit/audit.service";

const ACCEPT_PATH = "/organization/accept-invitation";

/** The transaction that Better Auth has open now. */
const openTransaction = new AsyncLocalStorage<Prisma.TransactionClient>();

/** Better Auth's hooks do not receive its transaction, so its client has to keep it for them. */
export function exposeTransactions(prisma: PrismaClient): PrismaClient {
  return new Proxy(prisma, {
    get(client, property) {
      if (property !== "$transaction") return Reflect.get(client, property) as unknown;
      return <Result>(work: (tx: Prisma.TransactionClient) => Promise<Result>) =>
        client.$transaction((tx) => openTransaction.run(tx, () => work(tx)));
    },
  });
}

/**
 * Records who became a member of which school. For the `before` hook of a session update:
 * accepting an invitation activates the school in the same transaction, right after it creates the
 * member, and an error here rolls both back. The hooks named after invitations run outside of it.
 */
export async function auditAcceptance(
  audit: AuditService,
  { activeOrganizationId }: Record<string, unknown>,
  ctx: GenericEndpointContext | null,
): Promise<void> {
  if (ctx?.path !== ACCEPT_PATH || typeof activeOrganizationId !== "string") return;
  const userId = ctx.context.session?.user.id;
  const tx = openTransaction.getStore();
  if (!tx || !userId) throw new Error("An invitation is accepted outside of a transaction");

  const { organization, ...member } = await tx.member.findFirstOrThrow({
    where: { organizationId: activeOrganizationId, userId },
    orderBy: { createdAt: "desc" },
    include: { organization: { include: { school: true } } },
  });
  await audit.record(tx, {
    actorId: userId,
    action: "member.join",
    ip: forwardedIp(ctx.headers),
    entityType: "member",
    // Not the ID of the invitation: that one is the token of its link.
    entityId: member.id,
    fields: ["schoolId", "role"],
    after: { ...member, schoolId: organization.school?.id },
  });
}

/** The same address as `request.ip`, which Better Auth does not pass on. */
function forwardedIp(headers: Headers | undefined): string | undefined {
  const ip = headers?.get("x-forwarded-for")?.split(",", 1)[0]?.trim();
  return ip && isPlainIp(ip) ? ip : undefined;
}
