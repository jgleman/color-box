import { describe, expect, test } from "vitest";
import { analogous } from "./analogous.js";
import { Color } from "./Color.js";
import { equals } from "./equals.js";

describe("analogous", () => {
  test("returns [color, +30, -30] in that order", () => {
    const color = new Color("oklch", [0.5, 0.1, 100]);
    const result = analogous(color);
    expect(result[0]).toBe(color);
    expect(result.map((c) => c.coords[2])).toEqual([100, 130, 70]);
  });

  test("wraps into [0, 360)", () => {
    const color = new Color("oklch", [0.5, 0.1, 10]);
    expect(analogous(color)[2].coords[2]).toBeCloseTo(340, 9);
    const high = new Color("oklch", [0.5, 0.1, 350]);
    expect(analogous(high)[1].coords[2]).toBeCloseTo(20, 9);
  });

  test("returns colors in the input's space", () => {
    for (const color of analogous(new Color("#336699"))) {
      expect(color.space).toBe("srgb");
    }
  });

  test("returns the input for every element on a gray", () => {
    const gray = new Color("#808080");
    const result = analogous(gray);
    expect(result).toHaveLength(3);
    for (const color of result) {
      expect(equals(color, gray)).toBe(true);
    }
  });

  test("rotates an explicit hue on a zero chroma color", () => {
    const color = new Color("oklch", [0.5, 0, 10]);
    expect(analogous(color)[1].coords[2]).toBe(40);
  });

  test("rejects a non-Color", () => {
    expect(() => analogous({} as unknown as Color)).toThrow(TypeError);
  });
});
