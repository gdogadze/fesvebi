// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { type SubmitEvent, useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { ActionButton } from "./action-button";

afterEach(cleanup);

it("keeps the focus while it is blocked, and sends the form only once", () => {
  const onSubmit = vi.fn();
  function Form() {
    const [isPending, setIsPending] = useState(false);
    function submit(event: SubmitEvent) {
      event.preventDefault();
      onSubmit();
      setIsPending(true);
    }
    return (
      <form onSubmit={submit}>
        <ActionButton type="submit" isBlocked={isPending}>
          {"Send"}
        </ActionButton>
      </form>
    );
  }
  render(<Form />);
  const button = screen.getByRole("button");
  button.focus();

  fireEvent.click(button);
  fireEvent.click(button);

  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(button.getAttribute("aria-disabled")).toBe("true");
  expect(document.activeElement).toBe(button);
});
