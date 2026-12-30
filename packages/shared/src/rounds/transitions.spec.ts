import { describe, expect, it } from "vitest";
import { type RoundStatus, roundStatusSchema } from "./status.js";
import {
  allowedTransitions,
  canResume,
  canTransition,
  isPublicStatus,
  type RoundActor,
} from "./transitions.js";

const STATUSES = roundStatusSchema.options;
const ACTORS: RoundActor[] = ["SCHOOL_ADMIN", "SCHOOL_ACCOUNTANT", "OPERATOR", "SYSTEM"];

/** §8.2 of the technical design, written out again: the test must not read the table it checks. */
const ROWS: [RoundStatus, RoundStatus, RoundActor[], needsReason: boolean][] = [
  ["DRAFT", "IN_REVIEW", ["SCHOOL_ADMIN"], false],
  ["IN_REVIEW", "DRAFT", ["OPERATOR"], true],
  ["READY", "DRAFT", ["OPERATOR"], true],
  ["IN_REVIEW", "READY", ["OPERATOR"], false],
  ["READY", "FUNDRAISING", ["SYSTEM", "SCHOOL_ADMIN"], false],
  ["FUNDRAISING", "DISBURSING", ["SYSTEM", "SCHOOL_ADMIN"], false],
  ["DISBURSING", "CLOSED", ["SCHOOL_ACCOUNTANT", "OPERATOR"], false],
  ["READY", "SUSPENDED", ["OPERATOR", "SCHOOL_ADMIN"], true],
  ["FUNDRAISING", "SUSPENDED", ["OPERATOR", "SCHOOL_ADMIN"], true],
  ["DRAFT", "CANCELLED", ["OPERATOR"], true],
  ["IN_REVIEW", "CANCELLED", ["OPERATOR"], true],
  ["READY", "CANCELLED", ["OPERATOR"], true],
  ["FUNDRAISING", "CANCELLED", ["OPERATOR"], true],
  ["SUSPENDED", "CANCELLED", ["OPERATOR"], true],
  ["CANCELLED", "CLOSED", ["SCHOOL_ACCOUNTANT", "OPERATOR"], false],
];

describe.each(ROWS)("%s → %s", (from, to, allowed, needsReason) => {
  it.each(ACTORS)("by %s", (actor) => {
    expect(canTransition(from, to, actor)).toBe(allowed.includes(actor));
  });

  it("tells whether it needs a reason", () => {
    for (const actor of allowed) {
      const transition = allowedTransitions(from, actor).find((other) => other.to === to);
      expect(transition?.reasonRequired).toBe(needsReason);
    }
  });
});

it("allows nothing outside of the table", () => {
  const known = new Set(ROWS.map(([from, to]) => `${from} ${to}`));
  const others = STATUSES.flatMap((from) => STATUSES.map((to) => [from, to] as const)).filter(
    ([from, to]) => !known.has(`${from} ${to}`),
  );

  expect(others).toContainEqual(["DISBURSING", "SUSPENDED"]);
  expect(others).toContainEqual(["CLOSED", "DRAFT"]);
  for (const [from, to] of others) {
    for (const actor of ACTORS) {
      expect(canTransition(from, to, actor), `${from} → ${to} by ${actor}`).toBe(false);
    }
  }
});

it("lists what an actor can do now", () => {
  const targets = (status: RoundStatus, actor: RoundActor) =>
    allowedTransitions(status, actor).map(({ to }) => to);

  expect(targets("FUNDRAISING", "SCHOOL_ADMIN")).toEqual(["DISBURSING", "SUSPENDED"]);
  expect(targets("SUSPENDED", "SCHOOL_ADMIN")).toEqual([]);
  expect(targets("CLOSED", "OPERATOR")).toEqual([]);
});

describe("resuming", () => {
  const suspended = { status: "SUSPENDED", statusBeforeSuspend: "READY" } as const;

  it("returns only to the status before, and only by the operator", () => {
    for (const to of STATUSES) {
      for (const actor of ACTORS) {
        expect(canResume(suspended, to, actor)).toBe(to === "READY" && actor === "OPERATOR");
      }
    }
  });

  it("is only for a suspended round", () => {
    expect(canResume({ ...suspended, status: "CANCELLED" }, "READY", "OPERATOR")).toBe(false);
  });
});

it("keeps only unapproved rounds private", () => {
  expect(STATUSES.filter((status) => !isPublicStatus(status))).toEqual(["DRAFT", "IN_REVIEW"]);
});
