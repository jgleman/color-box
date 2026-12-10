import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { deltaEOK } from "./deltaEOK.js";

describe("deltaEOK", () => {
  test("is 0 for the same color", () => {
    const color = new Color("#336699");
    expect(deltaEOK(color, color)).toBe(0);
  });

  test("is the Euclidean distance in oklab", () => {
    const a = new Color("oklab", [0.5, 0.1, 0.1]);
    const b = new Color("oklab", [0.8, 0.5, 0.1]);
    expect(deltaEOK(a, b)).toBeCloseTo(0.5, 12);
  });

  test("compares across spaces", () => {
    const hex = new Color("#ff0000");
    const p3 = new Color("color(display-p3 1 0 0)");
    expect(deltaEOK(hex, p3)).toBeGreaterThan(0.02);
    expect(deltaEOK(hex, new Color("rgb(255 0 0)"))).toBe(0);
  });

  test("is symmetric", () => {
    const a = new Color("#336699");
    const b = new Color("lch(60 40 30)");
    expect(deltaEOK(a, b)).toBe(deltaEOK(b, a));
  });

  test("treats none as 0 and ignores alpha", () => {
    const a = new Color("oklab", [0.5, null, 0.1], 0.2);
    const b = new Color("oklab", [0.5, 0, 0.1], 1);
    expect(deltaEOK(a, b)).toBe(0);
  });

  test("leaves the inputs unchanged", () => {
    const a = new Color("oklch(0.5 none 120)");
    const b = new Color("#abc");
    const coordsA = a.coords;
    const coordsB = b.coords;
    deltaEOK(a, b);
    expect(a.coords).toBe(coordsA);
    expect(b.coords).toBe(coordsB);
    expect([...a.coords]).toEqual([0.5, null, 120]);
  });

  test("throws TypeError for a plain object", () => {
    const record = { space: "srgb", coords: [1, 0, 0], alpha: 1 };
    const color = new Color("#fff");
    expect(() => deltaEOK(record as unknown as Color, color)).toThrow(
      TypeError,
    );
    expect(() => deltaEOK(color, record as unknown as Color)).toThrow(
      TypeError,
    );
  });
});
