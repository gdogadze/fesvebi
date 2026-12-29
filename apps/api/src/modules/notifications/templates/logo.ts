import { readFileSync } from "node:fs";
import path from "node:path";
import type { InlineImage } from "../mail-transport";

/** Attached to every message, because some email clients show neither SVG nor data URLs. */
export const logo: InlineImage = {
  cid: "logo",
  filename: "logo.png",
  content: readFileSync(path.join(__dirname, "logo.png")),
};
