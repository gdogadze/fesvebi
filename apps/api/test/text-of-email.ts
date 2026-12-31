/** What the recipient reads. */
export const textOfEmail = (html: string): string =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, "")
    .replace(/<!--.*?-->|<[^>]+>/g, "")
    .replaceAll("&nbsp;", "\u00a0");
