import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { relativeLuminance } from "./relativeLuminance.js";
import { toGamut } from "./toGamut.js";

describe("relativeLuminance", () => {
  test.each([
    ["#DDA0DD", 0.45734221587969115],
    ["#000000", 0],
    ["#ffffff", 1],
    ["#00ff00", 0.7152],
    ["#0000ff", 0.0722],
  ])("matches the 2.x value for %s", (hex, expected) => {
    expect(relativeLuminance(new Color(hex))).toBeCloseTo(expected, 12);
  });

  test("a p3 color equals its gamut-mapped sRGB equivalent", () => {
    const p3 = new Color("color(display-p3 1 0 0)");
    const mapped = toGamut(p3, "srgb");
    expect(relativeLuminance(p3)).toBe(relativeLuminance(mapped));
  });

  test("ignores alpha", () => {
    const expected = relativeLuminance(new Color("srgb", [0.2, 0.4, 0.6]));
    const half = new Color("srgb", [0.2, 0.4, 0.6], 0.5);
    const none = new Color("srgb", [0.2, 0.4, 0.6], null);
    expect(relativeLuminance(half)).toBe(expected);
    expect(relativeLuminance(none)).toBe(expected);
  });

  test("treats a none channel as 0", () => {
    expect(relativeLuminance(new Color("srgb", [null, 1, 0]))).toBe(
      relativeLuminance(new Color("srgb", [0, 1, 0])),
    );
  });

  test.each([
    ["undefined", undefined],
    ["a string", "#336699"],
    ["an object", {}],
  ])("throws TypeError for %s", (_, input) => {
    expect(() => relativeLuminance(input as unknown as Color)).toThrow(
      TypeError,
    );
  });
});
