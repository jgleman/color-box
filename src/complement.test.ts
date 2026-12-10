import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { complement } from "./complement.js";
import { getChannel } from "./getChannel.js";

const hue = (color: Color) => getChannel(color, "oklch", "h") as number;

describe("complement", () => {
  test("rotates the oklch hue by 180 degrees", () => {
    const color = new Color("oklch", [0.5, 0.1, 30]);
    expect(complement(color).coords).toEqual([0.5, 0.1, 210]);
  });

  test("wraps past 360", () => {
    const color = new Color("oklch", [0.5, 0.1, 270]);
    expect(complement(color).coords[2]).toBeCloseTo(90, 9);
  });

  test("returns the input's space", () => {
    const color = new Color("#336699");
    const result = complement(color);
    expect(result.space).toBe("srgb");
    expect(hue(result)).toBeCloseTo((hue(color) + 180) % 360, 6);
  });

  test("returns the input for a gray", () => {
    const gray = new Color("#808080");
    expect(complement(gray)).toBe(gray);
  });

  test("rotates an explicit hue on a zero chroma color", () => {
    const color = new Color("oklch", [0.5, 0, 10]);
    expect(complement(color).coords).toEqual([0.5, 0, 190]);
  });

  test("rejects a non-Color", () => {
    expect(() => complement({} as unknown as Color)).toThrow(TypeError);
  });
});
