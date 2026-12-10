import { describe, expect, test } from "vitest";
import { conversionFixtures } from "./__fixtures__/conversions.js";
import type { ChannelTuple, NumericTuple } from "./ColorSpace.js";
import { lab } from "./lab.js";
import { lch } from "./lch.js";
import { xyzD50 } from "./xyzD50.js";

const ROUND_TRIP_TOLERANCE = 1e-12;
const FIXTURE_TOLERANCE = 1e-6;
// §9.3 powerless threshold; see powerless.ts.
const LCH_EPSILON = 0.0015;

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

const numeric = (coords: ChannelTuple): NumericTuple => [
  coords[0] ?? 0,
  coords[1] ?? 0,
  coords[2] ?? 0,
];

describe("declarations", () => {
  test("bases and gamut kinds", () => {
    expect(xyzD50.base).toBe("xyz-d65");
    expect(lab.base).toBe("xyz-d50");
    expect(lch.base).toBe("lab");
    for (const space of [xyzD50, lab, lch]) {
      expect(space.gamut).toBe("unbounded");
    }
  });

  test("channel names", () => {
    expect(xyzD50.channels).toEqual(["x", "y", "z"]);
    expect(lab.channels).toEqual(["l", "a", "b"]);
    expect(lch.channels).toEqual(["l", "c", "h"]);
  });
});

describe("fixtures", () => {
  test.each(conversionFixtures)("$name", ({ expected, lossy }) => {
    const d65 = numeric(expected["xyz-d65"]);
    const d50 = numeric(expected["xyz-d50"]);
    const labCoords = numeric(expected.lab);
    expectClose(xyzD50.fromBase(d65), expected["xyz-d50"], FIXTURE_TOLERANCE);
    expectClose(xyzD50.toBase(d50), expected["xyz-d65"], FIXTURE_TOLERANCE);
    expectClose(lab.fromBase(d50), expected.lab, FIXTURE_TOLERANCE);
    expectClose(lab.toBase(labCoords), expected["xyz-d50"], FIXTURE_TOLERANCE);
    expectClose(lch.fromBase(labCoords), expected.lch, FIXTURE_TOLERANCE);
    // A powerless hue forces C to 0, so lch -> lab does not restore lab.
    if (lossy.includes("lch")) return;
    expectClose(
      lch.toBase(numeric(expected.lch)),
      expected.lab,
      FIXTURE_TOLERANCE,
    );
  });
});

describe("round trips", () => {
  const samples: NumericTuple[] = [
    [0, 0, 0],
    [0.9642, 1, 0.8251],
    [0.2, 0.5, 0.8],
    [0.001, 0.002, 0.003],
    [-0.1, 0.3, 1.7],
  ];

  test("xyz-d50 and lab round-trip within 1e-12", () => {
    for (const coords of samples) {
      expectClose(
        xyzD50.fromBase(xyzD50.toBase(coords)),
        coords,
        ROUND_TRIP_TOLERANCE,
      );
      expectClose(
        lab.fromBase(lab.toBase(coords)),
        coords,
        ROUND_TRIP_TOLERANCE,
      );
    }
  });

  test("lch round-trips with a hue when chroma is above epsilon", () => {
    const polar: NumericTuple[] = [
      [50, 40, 200],
      [90, 0.01, 359],
      [10, 150, 0],
    ];
    for (const coords of polar) {
      expectClose(lch.fromBase(lch.toBase(coords)), coords, 1e-10);
    }
  });

  test("negative chroma comes back as positive chroma, hue + 180", () => {
    expectClose(lch.fromBase(lch.toBase([70, -20, 45])), [70, 20, 225], 1e-10);
  });
});

describe("lch powerless hue", () => {
  const fromAb = (a: number, b: number) => lch.fromBase([50, a, b]);

  test("gray gives hue null and chroma 0", () => {
    expect(fromAb(0, 0)).toEqual([50, 0, null]);
  });

  test("chroma 0.0016 keeps its hue", () => {
    const [l, c, h] = fromAb(0.0016, 0);
    expect(l).toBe(50);
    expect(c).toBeCloseTo(0.0016, 12);
    expect(h).toBe(0);
  });

  test("chroma exactly 0.0015 is powerless", () => {
    expect(fromAb(LCH_EPSILON, 0)).toEqual([50, 0, null]);
  });

  test("hue is normalised to [0, 360)", () => {
    const [, , h] = fromAb(0, -10);
    expect(h).toBeCloseTo(270, 10);
  });

  test("toBase passes negative chroma through unclamped", () => {
    const [, a, b] = lch.toBase([50, -10, 0]);
    expect(a).toBeCloseTo(-10, 12);
    expect(b).toBeCloseTo(0, 12);
  });
});
