import { Module } from "@nestjs/common";
import { ENV } from "../../common/config/config.module";
import { ApplicantEmailsListener } from "./applicant-emails.listener";
import { DonorEmailsListener } from "./donor-emails.listener";
import { createMailTransport, MAIL_TRANSPORT } from "./mail-transport";
import { MailService } from "./mail.service";
import { OperatorEmailsListener } from "./operator-emails.listener";
import { SchoolEmailsListener } from "./school-emails.listener";

@Module({
  providers: [
    MailService,
    ApplicantEmailsListener,
    DonorEmailsListener,
    OperatorEmailsListener,
    SchoolEmailsListener,
    { provide: MAIL_TRANSPORT, useFactory: createMailTransport, inject: [ENV] },
  ],
  exports: [MailService],
})
export class NotificationsModule {}
