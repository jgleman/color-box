import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { equals } from "./equals.js";
import { conversionFixtures } from "./spaces/__fixtures__/conversions.js";

const fixtureColors = conversionFixtures.map(
  (fixture) => new Color(fixture.space, fixture.coords),
);

describe("equals (exact)", () => {
  test("is true for the same space, coords and alpha", () => {
    expect(equals(new Color("#336699"), new Color("#336699"))).toBe(true);
  });

  test("is true for the same object", () => {
    const color = new Color("oklch(0.5 none 120 / none)");
    expect(equals(color, color)).toBe(true);
  });

  test("treats null as equal only to null", () => {
    const none = new Color("oklch", [0.5, 0.1, null]);
    const zero = new Color("oklch", [0.5, 0.1, 0]);
    expect(equals(none, zero)).toBe(false);
    expect(equals(zero, none)).toBe(false);
    expect(equals(none, new Color("oklch", [0.5, 0.1, null]))).toBe(true);
  });

  test("treats none alpha as different from 0 and 1", () => {
    const none = new Color("srgb", [1, 0, 0], null);
    expect(equals(none, new Color("srgb", [1, 0, 0], 0))).toBe(false);
    expect(equals(none, new Color("srgb", [1, 0, 0], 1))).toBe(false);
    expect(equals(none, new Color("srgb", [1, 0, 0], null))).toBe(true);
  });

  test("treats -0 and 0 as equal", () => {
    const negative = new Color("srgb", [-0, 0, 0]);
    expect(equals(negative, new Color("srgb", [0, -0, 0]))).toBe(true);
  });

  test("is false for different spaces even when the color is the same", () => {
    const red = new Color("#ff0000");
    expect(equals(red, new Color("color(srgb 1 0 0)"))).toBe(true);
    expect(equals(red, new Color("srgb-linear", [1, 0, 0]))).toBe(false);
    expect(equals(red, new Color("hsl(0 100% 50%)"))).toBe(false);
  });

  test("is false for different coords or alpha", () => {
    const base = new Color("srgb", [0.1, 0.2, 0.3], 0.5);
    expect(equals(base, new Color("srgb", [0.1, 0.2, 0.30001], 0.5))).toBe(
      false,
    );
    expect(equals(base, new Color("srgb", [0.1, 0.2, 0.3], 0.6))).toBe(false);
  });

  test("is symmetric over all fixture pairs", () => {
    for (const a of fixtureColors) {
      for (const b of fixtureColors) {
        expect(equals(a, b)).toBe(equals(b, a));
      }
    }
  });
});

describe("equals (epsilon)", () => {
  test("is true across spaces for the same color", () => {
    const hex = new Color("#336699");
    const hsl = new Color("hsl(210 50% 40%)");
    expect(equals(hex, hsl)).toBe(false);
    expect(equals(hex, hsl, { epsilon: 1e-6 })).toBe(true);
  });

  test("is true when every channel is within epsilon", () => {
    const a = new Color("oklab", [0.5, 0.1, 0.1]);
    const b = new Color("oklab", [0.505, 0.1, 0.095]);
    expect(equals(a, b, { epsilon: 0.01 })).toBe(true);
    expect(equals(a, b, { epsilon: 0.001 })).toBe(false);
  });

  test("compares alpha within epsilon", () => {
    const a = new Color("srgb", [1, 0, 0], 0.5);
    const b = new Color("srgb", [1, 0, 0], 0.52);
    expect(equals(a, b, { epsilon: 0.05 })).toBe(true);
    expect(equals(a, b, { epsilon: 0.01 })).toBe(false);
  });

  test("reads none channels as 0 and none alpha as 1", () => {
    const none = new Color("oklab", [0.5, null, 0.1], null);
    const filled = new Color("oklab", [0.5, 0, 0.1], 1);
    const transparent = new Color("oklab", [0.5, 0, 0.1], 0);
    expect(equals(none, filled, { epsilon: 0 })).toBe(true);
    expect(equals(none, transparent, { epsilon: 0 })).toBe(false);
  });

  test("an omitted epsilon means the exact form", () => {
    const a = new Color("#336699");
    const b = new Color("hsl(210 50% 40%)");
    expect(equals(a, b, {})).toBe(false);
    expect(equals(a, b, { epsilon: undefined })).toBe(false);
  });

  test("is symmetric over all fixture pairs", () => {
    for (const epsilon of [0, 1e-6, 0.01, 0.2]) {
      for (const a of fixtureColors) {
        for (const b of fixtureColors) {
          expect(equals(a, b, { epsilon })).toBe(equals(b, a, { epsilon }));
        }
      }
    }
  });

  test.each([-1, Number.NaN, Number.POSITIVE_INFINITY])(
    "throws RangeError for epsilon %s",
    (epsilon) => {
      const color = new Color("#fff");
      expect(() => equals(color, color, { epsilon })).toThrow(RangeError);
    },
  );

  test("throws TypeError for a non-number epsilon", () => {
    const color = new Color("#fff");
    expect(() =>
      equals(color, color, { epsilon: "1" as unknown as number }),
    ).toThrow(TypeError);
  });
});

describe("equals (all forms)", () => {
  test("leaves the inputs unchanged", () => {
    const a = new Color("color(display-p3 1 0 none / 0.5)");
    const b = new Color("lch(50 20 none)");
    const coordsA = a.coords;
    const coordsB = b.coords;
    equals(a, b);
    equals(a, b, { epsilon: 0.1 });
    expect(a.coords).toBe(coordsA);
    expect(b.coords).toBe(coordsB);
    expect([...a.coords]).toEqual([1, 0, null]);
    expect([...b.coords]).toEqual([50, 20, null]);
  });

  test("throws TypeError for a plain object", () => {
    const record = { space: "srgb", coords: [1, 0, 0], alpha: 1 };
    const color = new Color("#fff");
    expect(() => equals(record as unknown as Color, color)).toThrow(TypeError);
    expect(() => equals(color, record as unknown as Color)).toThrow(TypeError);
  });
});
