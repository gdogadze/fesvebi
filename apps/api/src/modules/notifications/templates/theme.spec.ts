import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { palette } from "./palette";

const WEB_APP = path.join(__dirname, "../../../../../web/src/app");

describe("email theme", () => {
  const css = readFileSync(path.join(WEB_APP, "globals.css"), "utf8");

  it.each(Object.entries(palette))("%s matches the palette of the web app", (name, value) => {
    expect(css).toContain(`  --${name}: ${value};`);
  });

  it("keeps colour values out of the templates", () => {
    const templates = readdirSync(__dirname).filter((file) => file.endsWith(".tsx"));
    expect(templates).not.toHaveLength(0);
    for (const file of templates) {
      const source = readFileSync(path.join(__dirname, file), "utf8");
      expect(source, file).not.toMatch(/#[\da-f]{3,8}\b|\b(rgb|hsl|oklch)a?\(/i);
    }
  });

  it("uses the same logo as the web app", () => {
    const logo = readFileSync(path.join(__dirname, "logo.png"));
    expect(logo.equals(readFileSync(path.join(WEB_APP, "apple-icon.png")))).toBe(true);
  });
});
