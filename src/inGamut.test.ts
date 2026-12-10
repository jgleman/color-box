import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { inGamut } from "./inGamut.js";

describe("inGamut", () => {
  test("is true for a color inside the space", () => {
    expect(inGamut(new Color("#336699"), "srgb")).toBe(true);
  });

  test("is false for display-p3 red in srgb", () => {
    expect(inGamut(new Color("color(display-p3 1 0 0)"), "srgb")).toBe(false);
  });

  test("is always true for unbounded spaces", () => {
    const wild = new Color("oklch", [3, -2, 10]);
    expect(inGamut(wild, "oklch")).toBe(true);
    expect(inGamut(wild, "lab")).toBe(true);
  });

  test("checks hsl through srgb", () => {
    expect(inGamut(new Color("color(display-p3 1 0 0)"), "hsl")).toBe(false);
    expect(inGamut(new Color("hsl(210 50% 40%)"), "hsl")).toBe(true);
  });

  test("uses the default tolerance", () => {
    expect(inGamut(new Color("srgb", [1.000001, 0, 0]), "srgb")).toBe(true);
    expect(inGamut(new Color("srgb", [1.001, 0, 0]), "srgb")).toBe(false);
  });

  test("accepts an explicit epsilon", () => {
    const color = new Color("srgb", [1.001, 0, 0]);
    expect(inGamut(color, "srgb", 0)).toBe(false);
    expect(inGamut(color, "srgb", 0.01)).toBe(true);
  });

  test.each([-1, Number.NaN, Number.POSITIVE_INFINITY])(
    "throws RangeError for epsilon %s",
    (epsilon) => {
      expect(() => inGamut(new Color("#fff"), "srgb", epsilon)).toThrow(
        RangeError,
      );
    },
  );

  test("leaves the input unchanged", () => {
    const color = new Color("color(display-p3 1 0 none)");
    const coords = color.coords;
    inGamut(color, "srgb");
    expect(color.coords).toBe(coords);
    expect([...color.coords]).toEqual([1, 0, null]);
  });

  test("throws TypeError for an unknown space or a plain object", () => {
    expect(() => inGamut(new Color("#fff"), "nope" as "srgb")).toThrow(
      TypeError,
    );
    const record = { space: "srgb", coords: [1, 0, 0], alpha: 1 };
    expect(() => inGamut(record as unknown as Color, "srgb")).toThrow(
      TypeError,
    );
  });
});
