import { Logger as PinoLogger } from "nestjs-pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createBuckets } from "../../../test/create-buckets";
import { createTestApp, type TestApp } from "../../../test/create-test-app";
import { FakeTurnstileService } from "../../../test/fake-turnstile.service";
import { loggerOptions } from "../../common/logging/logger-options";
import { FilesService } from "./files.service";

const MARKER = "TEST-CONTENT-MARKER";
const PDF = Buffer.from(`%PDF-1.7\n%${MARKER}\n%%EOF\n`);

// Returns every finished line as it goes to the output. The first app of the process creates the
// one root logger, so this spy has to exist before it.
const streamWrite = vi.spyOn(
  loggerOptions.hooks as { streamWrite: (line: string) => string },
  "streamWrite",
);

let test: TestApp;

beforeAll(async () => {
  test = await createTestApp((await createBuckets()).env);
  test.app.useLogger(test.app.get(PinoLogger));
});

afterAll(() => test.app.close());

it("logs uploads and their failures without the content, the token or a signed URL", async () => {
  const post = (path: string, body: object) =>
    request(test.app.getHttpServer())
      .post(`/api/v1/files/${path}`)
      .set("X-Turnstile-Token", FakeTurnstileService.VALID_TOKEN)
      .send(body);
  const letter = { purpose: "AUTHORIZATION_LETTER", mimeType: "application/pdf", size: PDF.length };
  const presigned = await post("presign", letter).expect(201);
  const { id, uploadUrl, uploadToken } = presigned.body as Record<string, string>;
  await fetch(uploadUrl ?? "", {
    method: "PUT",
    headers: { "Content-Type": letter.mimeType },
    body: PDF,
  });

  await test.prisma.$executeRawUnsafe(`ALTER TABLE "file_object" RENAME COLUMN "key" TO "moved"`);
  await post(`${id}/complete`, { uploadToken }).expect(500);
  await test.prisma.$executeRawUnsafe(`ALTER TABLE "file_object" RENAME COLUMN "moved" TO "key"`);
  await post(`${id}/complete`, { uploadToken }).expect(201);
  const privateUrl = await test.app
    .get(FilesService)
    .getPrivateUrl(id ?? "", { actorId: null, action: "file.view" });

  const output = streamWrite.mock.results.map(({ value }) => String(value)).join("");
  expect(output).toContain('"path":"/api/v1/files/presign"');
  expect(output).toContain('"context":"AllExceptionsFilter"');
  const signatures = [uploadUrl, privateUrl].map((url) =>
    new URL(url ?? "").searchParams.get("X-Amz-Signature"),
  );
  for (const secret of [MARKER, uploadToken, ...signatures]) expect(output).not.toContain(secret);
});
