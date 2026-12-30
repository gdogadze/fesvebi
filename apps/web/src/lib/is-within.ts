/** Whether the open page is the one at `href` or below it. */
export const isWithin = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);
