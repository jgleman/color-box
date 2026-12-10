import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { getAlpha } from "./getAlpha.js";

describe("getAlpha", () => {
  test("returns the alpha", () => {
    expect(getAlpha(new Color("srgb", [0, 0, 0], 0.25))).toBe(0.25);
    expect(getAlpha(new Color("#336699"))).toBe(1);
  });

  test("returns null for none", () => {
    expect(getAlpha(new Color("srgb", [0, 0, 0], null))).toBeNull();
  });

  test("throws TypeError for a non-Color", () => {
    expect(() => getAlpha("#fff" as unknown as Color)).toThrow(TypeError);
  });
});
