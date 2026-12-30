import { useCallback, useRef } from "react";

/**
 * A `ref` for two elements of which only one shows at a time. When they change places, the new one
 * gets the focus if the old one had it.
 */
export function useSwappedFocus() {
  const hadFocusRef = useRef(false);
  return useCallback((element: HTMLElement | null) => {
    if (hadFocusRef.current) element?.focus({ preventScroll: true });
    // React calls this while the element is still on the page.
    return () => {
      hadFocusRef.current = document.activeElement === element;
    };
  }, []);
}
