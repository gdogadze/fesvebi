import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { NotificationsModule } from "../notifications/notifications.module";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { InvitationsService } from "./invitations.service";
import { OperatorsService } from "./operators.service";
import { SessionGuard } from "./session.guard";

@Module({
  imports: [NotificationsModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    InvitationsService,
    OperatorsService,
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
  exports: [InvitationsService],
})
export class AuthModule {}
