// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { FieldLabel } from "./field";

afterEach(cleanup);

// In a flex container each part of the text would be a column, and a long word could not wrap.
it("keeps the parts of a label in one line of text", () => {
  render(
    <FieldLabel htmlFor="test">
      {"Label "}
      <span>{"(optional)"}</span>
    </FieldLabel>,
  );

  const classes = screen.getByText("Label").className.split(" ");

  expect(classes).toContain("block");
  expect(classes).not.toContain("flex");
});
