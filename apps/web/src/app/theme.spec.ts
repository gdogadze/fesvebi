import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(path.join(import.meta.dirname, file), "utf8");

const variables = new Map(
  [...read("globals.css").matchAll(/^ {2}--([\w-]+): ([^;]+);/gm)].map(([, name, value]) => [
    name,
    value,
  ]),
);

function colour(name: string): string {
  const value = variables.get(name);
  if (!value) throw new Error(`--${name} is not in globals.css`);
  const reference = /^var\(--([\w-]+)\)$/.exec(value)?.[1];
  return reference ? colour(reference) : value;
}

/** Relative luminance as defined by WCAG 2. */
function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [dark = 0, light = 0] = [luminance(colour(a)), luminance(colour(b))].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

describe("theme", () => {
  it.each([
    ["foreground", "background"],
    ["muted-foreground", "background"],
    ["muted-foreground", "muted"],
    ["primary", "background"],
    ["primary-foreground", "primary"],
    ["primary-foreground", "primary-hover"],
    ["accent-foreground", "accent"],
    ["destructive", "background"],
    ["destructive", "warning-muted"],
    ["foreground", "warning-muted"],
    ["confirmed", "background"],
    ["confirmed", "confirmed-muted"],
    ["background", "foreground"],
  ])("%s is readable on %s (WCAG AA)", (text, surface) => {
    expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps input borders visible on the page", () => {
    expect(contrast("input", "background")).toBeGreaterThanOrEqual(3);
  });

  it("matches the browser icon, which cannot read CSS variables", () => {
    const used = new Set(read("icon.svg").match(/#[\da-f]{6}/gi));
    expect(used).toEqual(new Set([colour("primary"), colour("primary-foreground")]));
  });
});
