import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../common/prisma.service";

@Injectable()
export class OperatorsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Makes an existing user an operator. Returns `false` when nobody has this email address. */
  async grant(email: string): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      // Better Auth stores addresses in lower case.
      where: { email: email.toLowerCase() },
      data: { platformRole: "OPERATOR" },
    });
    return count > 0;
  }
}
