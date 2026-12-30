import {
  INVITATION_ALREADY_ACCEPTED,
  INVITATION_EMAIL_MISMATCH,
  INVITATION_EXPIRED,
  INVITATION_NOT_FOUND,
} from "@fesvebi/shared/invitation";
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
    return { schoolName: invitation.organization.name, role: invitation.role };
  }

  /**
   * Invites someone to a school. Writes the row that Better Auth's own `createInvitation` would,
   * because that one cannot run in our transaction and needs an inviter who is a member.
   */
  async create(
    tx: Prisma.TransactionClient,
    emitAfterCommit: EmitAfterCommit,
    { email, ...invitation }: Pick<Invitation, "organizationId" | "email" | "role" | "inviterId">,
  ): Promise<void> {
    const created = await tx.invitation.create({
      data: {
        ...invitation,
        id: generateId(),
        // Better Auth stores addresses in lower case.
        email: email.toLowerCase(),
        expiresAt: new Date(Date.now() + INVITATION_HOURS * 60 * 60 * 1_000),
      },
      select: { id: true, email: true, organization: { select: { name: true } } },
    });
    emitAfterCommit<InvitationCreated>({ name: "invitation.created", invitation: created });
  }

  @OnEvent("invitation.created")
  async sendEmail({ invitation }: InvitationCreated): Promise<void> {
    await this.mail.send(invitationEmail(this.env, invitation));
  }
}
