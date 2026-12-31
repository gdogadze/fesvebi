import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuditModule } from "../audit/audit.module";
import { DonationsModule } from "../donations/donations.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { InvitationsController } from "./invitations.controller";
import { InvitationsService } from "./invitations.service";
import { OperatorsService } from "./operators.service";
import { SessionGuard } from "./session.guard";

@Module({
  imports: [AuditModule, DonationsModule, NotificationsModule],
  controllers: [AuthController, InvitationsController],
  providers: [
    AuthService,
    InvitationsService,
    OperatorsService,
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
  exports: [InvitationsService],
})
export class AuthModule {}
