export const LOGIN_PATH = "/login";
export const REGISTER_PATH = "/register";
export const FORGOT_PASSWORD_PATH = "/forgot-password";
export const TWO_FACTOR_PATH = "/operator/two-factor";
/** The first page of the operator panel. */
export const OPERATOR_PATH = "/operator/applications";

const SITE = "https://site.invalid";

/**
 * Where to go after signing in. The value comes from the address bar, so anything but a path on
 * this site is replaced. The login page itself is the default: it shows who is signed in.
 */
export function toCallbackPath(
  value: string | string[] | undefined,
  fallback: string = LOGIN_PATH,
): string {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  // Browsers read `//host` and `/\host` as another site.
  return URL.parse(value, SITE)?.origin === SITE ? value : fallback;
}

/** The address of a sign-in step that goes on to `callbackPath`, which `toCallbackPath` reads. */
export function withCallback(path: string, callbackPath: string): string {
  return `${path}?${new URLSearchParams({ callbackURL: callbackPath }).toString()}`;
}

/**
 * Separates the error that Better Auth adds to the callback of an unusable confirmation link. When
 * that page needs a session, the visitor lands on the login page with the error inside the callback.
 */
export function splitCallbackError(callbackPath: string): { path: string; error?: string } {
  const { pathname, searchParams, hash } = new URL(callbackPath, SITE);
  const error = searchParams.get("error");
  if (!error) return { path: callbackPath };
  searchParams.delete("error");
  const search = searchParams.toString();
  return { path: pathname + (search && `?${search}`) + hash, error };
}
