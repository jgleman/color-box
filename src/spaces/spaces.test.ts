import { describe, expect, test } from "vitest";
import { conversionFixtures } from "./__fixtures__/conversions.js";
import type { ChannelTuple, ColorSpace, NumericTuple } from "./ColorSpace.js";
import { linearToSrgb, srgb, srgbToLinear } from "./srgb.js";
import { srgbLinear } from "./srgbLinear.js";
import { xyzD65 } from "./xyzD65.js";

const ROUND_TRIP_TOLERANCE = 1e-12;
const FIXTURE_TOLERANCE = 1e-6;

const samples: NumericTuple[] = [
  [0, 0, 0],
  [1, 1, 1],
  [1, 0, 0],
  [0.2, 0.5, 0.8],
  [0.04, 0.0031308, 0.5],
  [0.05, 0.0031309, 0.5],
  [-0.3, 0.001, 1.7],
  [0.0001, 0.9999, 0.123456789],
];

function expectClose(
  actual: readonly (number | null)[],
  expected: ChannelTuple,
  tolerance: number,
): void {
  expect(actual).toHaveLength(3);
  expected.forEach((value, i) => {
    expect(actual[i]).toBeTypeOf("number");
    expect(Math.abs((actual[i] as number) - (value as number))).toBeLessThan(
      tolerance,
    );
  });
}

const spaces: ColorSpace[] = [srgb, srgbLinear, xyzD65];

describe.each(spaces)("$id", (space) => {
  test("toBase and fromBase round-trip within 1e-12", () => {
    for (const coords of samples) {
      const back = space.fromBase(space.toBase(coords));
      expectClose(back, coords, ROUND_TRIP_TOLERANCE);
      const forth = space.toBase(space.fromBase(coords) as NumericTuple);
      expectClose(forth, coords, ROUND_TRIP_TOLERANCE);
    }
  });

  test("does not mutate its input and returns a new array", () => {
    const input: NumericTuple = [0.2, 0.5, 0.8];
    const copy = [...input];
    const out = space.toBase(input);
    expect(input).toEqual(copy);
    expect(out).not.toBe(input);
    expect(space.fromBase(input)).not.toBe(input);
  });

  test("declares three channel names and ranges", () => {
    expect(space.channels).toHaveLength(3);
    expect(space.ranges).toHaveLength(3);
  });
});

describe("graph shape", () => {
  test("srgb -> srgb-linear -> xyz-d65 -> none", () => {
    expect(srgb.base).toBe("srgb-linear");
    expect(srgbLinear.base).toBe("xyz-d65");
    expect(xyzD65.base).toBeNull();
  });

  test("gamut kinds", () => {
    expect(srgb.gamut).toBe("bounded");
    expect(srgbLinear.gamut).toBe("bounded");
    expect(xyzD65.gamut).toBe("unbounded");
  });
});

describe("fixtures", () => {
  test.each(conversionFixtures.map((f) => [f.name, f] as const))(
    "%s: srgb <-> srgb-linear <-> xyz-d65 match within 1e-6",
    (_name, fixture) => {
      const { expected } = fixture;
      expectClose(
        srgb.toBase(expected.srgb as NumericTuple),
        expected["srgb-linear"],
        FIXTURE_TOLERANCE,
      );
      expectClose(
        srgb.fromBase(expected["srgb-linear"] as NumericTuple),
        expected.srgb,
        FIXTURE_TOLERANCE,
      );
      expectClose(
        srgbLinear.toBase(expected["srgb-linear"] as NumericTuple),
        expected["xyz-d65"],
        FIXTURE_TOLERANCE,
      );
      expectClose(
        srgbLinear.fromBase(expected["xyz-d65"] as NumericTuple),
        expected["srgb-linear"],
        FIXTURE_TOLERANCE,
      );
      expectClose(
        xyzD65.toBase(expected["xyz-d65"] as NumericTuple),
        expected["xyz-d65"],
        FIXTURE_TOLERANCE,
      );
    },
  );
});

describe("srgb transfer function", () => {
  const SRGB_THRESHOLD = 0.04045;
  const LINEAR_THRESHOLD = 0.0031308;
  const STEP = 1e-9;
  // The two branches meet to within the spec constants' precision; a jump
  // would be orders of magnitude larger than the slope times the step.
  const SEAM_TOLERANCE = 1e-6;

  test("decoding is continuous just below, at and above 0.04045", () => {
    const below = srgbToLinear(SRGB_THRESHOLD - STEP);
    const at = srgbToLinear(SRGB_THRESHOLD);
    const above = srgbToLinear(SRGB_THRESHOLD + STEP);
    expect(at).toBeCloseTo(SRGB_THRESHOLD / 12.92, 12);
    expect(Math.abs(at - below)).toBeLessThan(SEAM_TOLERANCE);
    expect(Math.abs(above - at)).toBeLessThan(SEAM_TOLERANCE);
    expect(below).toBeLessThan(at);
    expect(at).toBeLessThan(above);
  });

  test("encoding is continuous just below, at and above 0.0031308", () => {
    const below = linearToSrgb(LINEAR_THRESHOLD - STEP);
    const at = linearToSrgb(LINEAR_THRESHOLD);
    const above = linearToSrgb(LINEAR_THRESHOLD + STEP);
    expect(at).toBeCloseTo(LINEAR_THRESHOLD * 12.92, 12);
    expect(Math.abs(at - below)).toBeLessThan(SEAM_TOLERANCE);
    expect(Math.abs(above - at)).toBeLessThan(SEAM_TOLERANCE);
    // Not asserted monotonic here: the spec's rounded constants leave a
    // jump of about 1.6e-8 at this seam (see the seam test below).
  });

  test("spec constants leave a seam gap under 1e-7 (documented, not a bug)", () => {
    // 0.0031308 * 12.92 = 0.040449936 but the decode threshold is 0.04045,
    // so the two curves are not exact inverses for encoded values in between.
    const encodedAtSeam = LINEAR_THRESHOLD * 12.92;
    const gap = Math.abs(
      linearToSrgb(srgbToLinear(SRGB_THRESHOLD)) - SRGB_THRESHOLD,
    );
    expect(encodedAtSeam).toBeLessThan(SRGB_THRESHOLD);
    expect(gap).toBeGreaterThan(ROUND_TRIP_TOLERANCE);
    expect(gap).toBeLessThan(1e-7);
  });

  test("known values: 0, 1 and mid gray", () => {
    expect(srgbToLinear(0)).toBe(0);
    expect(srgbToLinear(1)).toBeCloseTo(1, 15);
    expect(srgbToLinear(0.5)).toBeCloseTo(0.21404114048223255, 12);
    expect(linearToSrgb(1)).toBeCloseTo(1, 15);
  });

  test("negative values mirror positive ones (extended range)", () => {
    for (const value of [0.001, 0.04045, 0.3, 1, 1.7]) {
      expect(srgbToLinear(-value)).toBe(-srgbToLinear(value));
      expect(linearToSrgb(-value)).toBe(-linearToSrgb(value));
    }
  });
});
