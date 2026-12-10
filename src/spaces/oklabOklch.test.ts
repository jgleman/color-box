import { describe, expect, test } from "vitest";
import { conversionFixtures } from "./__fixtures__/conversions.js";
import type { ChannelTuple, NumericTuple } from "./ColorSpace.js";
import { oklab } from "./oklab.js";
import { oklch } from "./oklch.js";

const ROUND_TRIP_TOLERANCE = 1e-12;
const FIXTURE_TOLERANCE = 1e-6;
const OKLCH_EPSILON = 0.000004;

function expectClose(
  actual: readonly (number | null)[],
  expected: ChannelTuple,
  tolerance: number,
): void {
  expect(actual).toHaveLength(3);
  expected.forEach((value, i) => {
    if (value === null) {
      expect(actual[i]).toBeNull();
      return;
    }
    expect(actual[i]).toBeTypeOf("number");
    expect(Math.abs((actual[i] as number) - value)).toBeLessThan(tolerance);
  });
}

describe("oklab", () => {
  test("declares graph position, channels and gamut kind", () => {
    expect(oklab.id).toBe("oklab");
    expect(oklab.base).toBe("xyz-d65");
    expect(oklab.channels).toEqual(["l", "a", "b"]);
    expect(oklab.gamut).toBe("unbounded");
    expect(oklab.ranges).toEqual([
      [0, 1],
      [-0.4, 0.4],
      [-0.4, 0.4],
    ]);
  });

  test.each(conversionFixtures)("matches fixture: $name", (fixture) => {
    const { expected } = fixture;
    expectClose(
      oklab.fromBase(expected["xyz-d65"] as NumericTuple),
      expected.oklab,
      FIXTURE_TOLERANCE,
    );
    expectClose(
      oklab.toBase(expected.oklab as NumericTuple),
      expected["xyz-d65"],
      FIXTURE_TOLERANCE,
    );
  });

  test("round-trips within 1e-12", () => {
    const samples: NumericTuple[] = [
      [0, 0, 0],
      [0.9505, 1, 1.089],
      [0.2, 0.5, 0.8],
      [-0.1, 0.3, 0.05],
      [1.2, 0.001, 0.9],
    ];
    for (const xyz of samples) {
      expectClose(
        oklab.toBase(oklab.fromBase(xyz) as NumericTuple),
        xyz,
        ROUND_TRIP_TOLERANCE,
      );
    }
  });

  test("white is L 1 with a, b near 0", () => {
    const [l, a, b] = oklab.fromBase([0.3127 / 0.329, 1, 0.3583 / 0.329]);
    expect(l).toBeCloseTo(1, 4);
    expect(Math.abs(a as number)).toBeLessThan(1e-4);
    expect(Math.abs(b as number)).toBeLessThan(1e-4);
  });

  test("does not mutate input and returns new arrays", () => {
    const input: NumericTuple = [0.2, 0.5, 0.8];
    const copy = [...input];
    expect(oklab.fromBase(input)).not.toBe(input);
    expect(oklab.toBase(input)).not.toBe(input);
    expect(input).toEqual(copy);
  });
});

describe("oklch", () => {
  test("declares graph position, channels and gamut kind", () => {
    expect(oklch.id).toBe("oklch");
    expect(oklch.base).toBe("oklab");
    expect(oklch.channels).toEqual(["l", "c", "h"]);
    expect(oklch.gamut).toBe("unbounded");
    expect(oklch.ranges).toEqual([
      [0, 1],
      [0, 0.4],
      [0, 360],
    ]);
  });

  test.each(conversionFixtures)("matches fixture: $name", (fixture) => {
    const { expected } = fixture;
    expectClose(
      oklch.fromBase(expected.oklab as NumericTuple),
      expected.oklch,
      FIXTURE_TOLERANCE,
    );
    // A powerless hue came with its chroma forced to 0, so the way back is
    // lossy by design (up to the epsilon); only check reversible fixtures.
    const [l, c, h] = expected.oklch;
    if (h === null) return;
    expectClose(
      oklch.toBase([l, c, h] as NumericTuple),
      expected.oklab,
      FIXTURE_TOLERANCE,
    );
  });

  test("gray gives hue null and C 0", () => {
    expect(oklch.fromBase([0.5, 0, 0])).toEqual([0.5, 0, null]);
    expect(oklch.fromBase([0.5, 2e-6, 2e-6])).toEqual([0.5, 0, null]);
  });

  test("C just above the epsilon keeps its hue and chroma", () => {
    const [l, c, h] = oklch.fromBase([0.5, 0.0000041, 0]);
    expect(l).toBe(0.5);
    expect(c).toBeCloseTo(0.0000041, 15);
    expect(h).toBe(0);
  });

  test("C exactly at the epsilon is powerless", () => {
    expect(oklch.fromBase([0.5, OKLCH_EPSILON, 0])).toEqual([0.5, 0, null]);
  });

  test("hue is normalised to [0, 360) and never NaN", () => {
    const quadrants: NumericTuple[] = [
      [0.5, 0.1, 0.1],
      [0.5, -0.1, 0.1],
      [0.5, -0.1, -0.1],
      [0.5, 0.1, -0.1],
      [0.5, 0, -0.1],
      [0.5, 0.1, -1e-12],
    ];
    for (const lab of quadrants) {
      const hue = oklch.fromBase(lab)[2];
      expect(hue).toBeTypeOf("number");
      expect(Number.isNaN(hue)).toBe(false);
      expect(hue as number).toBeGreaterThanOrEqual(0);
      expect(hue as number).toBeLessThan(360);
    }
    expect(oklch.fromBase([0.5, 0, 0.1])[2]).toBeCloseTo(90, 12);
    expect(oklch.fromBase([0.5, -0.1, 0])[2]).toBeCloseTo(180, 12);
    expect(oklch.fromBase([0.5, 0, -0.1])[2]).toBeCloseTo(270, 12);
  });

  test("negative C passes through toBase unclamped", () => {
    const [l, a, b] = oklch.toBase([0.6, -0.1, 30]);
    expect(l).toBe(0.6);
    expect(a).toBeCloseTo(-0.1 * Math.cos(Math.PI / 6), 14);
    expect(b).toBeCloseTo(-0.1 * Math.sin(Math.PI / 6), 14);
  });

  test("round-trips within 1e-12 when not powerless", () => {
    const samples: NumericTuple[] = [
      [0.5, 0.1, 200],
      [0.9, 0.3, 359.5],
      [0.1, 0.01, 0.5],
      [0.7, 0.0001, 45],
    ];
    for (const lch of samples) {
      expectClose(oklch.fromBase(oklch.toBase(lch)), lch, ROUND_TRIP_TOLERANCE);
    }
  });

  test("does not mutate input and returns new arrays", () => {
    const input: NumericTuple = [0.5, 0.1, 200];
    const copy = [...input];
    expect(oklch.fromBase(input)).not.toBe(input);
    expect(oklch.toBase(input)).not.toBe(input);
    expect(input).toEqual(copy);
  });
});
