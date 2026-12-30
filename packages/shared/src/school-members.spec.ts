import { expect, it } from "vitest";
import { schoolInvitationSchema } from "./school-members.js";

const INVITATION = { email: "accountant@example.com", role: "SCHOOL_ACCOUNTANT" };

it.each(["SCHOOL_ACCOUNTANT", "SCHOOL_ADMIN"])("accepts an invitation of a %s", (role) => {
  expect(schoolInvitationSchema.parse({ ...INVITATION, role })).toEqual({ ...INVITATION, role });
});

it.each([
  ["email", "not-an-email"],
  ["email", undefined],
  ["email", `${"a".repeat(250)}@example.com`],
  ["role", "OPERATOR"],
  ["role", "owner"],
  ["role", undefined],
])("refuses the %s %j", (field, value) => {
  const result = schoolInvitationSchema.safeParse({ ...INVITATION, [field]: value });

  expect(result.error?.issues.map(({ path }) => path)).toEqual([[field]]);
});
