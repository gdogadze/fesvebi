import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { PrismaService } from "../../common/prisma.service";

const TIMEOUT_MS = 5_000;

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  async assertDatabaseReachable(): Promise<void> {
    try {
      // An open connection to a frozen database would otherwise wait forever.
      await Promise.race([this.prisma.$queryRaw`SELECT 1`, failAfter(TIMEOUT_MS)]);
    } catch (cause) {
      throw new ServiceUnavailableException({ code: "DATABASE_UNAVAILABLE" }, { cause });
    }
  }
}

function failAfter(ms: number): Promise<never> {
  return new Promise((_resolve, reject) => {
    setTimeout(() => reject(new Error(`No answer within ${ms} ms`)), ms).unref();
  });
}
