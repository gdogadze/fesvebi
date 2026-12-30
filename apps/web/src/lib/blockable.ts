import type { MouseEvent, MouseEventHandler } from "react";

/**
 * Props that make a button do nothing while it is blocked, for example until an answer arrives.
 * `disabled` would do that too, but it drops the keyboard focus to the start of the page.
 */
export function blockable(isBlocked: boolean, onClick?: MouseEventHandler<HTMLButtonElement>) {
  return {
    "aria-disabled": isBlocked || undefined,
    onClick(event: MouseEvent<HTMLButtonElement>) {
      // Also keeps a submit button from sending its form, by a click or by Enter in a field.
      if (isBlocked) event.preventDefault();
      else onClick?.(event);
    },
  };
}
