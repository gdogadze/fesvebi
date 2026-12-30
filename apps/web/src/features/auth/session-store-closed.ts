/** nanostores keeps an unused store for a second, and only then removes its listeners. */
const STORE_UNMOUNT_DELAY = 1_000;

/**
 * For `afterAll` of a test that renders `useSession`. The store removes its listeners from
 * `window`, which is gone when the file ends earlier, and that error fails the whole run.
 */
export function sessionStoreClosed(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, STORE_UNMOUNT_DELAY + 100));
}
