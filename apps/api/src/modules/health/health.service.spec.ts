import { ServiceUnavailableException } from "@nestjs/common";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../../common/prisma.service";
import { HealthService } from "./health.service";

function serviceWith(query: () => Promise<unknown>): HealthService {
  return new HealthService({ $queryRaw: vi.fn(query) } as unknown as PrismaService);
}

describe("HealthService", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("passes when the database answers", async () => {
    const service = serviceWith(() => Promise.resolve([{ "?column?": 1 }]));
    await expect(service.assertDatabaseReachable()).resolves.toBeUndefined();
  });

  it("fails when the database does not answer", async () => {
    const service = serviceWith(() => Promise.reject(new Error("ECONNREFUSED")));
    await expect(service.assertDatabaseReachable()).rejects.toThrow(ServiceUnavailableException);
  });

  it("fails when the database accepts the query but never answers", async () => {
    vi.useFakeTimers();
    const check = serviceWith(() => new Promise(() => {})).assertDatabaseReachable();
    const outcome = expect(check).rejects.toThrow(ServiceUnavailableException);
    await vi.advanceTimersByTimeAsync(5_000);
    await outcome;
  });
});
