import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { contrast } from "./contrast.js";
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

  test("near the tie point, picks white when white has more contrast", () => {
    // Luminance 0.17911, just below the exact tie (0.1791288): white 4.58294,
    // black 4.58221.
    expect(hexString(readableColor(new Color("#008909")))).toBe("#ffffff");
  });

  test("always picks the color with the higher contrast", () => {
    const white = new Color("#ffffff");
    const black = new Color("#000000");
    for (let green = 0x80; green <= 0x90; green++) {
      for (let blue = 0; blue <= 0x20; blue++) {
        const background = new Color("srgb", [0, green / 255, blue / 255]);
        const onWhite = contrast(background, white);
        const onBlack = contrast(background, black);
        const expected = onBlack >= onWhite ? "#000000" : "#ffffff";
        expect(hexString(readableColor(background))).toBe(expected);
      }
    }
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
