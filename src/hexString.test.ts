import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { hexString } from "./hexString.js";

describe("hexString", () => {
  test("gamut-maps a wide-gamut color to sRGB hex", () => {
    expect(hexString(new Color("color(display-p3 1 0 0)"))).toBe("#ff0b0c");
  });

  test("adds an alpha byte when alpha is below 1", () => {
    expect(hexString(new Color("srgb", [1, 0, 0], 0.5))).toBe("#ff000080");
  });

  test("omits the alpha byte when alpha is none", () => {
    expect(hexString(new Color("srgb", [1, 0, 0], null))).toBe("#ff0000");
  });

  test("round-trips a hex color", () => {
    expect(hexString(new Color("#336699"))).toBe("#336699");
  });

  test.each([
    ["undefined", undefined],
    ["a string", "#336699"],
    ["an object", {}],
  ])("throws TypeError for %s", (_, input) => {
    expect(() => hexString(input as unknown as Color)).toThrow(TypeError);
  });
});
