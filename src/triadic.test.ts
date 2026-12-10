import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { equals } from "./equals.js";
import { triadic } from "./triadic.js";

describe("triadic", () => {
  test("returns [color, +120, +240] in that order", () => {
    const color = new Color("oklch", [0.5, 0.1, 100]);
    const result = triadic(color);
    expect(result[0]).toBe(color);
    expect(result.map((c) => c.coords[2])).toEqual([100, 220, 340]);
  });

  test("wraps into [0, 360)", () => {
    const color = new Color("oklch", [0.5, 0.1, 300]);
    expect(triadic(color)[1].coords[2]).toBeCloseTo(60, 9);
    expect(triadic(color)[2].coords[2]).toBeCloseTo(180, 9);
  });

  test("returns colors in the input's space", () => {
    for (const color of triadic(new Color("#336699"))) {
      expect(color.space).toBe("srgb");
    }
  });

  test("returns the input for every element on a gray", () => {
    const gray = new Color("#808080");
    const result = triadic(gray);
    expect(result).toHaveLength(3);
    for (const color of result) {
      expect(equals(color, gray)).toBe(true);
    }
  });

  test("rotates an explicit hue on a zero chroma color", () => {
    const color = new Color("oklch", [0.5, 0, 10]);
    expect(triadic(color)[1].coords[2]).toBe(130);
  });

  test("rejects a non-Color", () => {
    expect(() => triadic({} as unknown as Color)).toThrow(TypeError);
  });
});
