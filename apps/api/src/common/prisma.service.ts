import { Inject, Injectable, type OnModuleDestroy } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { ENV } from "./config/config.module";
import type { Env } from "./config/env";

const CONNECTION_TIMEOUT_MS = 5_000;

/** Connects on the first query, so the app starts (and reports its health) without a database. */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(ENV) env: Env) {
    super({
      adapter: new PrismaPg({
        connectionString: env.DATABASE_URL,
        connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
      }),
      // The default format prints query arguments, which can contain personal data.
      errorFormat: "minimal",
    });
  }

  onModuleDestroy(): Promise<void> {
    return this.$disconnect();
  }
}
