import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { PrismaService } from "../../common/prisma.service";
import { MailService } from "./mail.service";

/** Tells the contact of a school what the operator decided about its application. */
@Injectable()
export class ApplicantEmailsListener {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  @OnEvent("application.approved")
  async onApproved({ applicationId }: { applicationId: string }): Promise<void> {
    const { contactEmail, schoolName } = await this.find(applicationId);
    await this.mail.send({
      to: contactEmail,
      template: "applicationApproved",
      props: { schoolName },
    });
  }

  @OnEvent("application.rejected")
  async onRejected({ applicationId }: { applicationId: string }): Promise<void> {
    const { contactEmail, schoolName, reviewNote } = await this.find(applicationId);
    await this.mail.send({
      to: contactEmail,
      template: "applicationRejected",
      props: { schoolName, reviewNote: reviewNote ?? "" },
    });
  }

  private find(id: string) {
    return this.prisma.schoolApplication.findUniqueOrThrow({
      where: { id },
      select: { contactEmail: true, schoolName: true, reviewNote: true },
    });
  }
}
