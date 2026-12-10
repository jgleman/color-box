import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { contrast } from "./contrast.js";
import { toGamut } from "./toGamut.js";

describe("contrast", () => {
  test.each([
    ["#ff0000", "#ff0000", "1.0"],
    ["#000000", "#ffffff", "21.0"],
    ["#336699", "#ADADAD", "2.7"],
    ["#0000ff", "#ffffff", "8.6"],
    ["#0658fa", "#ffffff", "5.5"],
  ])("%s to %s rounds to the 2.x value %s", (hex1, hex2, expected) => {
    const ratio = contrast(new Color(hex1), new Color(hex2));
    expect(ratio.toFixed(1)).toBe(expected);
  });

  test("white on black is exactly 21", () => {
    expect(contrast(new Color("#ffffff"), new Color("#000000"))).toBe(21);
  });

  test("identical colors give exactly 1", () => {
    expect(contrast(new Color("#336699"), new Color("#336699"))).toBe(1);
  });

  test("is symmetric", () => {
    const a = new Color("#336699");
    const b = new Color("#ADADAD");
    expect(contrast(a, b)).toBe(contrast(b, a));
  });

  test("a p3 color equals its gamut-mapped sRGB equivalent", () => {
    const p3 = new Color("color(display-p3 1 0 0)");
    const white = new Color("#ffffff");
    expect(contrast(p3, white)).toBe(contrast(toGamut(p3, "srgb"), white));
  });

  test("ignores alpha", () => {
    const white = new Color("#ffffff");
    const expected = contrast(new Color("srgb", [0.2, 0.4, 0.6]), white);
    const half = new Color("srgb", [0.2, 0.4, 0.6], 0.5);
    const none = new Color("srgb", [0.2, 0.4, 0.6], null);
    expect(contrast(half, white)).toBe(expected);
    expect(contrast(none, white)).toBe(expected);
  });

  test.each([
    ["first", undefined, new Color("#ffffff")],
    ["second", new Color("#ffffff"), "#000000"],
  ])("throws TypeError for a bad %s color", (_, a, b) => {
    expect(() => contrast(a as Color, b as Color)).toThrow(TypeError);
  });
});
