import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { equals } from "./equals.js";
import { splitComplement } from "./splitComplement.js";

describe("splitComplement", () => {
  test("returns [color, +150, +210] in that order", () => {
    const color = new Color("oklch", [0.5, 0.1, 100]);
    const result = splitComplement(color);
    expect(result[0]).toBe(color);
    expect(result.map((c) => c.coords[2])).toEqual([100, 250, 310]);
  });

  test("wraps into [0, 360)", () => {
    const color = new Color("oklch", [0.5, 0.1, 300]);
    expect(splitComplement(color)[1].coords[2]).toBeCloseTo(90, 9);
    expect(splitComplement(color)[2].coords[2]).toBeCloseTo(150, 9);
  });

  test("returns colors in the input's space", () => {
    for (const color of splitComplement(new Color("#336699"))) {
      expect(color.space).toBe("srgb");
    }
  });

  test("returns the input for every element on a gray", () => {
    const gray = new Color("#808080");
    const result = splitComplement(gray);
    expect(result).toHaveLength(3);
    for (const color of result) {
      expect(equals(color, gray)).toBe(true);
    }
  });

  test("rotates an explicit hue on a zero chroma color", () => {
    const color = new Color("oklch", [0.5, 0, 10]);
    expect(splitComplement(color)[1].coords[2]).toBe(160);
  });

  test("rejects a non-Color", () => {
    expect(() => splitComplement({} as unknown as Color)).toThrow(TypeError);
  });
});
