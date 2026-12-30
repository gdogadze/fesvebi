/** A `ref` for an element that takes the place of the one that had the focus. */
export function focusOnMount(element: HTMLElement | null) {
  element?.focus();
}

/** The same, for an element that can also appear while the user is somewhere else. */
export function focusOnMountIfLost(element: HTMLElement | null) {
  if (document.activeElement === document.body) element?.focus({ preventScroll: true });
}
