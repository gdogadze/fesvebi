import { Controller, Injectable, Module, Param, Post } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { createMunicipality } from "../../../test/factories/municipality.factory";
import { Public } from "../../common/decorators/public.decorator";
import { type DomainEvent, TransactionService } from "../../common/transaction.service";
import { MailService } from "./mail.service";
import { NotificationsModule } from "./notifications.module";

interface ProbeSaved extends DomainEvent {
  name: "probe.saved";
  id: string;
}

@Public()
@Controller("probe")
class ProbeController {
  constructor(private readonly transactions: TransactionService) {}

  @Post(":id")
  save(@Param("id") id: string) {
    return this.write(id, () => {});
  }

  @Post(":id/rollback")
  saveAndFail(@Param("id") id: string) {
    return this.write(id, () => {
      throw new Error("failed after the event was registered");
    });
  }

  private write(id: string, beforeCommit: () => void) {
    return this.transactions.run(async (tx, emitAfterCommit) => {
      await createMunicipality(tx, { id });
      emitAfterCommit<ProbeSaved>({ name: "probe.saved", id });
      beforeCommit();
    });
  }
}

@Injectable()
class ProbeListener {
  constructor(private readonly mail: MailService) {}

  @OnEvent("probe.saved")
  onSaved({ id }: ProbeSaved) {
    return this.mail.send({
      to: "donor@example.com",
      template: "test",
      props: { link: `https://example.com/${id}` },
    });
  }
}

@Module({
  imports: [NotificationsModule],
  controllers: [ProbeController],
  providers: [ProbeListener],
})
class ProbeModule {}

describe("emails sent for domain events", () => {
  let test: TestApp;

  beforeEach(async () => {
    test = await createTestApp({}, [ProbeModule]);
  });

  afterEach(() => test.app.close());

  function post(path: string) {
    return request(test.app.getHttpServer()).post(`/api/v1/probe/${path}`);
  }

  function storedIds() {
    return test.prisma.municipality.findMany().then((rows) => rows.map(({ id }) => id));
  }

  it("sends one email after a commit and none after a rollback", async () => {
    await post("rolled-back/rollback").expect(500);
    await post("committed").expect(201);

    // Waiting for the second email shows that the first request had its chance to send one.
    await vi.waitFor(() => expect(test.mail.sent).not.toHaveLength(0));
    expect(test.mail.sent).toHaveLength(1);
    expect(test.mail.sent[0]?.html).toContain("https://example.com/committed");
    expect(await storedIds()).toEqual(["committed"]);
  });

  it("keeps the response and the saved data when the email cannot be sent", async () => {
    test.mail.failure = new Error("Resend is down");

    await post("committed").expect(201);

    await vi.waitFor(() => expect(test.mail.attempts).toBe(1));
    expect(await storedIds()).toEqual(["committed"]);
  });
});
