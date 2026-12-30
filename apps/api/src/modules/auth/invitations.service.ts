import { Inject, Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { generateId } from "better-auth";
import { ENV } from "../../common/config/config.module";
import type { Env } from "../../common/config/env";
import type { DomainEvent, EmitAfterCommit } from "../../common/transaction.service";
import type { Invitation, Prisma } from "../../generated/prisma/client";
import { MailService } from "../notifications/mail.service";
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
  ) {}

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
