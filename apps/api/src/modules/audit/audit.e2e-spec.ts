import {
  type CanActivate,
  Controller,
  type ExecutionContext,
  Injectable,
  Module,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMunicipality } from "../../../test/factories/municipality.factory";
import {
  type AuditContext,
  Audited,
  CurrentAuditContext,
} from "../../common/decorators/audited.decorator";
import { TransactionService } from "../../common/transaction.service";
import { AuditModule } from "./audit.module";
import { type AuditChange, AuditService, type ScalarField } from "./audit.service";

const ACTOR_ID = "test-actor";

/** Stands in for the auth guard, which puts the session's user on the request. */
@Injectable()
class ProbeSessionGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    context.switchToHttp().getRequest<{ user?: { id: string } }>().user = { id: ACTOR_ID };
    return true;
  }
}

@Controller("probe")
class ProbeController {
  constructor(
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
  ) {}

  @Post("without-session")
  @Audited("municipality.create")
  withoutSession(@CurrentAuditContext() context: AuditContext) {
    return context;
  }

  @Post("without-action")
  @UseGuards(ProbeSessionGuard)
  withoutAction(@CurrentAuditContext() context: AuditContext) {
    return context;
  }

  @Post(":id")
  @UseGuards(ProbeSessionGuard)
  @Audited("municipality.create")
  save(@Param("id") id: string, @CurrentAuditContext() context: AuditContext) {
    return this.write(id, context, () => {});
  }

  @Post(":id/rollback")
  @UseGuards(ProbeSessionGuard)
  @Audited("municipality.create")
  saveAndFail(@Param("id") id: string, @CurrentAuditContext() context: AuditContext) {
    return this.write(id, context, () => {
      throw new Error("failed after the audit entry was written");
    });
  }

  private write(id: string, context: AuditContext, beforeCommit: () => void) {
    return this.transactions.run(async (tx) => {
      const after = await createMunicipality(tx, { id });
      await this.audit.record(tx, {
        ...context,
        entityType: "municipality",
        entityId: id,
        fields: ["id"],
        after,
      });
      beforeCommit();
    });
  }
}

@Module({ imports: [AuditModule], controllers: [ProbeController] })
class ProbeModule {}

describe("audit log", () => {
  let test: TestApp;

  beforeEach(async () => {
    test = await createTestApp({}, [ProbeModule]);
  });

  afterEach(() => test.app.close());

  function post(path: string) {
    return request(test.app.getHttpServer()).post(`/api/v1/probe/${path}`);
  }

  function entries() {
    return test.prisma.auditLog.findMany();
  }

  describe("an audited request", () => {
    it("leaves exactly one entry that says who did what, to what and from where", async () => {
      await post("committed").set("x-forwarded-for", "203.0.113.7, 198.51.100.1").expect(201);

      expect(await entries()).toEqual([
        {
          id: expect.any(String) as string,
          actorId: ACTOR_ID,
          action: "municipality.create",
          entityType: "municipality",
          entityId: "committed",
          before: null,
          after: { id: "committed" },
          ip: "203.0.113.7",
          createdAt: expect.any(Date) as Date,
        },
      ]);
    });

    it("leaves no entry when its transaction rolls back", async () => {
      await post("rolled-back/rollback").expect(500);

      expect(await test.prisma.municipality.count()).toBe(0);
      expect(await entries()).toEqual([]);
    });

    it.each(["donor@example.com", "fe80::1%free-text"])(
      "does not store the forwarded value %s, which is not a plain IP address",
      async (forwarded) => {
        await post("committed").set("x-forwarded-for", forwarded).expect(201);

        expect(await entries()).toMatchObject([{ ip: null }]);
      },
    );

    it.each(["without-session", "without-action"])("fails %s", async (path) => {
      await post(path).expect(500);
    });
  });

  describe("the table", () => {
    beforeEach(() =>
      test.app.get(AuditService).record(test.prisma, {
        actorId: null,
        action: "probe.create",
        entityType: "probe",
        entityId: "test-probe",
      }),
    );

    it.each([
      ["UPDATE", `UPDATE "audit_log" SET "action" = 'probe.forged'`],
      ["DELETE", `DELETE FROM "audit_log"`],
      ["TRUNCATE", `TRUNCATE "audit_log"`],
    ])("rejects %s", async (operation, sql) => {
      await expect(test.prisma.$executeRawUnsafe(sql)).rejects.toThrow(
        `audit_log is append-only: ${operation} is forbidden`,
      );

      expect(await entries()).toMatchObject([{ action: "probe.create" }]);
    });
  });

  describe("before and after", () => {
    async function store<Row extends object>(change: AuditChange<Row>) {
      await test.app.get(AuditService).record(test.prisma, {
        actorId: null,
        action: "probe.update",
        entityType: "probe",
        entityId: "test-probe",
        ...change,
      });
      const [entry] = await entries();
      return entry;
    }

    it("hold only the listed fields", async () => {
      const row = { status: "DRAFT", studentName: "Test Student", note: "about Test Student" };

      const entry = await store({
        fields: ["status"],
        before: row,
        after: { ...row, status: "CONFIRMED" },
      });

      expect(entry).toMatchObject({ before: { status: "DRAFT" }, after: { status: "CONFIRMED" } });
      expect(JSON.stringify(entry)).not.toContain("Student");
    });

    it("cannot list a relation", () => {
      expectTypeOf<
        ScalarField<{ id: string; amountTetri: bigint; school: { name: string } }>
      >().toEqualTypeOf<"id" | "amountTetri">();
    });

    it("hide personal data and credentials even in a listed field", async () => {
      const after: Record<string, string> = {
        contactEmail: "donor@example.com",
        iban: "GE29NB0000000101904917",
        statusToken: "s3cret",
        publicName: "Test Donor",
        description: "write to donor@example.com, pay to GE29NB0000000101904917",
      };

      const entry = await store({ fields: Object.keys(after), after });

      expect(Object.keys(Object(entry?.after) as object).sort()).toEqual(Object.keys(after).sort());
      expect(JSON.stringify(entry)).not.toMatch(/donor|GE29NB|s3cret/i);
    });

    it("keep money exact and dates readable", async () => {
      const after = { amountTetri: 9007199254740993n, paidAt: new Date("2026-01-02T03:04:05Z") };

      expect(await store({ fields: ["amountTetri", "paidAt"], after })).toMatchObject({
        after: { amountTetri: "9007199254740993", paidAt: "2026-01-02T03:04:05.000Z" },
      });
    });
  });
});
