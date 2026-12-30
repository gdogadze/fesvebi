import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../test/create-test-app";
import { createUser } from "../test/factories/user.factory";
import { runCommand } from "./run-command";

let test: TestApp;
const output = [vi.spyOn(console, "log"), vi.spyOn(console, "error")];

beforeAll(async () => {
  test = await createTestApp();
});

afterAll(() => test.app.close());

afterEach(() => {
  for (const spy of output) spy.mockClear();
});

const printed = () => output.flatMap(({ mock }) => mock.calls.map(String)).join("\n");

const operators = () => test.prisma.user.count({ where: { platformRole: "OPERATOR" } });

const roleOf = async (id: string) =>
  (await test.prisma.user.findUniqueOrThrow({ where: { id } })).platformRole;

it("operator:grant makes an existing user an operator, and nobody else", async () => {
  const user = await createUser(test.prisma, { email: "operator@example.com" });
  const other = await createUser(test.prisma);

  expect(await runCommand(test.app, ["operator:grant", "Operator@example.com"])).toBe(0);

  expect(await roleOf(user.id)).toBe("OPERATOR");
  expect(await roleOf(other.id)).toBeNull();
  expect(printed().toLowerCase()).not.toContain(user.email);
});

it("operator:grant fails for an unknown email and changes nothing", async () => {
  const before = await operators();

  expect(await runCommand(test.app, ["operator:grant", "unknown@example.com"])).toBe(1);

  expect(await operators()).toBe(before);
  expect(await test.prisma.user.count({ where: { email: "unknown@example.com" } })).toBe(0);
  expect(printed()).toContain("No user has this email address");
  expect(printed()).not.toContain("unknown@example.com");
});

it.each([[[]], [["operator:grant"]], [["operator:revoke", "a@example.com"]]])(
  "explains the usage for %j",
  async (args) => {
    expect(await runCommand(test.app, args)).toBe(1);

    expect(printed()).toContain("Usage:");
  },
);
