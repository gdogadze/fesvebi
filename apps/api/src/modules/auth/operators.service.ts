import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../common/prisma.service";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class OperatorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Makes an existing user an operator. Returns `false` when nobody has this email address. */
  async grant(email: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      // Better Auth stores addresses in lower case.
      const before = await tx.user.findUnique({ where: { email: email.toLowerCase() } });
      if (!before) return false;
      if (before.platformRole === "OPERATOR") return true;
      const { id } = before;
      const after = await tx.user.update({ where: { id }, data: { platformRole: "OPERATOR" } });
      await this.audit.record(tx, {
        // The command does not know who runs it.
        actorId: null,
        action: "operator.grant",
        entityType: "user",
        entityId: id,
        fields: ["platformRole"],
        before,
        after,
      });
      return true;
    });
  }
}
