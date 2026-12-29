export const LOGIN_PATH = "/login";

const SITE = "https://site.invalid";

/**
 * Where to go after signing in. The value comes from the address bar, so anything but a path on
 * this site is dropped. The login page itself is the default: it shows who is signed in.
 */
export function toCallbackPath(value: string | string[] | undefined): string {
  if (typeof value !== "string" || !value.startsWith("/")) return LOGIN_PATH;
  // Browsers read `//host` and `/\host` as another site.
  return URL.parse(value, SITE)?.origin === SITE ? value : LOGIN_PATH;
}
