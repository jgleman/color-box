import { describe, expect, test } from "vitest";
import {
  conversionFixtures,
  type FixtureSpace,
} from "../spaces/__fixtures__/conversions.js";
import type { ChannelTuple } from "../spaces/ColorSpace.js";
import { type ColorSpaceId, colorSpaces } from "../spaces/index.js";
import type { ColorRecord } from "./ColorRecord.js";
import { convert } from "./convert.js";

/** Reversible round trips must come back within this, per channel. */
const REVERSIBLE_TOLERANCE = 1e-9;
/** Values computed exactly the same way on both sides; only float noise. */
const EXACT_TOLERANCE = 1e-12;
/** Fixed so every run tests the same colors; any 32-bit value works. */
const SEED = 0x20261209;
const SAMPLE_COUNT = 10_000;
const DEGREES_PER_TURN = 360;
const PERCENT = 100;
/** The spec's hwb achromatic total: W + B topped up to exactly this. */
const HWB_ACHROMATIC_SUM = 100;

const ids = Object.keys(colorSpaces) as ColorSpaceId[];

/** Index of the hue channel of a polar space, or -1 for rectangular. */
function hueIndex(space: ColorSpaceId): number {
  const channels: readonly string[] = colorSpaces[space].channels;
  return channels.indexOf("h");
}

/**
 * mulberry32 (public-domain 32-bit PRNG by Tommy Ettinger): tiny, fast and
 * deterministic, which is all a seeded test needs. Returns [0, 1).
 */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomSrgbColors(): ColorRecord[] {
  const random = mulberry32(SEED);
  return Array.from({ length: SAMPLE_COUNT }, () => ({
    space: "srgb" as const,
    coords: [random(), random(), random()] as const,
    alpha: 1,
  }));
}

/** Largest per-channel difference; hues compared as angles; null === null. */
function maxDifference(
  space: ColorSpaceId,
  actual: ChannelTuple,
  expected: ChannelTuple,
): number {
  const hue = hueIndex(space);
  let max = 0;
  for (let i = 0; i < 3; i++) {
    const a = actual[i];
    const b = expected[i];
    if (a === null || b === null) {
      if (a !== b) return Number.POSITIVE_INFINITY;
      continue;
    }
    let distance = Math.abs(a - b);
    if (i === hue) {
      distance %= DEGREES_PER_TURN;
      distance = Math.min(distance, DEGREES_PER_TURN - distance);
    }
    max = Math.max(max, distance);
  }
  return max;
}

const samples = randomSrgbColors();

describe(`reversible round trips (${SAMPLE_COUNT} seeded srgb colors)`, () => {
  test("samples are in gamut and distinct", () => {
    for (const { coords } of samples) {
      for (const channel of coords) {
        expect(channel).toBeGreaterThanOrEqual(0);
        expect(channel).toBeLessThan(1);
      }
    }
    expect(new Set(samples.map((s) => s.coords.join())).size).toBe(
      SAMPLE_COUNT,
    );
  });

  // For each source space, every in-gamut sample is first converted into it,
  // then sent to every other space and back, and compared in the source space.
  // A polar intermediate with a `null` hue is a powerless (lossy) path, tested
  // below with its own expectations instead.
  test.each(ids)("%s -> every space -> back within 1e-9", (source) => {
    const failures: string[] = [];
    let compared = 0;
    let skipped = 0;
    for (const sample of samples) {
      const start = convert(sample, source);
      for (const target of ids) {
        if (target === source) continue;
        const middle = convert(start, target);
        const hue = hueIndex(target);
        if (hue !== -1 && middle.coords[hue] === null) {
          skipped++;
          continue;
        }
        const back = convert(middle, source);
        const difference = maxDifference(source, back.coords, start.coords);
        compared++;
        if (difference < REVERSIBLE_TOLERANCE) continue;
        failures.push(
          `${start.coords} via ${target}: ${back.coords} (${difference})`,
        );
      }
    }
    expect(failures.slice(0, 5)).toEqual([]);
    expect(failures).toHaveLength(0);
    // Guard against the skip silently swallowing the test: random colors are
    // almost never within a powerless epsilon of gray.
    expect(skipped).toBeLessThan(compared / 1000);
  });
});

