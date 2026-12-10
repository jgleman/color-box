import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { inGamut } from "./inGamut.js";
import { gamutFixtures } from "./internal/__fixtures__/gamut.js";
import { toGamut } from "./toGamut.js";

describe("toGamut", () => {
  test("returns a Color in the target space, strictly in bounds", () => {
    const result = toGamut(new Color("color(display-p3 0 1 0)"), "srgb");
    expect(result).toBeInstanceOf(Color);
    expect(result.space).toBe("srgb");
    for (const channel of result.coords) {
      expect(channel).toBeGreaterThanOrEqual(0);
      expect(channel).toBeLessThanOrEqual(1);
    }
  });

  test("matches the gamut fixtures", () => {
    for (const fixture of gamutFixtures) {
      const color = new Color(fixture.space, fixture.coords);
      for (const space of ["srgb", "display-p3"] as const) {
        const result = toGamut(color, space);
        result.coords.forEach((channel, i) => {
          expect(channel).toBeCloseTo(fixture.toGamut[space][i] as number, 4);
        });
      }
    }
  });

  test("is idempotent and lands in gamut for every fixture", () => {
    for (const fixture of gamutFixtures) {
      const once = toGamut(new Color(fixture.space, fixture.coords), "srgb");
      expect(inGamut(once, "srgb", 0)).toBe(true);
      expect(toGamut(once, "srgb").coords).toEqual(once.coords);
    }
  });

  test("may return the input for an unbounded space", () => {
    const color = new Color("oklch(0.5 0.1 20)");
    expect(toGamut(color, "oklch")).toBe(color);
  });

  test("keeps the alpha, including none", () => {
    const color = new Color("color(display-p3 1 0 0 / none)");
    expect(toGamut(color, "srgb").alpha).toBeNull();
  });

  test("leaves the input unchanged", () => {
    const color = new Color("color(display-p3 1.2 -0.1 0.3 / 0.4)");
    const coords = color.coords;
    toGamut(color, "srgb");
    expect(color.coords).toBe(coords);
    expect([...color.coords]).toEqual([1.2, -0.1, 0.3]);
    expect(color.alpha).toBe(0.4);
  });

  test("throws TypeError for an unknown space or a plain object", () => {
    expect(() => toGamut(new Color("#fff"), "nope" as "srgb")).toThrow(
      TypeError,
    );
    const record = { space: "srgb", coords: [1, 0, 0], alpha: 1 };
    expect(() => toGamut(record as unknown as Color, "srgb")).toThrow(
      TypeError,
    );
  });
});
