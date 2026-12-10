import { describe, expect, test } from "vitest";
import { conversionFixtures } from "./__fixtures__/conversions.js";
import type { ChannelTuple, NumericTuple } from "./ColorSpace.js";
import { hsl } from "./hsl.js";
import { hwb } from "./hwb.js";

const ROUND_TRIP_TOLERANCE = 1e-12;
const FIXTURE_TOLERANCE = 1e-6;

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
  test("ids, bases, channels, gamut kinds", () => {
    expect(hsl.id).toBe("hsl");
    expect(hwb.id).toBe("hwb");
    expect(hsl.base).toBe("srgb");
    expect(hwb.base).toBe("srgb");
    expect(hsl.channels).toEqual(["h", "s", "l"]);
    expect(hwb.channels).toEqual(["h", "w", "b"]);
    expect(hsl.gamut).toBe("bounded-via-srgb");
    expect(hwb.gamut).toBe("bounded-via-srgb");
  });

  test("reference ranges use 0-100 scales", () => {
    const percent = [0, 100];
    expect(hsl.ranges).toEqual([[0, 360], percent, percent]);
    expect(hwb.ranges).toEqual([[0, 360], percent, percent]);
  });
});

describe("fixtures", () => {
  test.each(conversionFixtures)("$name", ({ expected, lossy }) => {
    const rgb = numeric(expected.srgb);
    expectClose(hsl.fromBase(rgb), expected.hsl, FIXTURE_TOLERANCE);
    expectClose(hwb.fromBase(rgb), expected.hwb, FIXTURE_TOLERANCE);
    // A powerless hue (or hsl's degenerate L) loses information, so the
    // reverse direction cannot reproduce srgb there.
    if (!lossy.includes("hsl")) {
      expectClose(
        hsl.toBase(numeric(expected.hsl)),
        expected.srgb,
        FIXTURE_TOLERANCE,
      );
    }
    if (!lossy.includes("hwb")) {
      expectClose(
        hwb.toBase(numeric(expected.hwb)),
        expected.srgb,
        FIXTURE_TOLERANCE,
      );
    }
  });
});

describe("round trips", () => {
  const samples: NumericTuple[] = [
    [1, 0, 0],
    [0.2, 0.5, 0.8],
    [0.9, 0.1, 0.4],
    [0.3, 0.3, 0.31],
    [0.001, 0.002, 0.9],
  ];

  test("srgb -> hsl -> srgb within 1e-12", () => {
    for (const coords of samples) {
      expectClose(
        hsl.toBase(numeric(hsl.fromBase(coords))),
        coords,
        ROUND_TRIP_TOLERANCE,
      );
    }
  });

  test("srgb -> hwb -> srgb within 1e-12", () => {
    for (const coords of samples) {
      expectClose(
        hwb.toBase(numeric(hwb.fromBase(coords))),
        coords,
        ROUND_TRIP_TOLERANCE,
      );
    }
  });

  test("hsl -> srgb -> hsl within 1e-10 when not powerless", () => {
    for (const coords of [
      [210, 50, 40],
      [0, 100, 50],
      [300, 20, 80],
    ] as NumericTuple[]) {
      expectClose(hsl.fromBase(hsl.toBase(coords)), coords, 1e-10);
    }
  });

  test("hwb -> srgb -> hwb within 1e-10 when not powerless", () => {
    for (const coords of [
      [90, 20, 30],
      [200, 0, 0],
      [330, 45, 10],
    ] as NumericTuple[]) {
      expectClose(hwb.fromBase(hwb.toBase(coords)), coords, 1e-10);
    }
  });
});

