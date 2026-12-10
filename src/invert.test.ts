import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { equals } from "./equals.js";
import { hexString } from "./hexString.js";
import { invert } from "./invert.js";

describe("invert", () => {
  test.each([
    ["#ff0000", "#00ffff"],
    ["#40E0D0", "#bf1f2f"],
    ["#808080", "#7f7f7f"],
    ["#ffffff", "#000000"],
    ["#ff00ff", "#00ff00"],
  ])("invert of %s is %s", (input, expected) => {
    expect(hexString(invert(new Color(input)))).toBe(expected);
  });

  test("returns an srgb color", () => {
    expect(invert(new Color("oklch(0.5 0.1 120)")).space).toBe("srgb");
  });

  test("subtracts each srgb channel from 1", () => {
    const result = invert(new Color("srgb", [0.25, 0.5, 1]));
    expect(result.coords).toEqual([0.75, 0.5, 0]);
  });

  test("keeps alpha, including none", () => {
    expect(invert(new Color("srgb", [0, 0, 0], 0.3)).alpha).toBe(0.3);
    expect(invert(new Color("srgb", [0, 0, 0], null)).alpha).toBeNull();
  });

  test("reads a none channel as 0, so it inverts to 1", () => {
    const result = invert(new Color("srgb", [null, 0.25, 1]));
    expect(result.coords).toEqual([1, 0.75, 0]);
  });

  test("gamut-maps a wide-gamut color before inverting", () => {
    const result = invert(new Color("color(display-p3 0 1 0)"));
    for (const channel of result.coords) {
      expect(channel).toBeGreaterThanOrEqual(0);
      expect(channel).toBeLessThanOrEqual(1);
    }
  });

  test("inverting twice returns the color", () => {
    const color = new Color("#336699");
    expect(equals(invert(invert(color)), color, { epsilon: 1e-9 })).toBe(true);
  });

  test("rejects a non-Color", () => {
    expect(() => invert({} as unknown as Color)).toThrow(TypeError);
  });
});
