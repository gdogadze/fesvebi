import { transferDeadline, transferInstructionsOf } from "@fesvebi/shared/pledge";
import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { PrismaService } from "../../common/prisma.service";
import { MailService } from "./mail.service";

/** Tells donors how to transfer the money and what happens with it. */
@Injectable()
export class DonorEmailsListener {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /** The link comes with the event, because the database has only the hash of its token. */
  @OnEvent("pledge.created")
  async onPledgeCreated(event: { pledgeId: string; statusUrl: string }): Promise<void> {
    const { donorEmail, amountTetri, referenceCode, expiresAt, round } =
      await this.prisma.pledge.findUniqueOrThrow({
        where: { id: event.pledgeId },
        include: { round: { include: { recipient: true } } },
      });
    const { recipient, fundraisingEndsAt } = round;
    if (!recipient || !fundraisingEndsAt) throw new Error("The round has incomplete terms");
    await this.mail.send({
      to: donorEmail,
      template: "pledgeCreated",
      props: {
        amountTetri,
        instructions: transferInstructionsOf(recipient, referenceCode),
        deadline: transferDeadline(expiresAt, fundraisingEndsAt),
        statusUrl: event.statusUrl,
      },
    });
  }
}
