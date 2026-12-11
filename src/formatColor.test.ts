import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { formatColor } from "./formatColor.js";

describe("formatColor", () => {
  test("writes the color in its own space by default", () => {
    expect(formatColor(new Color("oklch(70% 0.1 200)"))).toBe(
      "oklch(0.7 0.1 200)",
    );
  });

  test("converts to the requested space", () => {
    expect(formatColor(new Color("#336699"), { space: "srgb" })).toBe(
      "rgb(51 102 153)",
    );
  });

  test("rounds to the requested precision", () => {
    expect(
      formatColor(new Color("oklch(70.456% 0.1234 200.6)"), {
        precision: 2,
      }),
    ).toBe("oklch(0.7 0.12 200.6)");
  });

  test("writes hsl and hwb outside srgb as color(srgb …)", () => {
    const red = new Color("color(display-p3 1 0 0)");
    expect(formatColor(red, { space: "hsl" })).toMatch(/^color\(srgb /);
    expect(formatColor(red, { space: "hwb" })).toMatch(/^color\(srgb /);
    expect(formatColor(new Color("hsl", [0, 150, 50]))).toMatch(
      /^color\(srgb /,
    );
  });

  test("throws RangeError for a bad precision", () => {
    expect(() => formatColor(new Color("#336699"), { precision: -1 })).toThrow(
      RangeError,
    );
  });

  test.each([
    ["undefined", undefined],
    ["a string", "#336699"],
    ["an object", {}],
  ])("throws TypeError for %s", (_, input) => {
    expect(() => formatColor(input as unknown as Color)).toThrow(TypeError);
  });
});
