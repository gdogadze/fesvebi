import {
  INVITATION_ALREADY_ACCEPTED,
  INVITATION_EMAIL_MISMATCH,
  INVITATION_EXPIRED,
  INVITATION_NOT_FOUND,
} from "@fesvebi/shared/invitation";
import { INVITATION_ALREADY_PENDING, SCHOOL_MEMBER_EXISTS } from "@fesvebi/shared/school-members";
import {
  ConflictException,
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { generateId } from "better-auth";
import { ENV } from "../../common/config/config.module";
import type { Env } from "../../common/config/env";
import { lockMembership } from "../../common/lock-membership";
import { PrismaService } from "../../common/prisma.service";
import type { DomainEvent, EmitAfterCommit } from "../../common/transaction.service";
import type { Invitation, Prisma } from "../../generated/prisma/client";
import { MailService } from "../notifications/mail.service";
import type { InvitationDto } from "./dto/invitation.dto";
import { INVITATION_HOURS, invitationEmail, type SentInvitation } from "./invitation-email";

interface InvitationCreated extends DomainEvent {
  name: "invitation.created";
  invitation: SentInvitation;
}

@Injectable()
export class InvitationsService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly mail: MailService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Shows an invitation to the person who can accept it, and tells why it cannot be accepted.
   * Better Auth's own `get-invitation` refuses those of an operator, who is not a member, and has
   * one answer for an expired and an accepted invitation.
   */
  async find(token: string, userId: string): Promise<InvitationDto> {
    const [invitation, user] = await Promise.all([
      this.prisma.invitation.findUnique({ where: { id: token }, include: { organization: true } }),
      this.prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    ]);
    if (!invitation) throw new NotFoundException({ code: INVITATION_NOT_FOUND });
    // Before the other answers: nobody else learns what has become of the invitation.
    if (!user.emailVerified || user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new ForbiddenException({ code: INVITATION_EMAIL_MISMATCH });
    }
    if (invitation.status === "accepted") {
      throw new ConflictException({ code: INVITATION_ALREADY_ACCEPTED });
    }
    if (invitation.status !== "pending") {
      throw new NotFoundException({ code: INVITATION_NOT_FOUND });
    }
    if (invitation.expiresAt < new Date()) throw new GoneException({ code: INVITATION_EXPIRED });
    if (await isMember(this.prisma, invitation.organizationId, user.email)) {
      throw new ConflictException({ code: SCHOOL_MEMBER_EXISTS });
    }
    return { schoolName: invitation.organization.name, role: invitation.role };
  }

  /**
   * Invites someone to a school. Writes the row that Better Auth's own `createInvitation` would,
   * because that one cannot run in our transaction and needs an inviter who is a member.
   * Refuses a member of the school and an address that can still accept another invitation to it.
   */
  async create(
    tx: Prisma.TransactionClient,
    emitAfterCommit: EmitAfterCommit,
    {
      organizationId,
      role,
      inviterId,
      ...invited
    }: Pick<Invitation, "organizationId" | "email" | "role" | "inviterId">,
  ): Promise<Invitation> {
    // Better Auth stores addresses in lower case.
    const email = invited.email.toLowerCase();
    // Of two invitations of one address at the same moment, the second waits and finds the first.
    await lockMembership(tx, organizationId);
    if (await isMember(tx, organizationId, email)) {
      throw new ConflictException({ code: SCHOOL_MEMBER_EXISTS });
    }
    if (await tx.invitation.findFirst({ where: { ...pendingIn(organizationId), email } })) {
      throw new ConflictException({ code: INVITATION_ALREADY_PENDING });
    }
    const { organization, ...invitation } = await tx.invitation.create({
      data: {
        id: generateId(),
        organizationId,
        email,
        role,
        inviterId,
        expiresAt: new Date(Date.now() + INVITATION_HOURS * 60 * 60 * 1_000),
      },
      include: { organization: { select: { name: true } } },
    });
    emitAfterCommit<InvitationCreated>({
      name: "invitation.created",
      invitation: { id: invitation.id, email, organization },
    });
    return invitation;
  }

  /** The invitations to a school that can still be accepted, the oldest first. */
  listPending(organizationId: string): Promise<Invitation[]> {
    return this.prisma.invitation.findMany({
      where: pendingIn(organizationId),
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  }

  /**
   * Makes the link of an invitation useless. Better Auth accepts an invitation with the same
   * condition on the status, so only one of the two can happen.
   */
  async cancel(
    tx: Prisma.TransactionClient,
    { id, organizationId }: Pick<Invitation, "id" | "organizationId">,
  ): Promise<Invitation> {
    const [cancelled] = await tx.invitation.updateManyAndReturn({
      where: { id, organizationId, status: "pending" },
      data: { status: "canceled" },
    });
    if (cancelled) return cancelled;
    const invitation = await tx.invitation.findFirst({ where: { id, organizationId } });
    if (invitation?.status === "accepted") {
      throw new ConflictException({ code: INVITATION_ALREADY_ACCEPTED });
    }
    throw new NotFoundException({ code: INVITATION_NOT_FOUND });
  }

  @OnEvent("invitation.created")
  async sendEmail({ invitation }: InvitationCreated): Promise<void> {
    await this.mail.send(invitationEmail(this.env, invitation));
  }
}

async function isMember(
  client: Prisma.TransactionClient,
  organizationId: string,
  email: string,
): Promise<boolean> {
  return (await client.member.count({ where: { organizationId, user: { email } } })) > 0;
}

/** An expired invitation keeps its status. */
function pendingIn(organizationId: string) {
  return { organizationId, status: "pending", expiresAt: { gt: new Date() } };
}
