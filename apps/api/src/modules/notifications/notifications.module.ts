import { Module } from "@nestjs/common";
import { ENV } from "../../common/config/config.module";
import { createMailTransport, MAIL_TRANSPORT } from "./mail-transport";
import { MailService } from "./mail.service";

@Module({
  providers: [
    MailService,
    { provide: MAIL_TRANSPORT, useFactory: createMailTransport, inject: [ENV] },
  ],
  exports: [MailService],
})
export class NotificationsModule {}
