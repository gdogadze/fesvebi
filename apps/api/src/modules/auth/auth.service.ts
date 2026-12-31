import { Inject, Injectable } from "@nestjs/common";
import { ENV } from "../../common/config/config.module";
import type { Env } from "../../common/config/env";
import { PrismaService } from "../../common/prisma.service";
import { AuditService } from "../audit/audit.service";
import { DonationsService } from "../donations/donations.service";
import { MailService } from "../notifications/mail.service";
import { type Auth, createAuth } from "./create-auth";

@Injectable()
export class AuthService {
  readonly auth: Auth;

  constructor(
    @Inject(ENV) env: Env,
    prisma: PrismaService,
    mail: MailService,
    audit: AuditService,
    donations: DonationsService,
  ) {
    this.auth = createAuth(env, prisma, mail, audit, donations);
  }
}