describe("lossy: powerless hue from conversion", () => {
  const gray: ColorRecord = {
    space: "srgb",
    coords: [0.5, 0.5, 0.5],
    alpha: 1,
  };
  // 1e-7 of blue is far below every powerless epsilon, but makes the color
  // not exactly gray, so dropping the hue loses information.
  const nearGray: ColorRecord = {
    space: "srgb",
    coords: [0.5, 0.5, 0.5 + 1e-7],
    alpha: 1,
  };

  test.each([
    ["oklch", "oklab"],
    ["lch", "lab"],
  ] as const)(
    "near gray -> %s: hue none, C 0, %s L kept, a b 0",
    (polar, base) => {
      const lightness = convert(nearGray, base).coords[0];
      const middle = convert(nearGray, polar);
      expect(middle.coords).toEqual([lightness, 0, null]);
      expect(convert(middle, base).coords).toEqual([lightness, 0, 0]);
    },
  );

  test("near gray -> hsl: hue none, s 0; back is its lightness' gray", () => {
    const lightness = (0.5 + 0.5 + 1e-7) / 2;
    const middle = convert(nearGray, "hsl");
    expect(middle.coords[0]).toBeNull();
    expect(middle.coords[1]).toBe(0);
    expect(middle.coords[2]).toBeCloseTo(lightness * PERCENT, 12);
    const back = convert(middle, "srgb").coords;
    expect(
      maxDifference("srgb", back, [lightness, lightness, lightness]),
    ).toBeLessThan(EXACT_TOLERANCE);
  });

  test("near gray -> hwb: hue none, B topped up so W + B is 100", () => {
    const middle = convert(nearGray, "hwb");
    const [hue, white, black] = middle.coords;
    expect(hue).toBeNull();
    expect(white).toBeCloseTo(50, 12);
    expect((white as number) + (black as number)).toBe(HWB_ACHROMATIC_SUM);
    // W + B = 100 decodes to the gray W / (W + B).
    const gray = (white as number) / HWB_ACHROMATIC_SUM;
    expect(convert(middle, "srgb").coords).toEqual([gray, gray, gray]);
  });

  test.each(["oklch", "lch", "hsl", "hwb"] as const)(
    "exact gray -> %s -> srgb returns the gray within 1e-9",
    (polar) => {
      const middle = convert(gray, polar);
      expect(middle.coords[hueIndex(polar)]).toBeNull();
      const back = convert(middle, "srgb").coords;
      expect(maxDifference("srgb", back, gray.coords)).toBeLessThan(
        REVERSIBLE_TOLERANCE,
      );
    },
  );

  test("exact gray -> oklch -> srgb: channels are equal (still gray)", () => {
    const back = convert(convert(gray, "oklch"), "srgb")
      .coords as readonly number[];
    expect(Math.max(...back) - Math.min(...back)).toBeLessThan(EXACT_TOLERANCE);
  });
});

describe("lossy: hsl degenerate lightness (§7.2)", () => {
  test("srgb [2, -2, 0] -> hsl gives s 0, hue none, L 0; back is black", () => {
    const middle = convert(
      { space: "srgb", coords: [2, -2, 0], alpha: 1 },
      "hsl",
    );
    expect(middle.coords).toEqual([null, 0, 0]);
    expect(convert(middle, "srgb").coords).toEqual([0, 0, 0]);
  });

  test.each([
    ["near white", [1, 1, 1 - 1e-5]],
    ["near black", [1e-5, 0, 0]],
  ] as const)("%s: L within 1/100000 of the end gives s 0", (_, coords) => {
    const lightness = (Math.max(...coords) + Math.min(...coords)) / 2;
    const middle = convert({ space: "srgb", coords, alpha: 1 }, "hsl");
    expect(middle.coords[0]).toBeNull();
    expect(middle.coords[1]).toBe(0);
    expect(middle.coords[2]).toBeCloseTo(lightness * PERCENT, 12);
    const back = convert(middle, "srgb").coords;
    expect(
      maxDifference("srgb", back, [lightness, lightness, lightness]),
    ).toBeLessThan(EXACT_TOLERANCE);
  });
});

describe("lossy: every fixture path marked lossy", () => {
  const polarBase: Partial<Record<FixtureSpace, ColorSpaceId>> = {
    lch: "lab",
    oklch: "oklab",
    hsl: "srgb",
    hwb: "srgb",
  };
  const cases = conversionFixtures.flatMap((fixture) =>
    fixture.lossy
      .filter((space) => space !== fixture.space)
      .map((space) => ({ fixture, space })),
  );

  test("every lossy fixture path is a polar space", () => {
    for (const { space } of cases) expect(polarBase[space]).toBeDefined();
  });

  // Every lossy path drops the hue: the result in the polar space's own base
  // is achromatic and keeps the input's lightness there.
  test.each(cases)("$fixture.name via $space", ({ fixture, space }) => {
    const base = polarBase[space] as ColorSpaceId;
    const input: ColorRecord = { ...fixture, alpha: 1 };
    const middle = convert(input, space);
    expect(middle.coords[hueIndex(space)]).toBeNull();
    const back = convert(middle, base).coords as readonly number[];
    const direct = convert(input, base).coords as readonly number[];
    if (base === "srgb") {
      expect(Math.max(...back) - Math.min(...back)).toBeLessThan(
        EXACT_TOLERANCE,
      );
      return;
    }
    expect(back[0]).toBeCloseTo(direct[0], 12);
    expect(back.slice(1)).toEqual([0, 0]);
    // The input really had chroma to lose (that is why it is lossy).
    expect(Math.hypot(direct[1], direct[2])).toBeGreaterThan(0);
  });
});
