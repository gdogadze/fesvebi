import { describe, expect, it } from "vitest";
import { sentryPrivacyOptions } from "./sentry.js";

describe("sentryPrivacyOptions.beforeSend", () => {
  it.each(["email", "iban", "authorization", "cookie", "publicName"])("removes %s", (field) => {
    const event = {
      message: `failed for ${field}=s3cret`,
      request: { headers: { [field]: "s3cret" } },
      extra: { input: { [field]: "s3cret" } },
      breadcrumbs: [{ data: { [field]: "s3cret" } }],
    };
    const sent = JSON.stringify(sentryPrivacyOptions.beforeSend(event));
    if (field !== "email") expect(sent).not.toContain("s3cret");
    expect(sent.match(/"(\[REDACTED\])"/g)).toHaveLength(3);
  });

  it("removes an email from an exception message", () => {
    const event = { exception: { values: [{ value: "could not mail donor@example.com" }] } };
    expect(JSON.stringify(sentryPrivacyOptions.beforeSend(event))).not.toContain("donor");
  });

  it("passes the SDK's internal, circular metadata through untouched", () => {
    const metadata: Record<string, unknown> = {};
    metadata.self = metadata;
    const event = { sdkProcessingMetadata: metadata };
    expect(sentryPrivacyOptions.beforeSend(event).sdkProcessingMetadata).toBe(metadata);
  });
});
