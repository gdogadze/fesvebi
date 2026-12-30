import { Module } from "@nestjs/common";
import { ENV } from "../../common/config/config.module";
import { createMailTransport, MAIL_TRANSPORT } from "./mail-transport";
import { MailService } from "./mail.service";
import { OperatorEmailsListener } from "./operator-emails.listener";

@Module({
  providers: [
    MailService,
    OperatorEmailsListener,
    { provide: MAIL_TRANSPORT, useFactory: createMailTransport, inject: [ENV] },
  ],
  exports: [MailService],
})
export class NotificationsModule {}
