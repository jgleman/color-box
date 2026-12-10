import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { hexString } from "./hexString.js";
import { readableColor } from "./readableColor.js";
import { toGamut } from "./toGamut.js";

describe("readableColor", () => {
  test.each([
    ["#ffffff", "#000000"],
    ["#000000", "#ffffff"],
    ["#336699", "#ffffff"],
    ["#ffff00", "#000000"],
    ["#757575", "#ffffff"],
    ["#767676", "#000000"],
    ["#0070ff", "#000000"],
  ])("on %s returns %s", (background, expected) => {
    expect(hexString(readableColor(new Color(background)))).toBe(expected);
  });

  test("returns a Color", () => {
    expect(readableColor(new Color("#ffffff"))).toBeInstanceOf(Color);
  });

  test("a p3 color gives the answer of its gamut-mapped sRGB equivalent", () => {
    const p3 = new Color("color(display-p3 1 1 0)");
    expect(hexString(readableColor(p3))).toBe(
      hexString(readableColor(toGamut(p3, "srgb"))),
    );
  });

  test("ignores alpha", () => {
    const expected = hexString(readableColor(new Color("#ffffff")));
    const half = new Color("srgb", [1, 1, 1], 0.5);
    const none = new Color("srgb", [1, 1, 1], null);
    expect(hexString(readableColor(half))).toBe(expected);
    expect(hexString(readableColor(none))).toBe(expected);
  });

  test.each([
    ["undefined", undefined],
    ["a string", "#336699"],
    ["an object", {}],
  ])("throws TypeError for %s", (_, input) => {
    expect(() => readableColor(input as unknown as Color)).toThrow(TypeError);
  });
});
