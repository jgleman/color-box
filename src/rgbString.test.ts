import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { rgbString } from "./rgbString.js";

describe("rgbString", () => {
  test("writes an srgb color as rgb() on 0-255", () => {
    expect(rgbString(new Color("#336699"))).toBe("rgb(51 102 153)");
  });

  test("gamut-maps a wide-gamut color into 0-255 channels", () => {
    const text = rgbString(new Color("color(display-p3 1 0 0)"));
    expect(text).toMatch(/^rgb\(/);
    const channels = text.slice(4, -1).split(" ").map(Number);
    for (const channel of channels) {
      expect(channel).toBeGreaterThanOrEqual(0);
      expect(channel).toBeLessThanOrEqual(255);
    }
  });

  test.each([
    ["undefined", undefined],
    ["a string", "#336699"],
    ["an object", {}],
  ])("throws TypeError for %s", (_, input) => {
    expect(() => rgbString(input as unknown as Color)).toThrow(TypeError);
  });
});