describe("hsl", () => {
  test("toBase takes hues outside [0, 360)", () => {
    const reference = hsl.toBase([30, 60, 50]);
    expectClose(hsl.toBase([390, 60, 50]), reference, ROUND_TRIP_TOLERANCE);
    expectClose(hsl.toBase([-330, 60, 50]), reference, ROUND_TRIP_TOLERANCE);
    expectClose(hsl.toBase([-720 + 30, 60, 50]), reference, 1e-12);
  });

  test("achromatic gives hue null and s 0", () => {
    expect(hsl.fromBase([0.5, 0.5, 0.5])).toEqual([null, 0, 50]);
    expect(hsl.fromBase([0, 0, 0])).toEqual([null, 0, 0]);
    expect(hsl.fromBase([1, 1, 1])).toEqual([null, 0, 100]);
  });

  test("s = 0.0009 is powerless, s = 0.0011 keeps its hue", () => {
    // l = 0.5 so s = (max - l) / 0.5 = 2 * (max - 0.5); build srgb from hsl.
    const under = hsl.fromBase(hsl.toBase([120, 0.0009, 50]));
    expect(under[0]).toBeNull();
    expect(under[1]).toBe(0);
    const over = hsl.fromBase(hsl.toBase([120, 0.0011, 50]));
    expect(over[0]).toBeCloseTo(120, 4);
    expect(over[1]).toBeCloseTo(0.0011, 9);
  });

  test("negative saturation becomes hue + 180, abs(s)", () => {
    const [h, s, l] = hsl.fromBase([1.5, 1.2, 1.1]);
    expect(h).toBeCloseTo(195, 9);
    expect(s).toBeCloseTo(200 / 3, 9);
    expect(l).toBeCloseTo(130, 9);
  });

  test("L near 0 or 1 gives s 0 (spec degenerate case), finite", () => {
    // §7.2: saturation is 0 when light is within epsilon of 0 or 1.
    const result = hsl.fromBase([2, -2, 0]);
    expect(result).toEqual([null, 0, 0]);
    const nearOne = hsl.fromBase([1.000001, 0.999999, 1]);
    expect(nearOne[1]).toBe(0);
    for (const value of [...result, ...nearOne]) {
      if (value !== null) expect(Number.isFinite(value)).toBe(true);
    }
  });

  test("an explicit hue with s 0 is used as written by toBase", () => {
    expectClose(hsl.toBase([120, 0, 50]), [0.5, 0.5, 0.5], 1e-12);
  });
});

describe("hwb", () => {
  test("toBase takes hues outside [0, 360)", () => {
    const reference = hwb.toBase([30, 20, 30]);
    expectClose(hwb.toBase([390, 20, 30]), reference, ROUND_TRIP_TOLERANCE);
    expectClose(hwb.toBase([-330, 20, 30]), reference, ROUND_TRIP_TOLERANCE);
  });

  test("w + b >= 100 gives gray w / (w + b)", () => {
    expectClose(hwb.toBase([30, 50, 50]), [0.5, 0.5, 0.5], 1e-12);
    expectClose(
      hwb.toBase([30, 60, 50]),
      [60 / 110, 60 / 110, 60 / 110],
      1e-12,
    );
  });

  test("w + b = 99.998 keeps its hue", () => {
    const [h, w, b] = hwb.fromBase(hwb.toBase([30, 50, 49.998]));
    expect(h).toBeCloseTo(30, 2);
    expect(w).toBeCloseTo(50, 6);
    expect(b).toBeCloseTo(49.998, 6);
  });

  test("w + b = 99.999 and 100 are powerless, topped up to 100", () => {
    for (const black of [49.999, 50]) {
      const [h, w, b] = hwb.fromBase(hwb.toBase([30, 50, black]));
      expect(h).toBeNull();
      expect((w as number) + (b as number)).toBe(100);
    }
  });

  test("w + b = 110 comes back as gray summing to 100", () => {
    const [h, w, b] = hwb.fromBase(hwb.toBase([30, 60, 50]));
    expect(h).toBeNull();
    expect((w as number) + (b as number)).toBe(100);
    expect(w).toBeCloseTo((60 / 110) * 100, 9);
  });

  test("achromatic srgb gives hue null", () => {
    expect(hwb.fromBase([0.25, 0.25, 0.25])).toEqual([null, 25, 75]);
    expect(hwb.fromBase([1, 1, 1])).toEqual([null, 100, 0]);
    expect(hwb.fromBase([0, 0, 0])).toEqual([null, 0, 100]);
  });
});
