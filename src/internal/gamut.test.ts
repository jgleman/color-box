import { describe, expect, test } from "vitest";
import type { ChannelTuple } from "../spaces/ColorSpace.js";
import { type ColorSpaceId, colorSpaces } from "../spaces/index.js";
import {
  type GamutFixture,
  type GamutSpace,
  gamutFixtures,
} from "./__fixtures__/gamut.js";
import type { ColorRecord } from "./ColorRecord.js";
import { convert } from "./convert.js";
import { DEFAULT_GAMUT_EPSILON, deltaEOK, inGamut, toGamut } from "./gamut.js";

/** colorjs `toGamutCSS` fixtures: same algorithm, independent float paths. */
const FIXTURE_TOLERANCE = 1e-4;
/** Values computed the same way on both sides; only float noise. */
const EXACT_TOLERANCE = 1e-12;
/** Fixed so every run tests the same colors; any 32-bit value works. */
const SEED = 0x20261210;
const SAMPLE_COUNT = 2_000;
/** "Values 1e-6 outside gamut" from the plan's task 8 Verify line. */
const JUST_OUTSIDE = 1e-6;

const ids = Object.keys(colorSpaces) as ColorSpaceId[];
const boundedIds = ids.filter((id) => colorSpaces[id].gamut !== "unbounded");
const unboundedIds = ids.filter((id) => colorSpaces[id].gamut === "unbounded");
const GAMUT_SPACES: readonly GamutSpace[] = ["srgb", "display-p3"];

/**
 * mulberry32 (public-domain 32-bit PRNG by Tommy Ettinger), as in
 * convertRoundTrip.test.ts. Returns [0, 1).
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

/** Deep-frozen record: any mutation of the input would throw. */
function record(
  space: ColorSpaceId,
  coords: ChannelTuple,
  alpha: number | null = 1,
): ColorRecord {
  return Object.freeze({
    space,
    coords: Object.freeze([...coords]) as unknown as ChannelTuple,
    alpha,
  });
}

function recordOf(fixture: GamutFixture): ColorRecord {
  return record(fixture.space, fixture.coords);
}

function expectClose(
  actual: ChannelTuple,
  expected: ChannelTuple,
  tolerance: number,
): void {
  expect(actual).toHaveLength(3);
  expected.forEach((value, i) => {
    const channel = actual[i];
    if (value === null) {
      expect(channel, `channel ${i}`).toBeNull();
      return;
    }
    expect(channel, `channel ${i}`).toBeTypeOf("number");
    expect(
      Math.abs((channel as number) - value),
      `channel ${i}: ${channel} vs ${value}`,
    ).toBeLessThan(tolerance);
  });
}

/**
 * Every channel a number inside the space's reference range, except a hue,
 * which may be `null` (powerless) and must lie in [0, 360).
 */
function expectWithinBounds(output: ColorRecord): void {
  const space = colorSpaces[output.space];
  output.coords.forEach((channel, i) => {
    const label = `${output.space} channel ${i}: ${channel}`;
    if (space.channels[i] === "h") {
      if (channel === null) return;
      expect(channel, label).toBeGreaterThanOrEqual(0);
      expect(channel, label).toBeLessThan(360);
      return;
    }
    const [min, max] = space.ranges[i];
    expect(channel, label).toBeTypeOf("number");
    expect(channel, label).toBeGreaterThanOrEqual(min);
    expect(channel, label).toBeLessThanOrEqual(max);
  });
}

describe("deltaEOK", () => {
  test("is 0 for the same color", () => {
    const color = record("srgb", [0.2, 0.4, 0.6]);
    expect(deltaEOK(color, color)).toBe(0);
  });

  test("is the Euclidean distance in oklab (§20.3)", () => {
    const a = record("oklab", [0.5, 0, 0]);
    const b = record("oklab", [0.6, 0.03, -0.04]);
    expect(deltaEOK(a, b)).toBeCloseTo(Math.sqrt(0.0125), 15);
  });

  test("is symmetric", () => {
    const a = record("srgb", [1, 0, 0]);
    const b = record("display-p3", [0.3, 0.8, 0.1]);
    expect(deltaEOK(a, b)).toBe(deltaEOK(b, a));
  });

  test("compares colors given in different spaces", () => {
    const white = record("srgb", [1, 1, 1]);
    const oklabWhite = record("oklab", [1, 0, 0]);
    expect(deltaEOK(white, oklabWhite)).toBeLessThan(1e-6);
    const red = record("srgb", [1, 0, 0]);
    expect(deltaEOK(red, convert(red, "lch"))).toBeLessThan(EXACT_TOLERANCE);
  });

  test("treats none as 0", () => {
    const withNone = record("oklab", [null, 0.1, null]);
    const withZero = record("oklab", [0, 0.1, 0]);
    expect(deltaEOK(withNone, withZero)).toBe(0);
    const noneHue = record("oklch", [0.5, 0.1, null]);
    const zeroHue = record("oklch", [0.5, 0.1, 0]);
    expect(deltaEOK(noneHue, zeroHue)).toBe(0);
  });

  test("ignores alpha", () => {
    const opaque = record("srgb", [0.2, 0.4, 0.6], 1);
    const clear = record("srgb", [0.2, 0.4, 0.6], null);
    expect(deltaEOK(opaque, clear)).toBe(0);
  });
});

describe("inGamut", () => {
  test("the default tolerance is 0.000075", () => {
    expect(DEFAULT_GAMUT_EPSILON).toBe(0.000075);
  });

  test.each(
    gamutFixtures.flatMap((fixture) =>
      unboundedIds.map((space) => ({ fixture, space })),
    ),
  )("$fixture.name is in gamut of unbounded $space", ({ fixture, space }) => {
    expect(inGamut(recordOf(fixture), space)).toBe(true);
  });

  test("an extreme color is in gamut of oklch", () => {
    expect(inGamut(record("oklch", [5, 3, 1000]), "oklch")).toBe(true);
    expect(inGamut(record("srgb", [9, -9, 0]), "oklch")).toBe(true);
    expect(inGamut(record("xyz-d65", [1e300, 0, 0]), "oklch")).toBe(true);
  });

  test("checks rgb channels against their 0-1 range", () => {
    expect(inGamut(record("srgb", [1, 0, 0]), "srgb")).toBe(true);
    expect(inGamut(record("srgb", [0.5, 0.5, 0.5]), "srgb")).toBe(true);
    expect(inGamut(record("srgb", [1.001, 0.5, 0.5]), "srgb")).toBe(false);
    expect(inGamut(record("srgb", [0.5, -0.001, 0.5]), "srgb")).toBe(false);
  });

  test("converts to the target space first", () => {
    const p3Red = record("display-p3", [1, 0, 0]);
    expect(inGamut(p3Red, "display-p3")).toBe(true);
    expect(inGamut(p3Red, "srgb")).toBe(false);
    // Display P3's red primary lies just outside rec2020 (blue -0.06).
    expect(inGamut(p3Red, "rec2020")).toBe(false);
    expect(inGamut(record("display-p3", [0.5, 0.2, 0.1]), "rec2020")).toBe(
      true,
    );
    const srgbRed = record("srgb", [1, 0, 0]);
    expect(inGamut(srgbRed, "display-p3")).toBe(true);
    const outsideRec2020 = record("oklch", [0.65, 0.25, 270]);
    expect(inGamut(outsideRec2020, "rec2020")).toBe(false);
  });

  test("accepts values 1e-6 outside gamut by default", () => {
    for (const space of ["srgb", "display-p3"] as const) {
      const above = record(space, [1 + JUST_OUTSIDE, 0.5, 0.2]);
      const below = record(space, [0.5, -JUST_OUTSIDE, 0.2]);
      expect(inGamut(above, space)).toBe(true);
      expect(inGamut(below, space)).toBe(true);
    }
  });

  test("the tolerance is inclusive and per channel", () => {
    const space = "srgb";
    const at = record(space, [1 + DEFAULT_GAMUT_EPSILON / 2, 0, 0]);
    const past = record(space, [1 + 2 * DEFAULT_GAMUT_EPSILON, 0, 0]);
    expect(inGamut(at, space)).toBe(true);
    expect(inGamut(past, space)).toBe(false);
  });

  test("epsilon 0 means exact bounds", () => {
    expect(inGamut(record("srgb", [1, 0, 0]), "srgb", 0)).toBe(true);
    const above = record("srgb", [1 + JUST_OUTSIDE, 0.5, 0.2]);
    expect(inGamut(above, "srgb", 0)).toBe(false);
  });

  test("a larger epsilon widens the bounds", () => {
    const outside = record("srgb", [1.05, 0.5, -0.05]);
    expect(inGamut(outside, "srgb", 0.1)).toBe(true);
  });

  test("hsl and hwb are checked via srgb", () => {
    expect(inGamut(record("hsl", [0, 100, 50]), "hsl")).toBe(true);
    // hsl s 150 at l 50 is srgb [1.25, -0.25, -0.25].
    expect(inGamut(record("hsl", [0, 150, 50]), "hsl")).toBe(false);
    // w + b > 100 is a gray (§8.1), always in gamut.
    expect(inGamut(record("hwb", [45, 40, 80]), "hwb")).toBe(true);
    const wide = record("srgb", [1.5, 1.2, 1.1]);
    expect(inGamut(wide, "hsl")).toBe(false);
    expect(inGamut(wide, "hwb")).toBe(false);
    const p3Green = record("display-p3", [0, 1, 0]);
    expect(inGamut(p3Green, "hsl")).toBe(false);
    expect(inGamut(record("srgb", [0, 1, 0]), "hwb")).toBe(true);
  });

  test("hsl and hwb use the srgb tolerance", () => {
    const justOver = record("srgb", [1 + JUST_OUTSIDE, 0.5, 0.2]);
    expect(inGamut(justOver, "hsl")).toBe(true);
    expect(inGamut(justOver, "hwb")).toBe(true);
    expect(inGamut(justOver, "hsl", 0)).toBe(false);
  });

  test("treats none as 0", () => {
    expect(inGamut(record("srgb", [null, 0.5, 1]), "srgb")).toBe(true);
    expect(inGamut(record("srgb", [null, 1.5, 1]), "srgb")).toBe(false);
    expect(inGamut(record("oklch", [0.5, 0, null]), "srgb")).toBe(true);
  });

  test.each([-1e-9, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "epsilon %s throws RangeError",
    (epsilon) => {
      expect(() => inGamut(record("srgb", [0, 0, 0]), "srgb", epsilon)).toThrow(
        RangeError,
      );
    },
  );

  test("an unknown space throws TypeError", () => {
    const color = record("srgb", [0, 0, 0]);
    expect(() => inGamut(color, "nope" as ColorSpaceId)).toThrow(TypeError);
    const unknown = { ...color, space: "nope" as ColorSpaceId };
    expect(() => inGamut(unknown, "oklch")).toThrow(TypeError);
  });
});

describe("toGamut: colorjs toGamutCSS fixtures", () => {
  test.each(
    gamutFixtures.flatMap((fixture) =>
      GAMUT_SPACES.map((space) => ({ fixture, space })),
    ),
  )("$fixture.name -> $space", ({ fixture, space }) => {
    const output = toGamut(recordOf(fixture), space);
    expect(output.space).toBe(space);
    expect(output.alpha).toBe(1);
    expectClose(output.coords, fixture.toGamut[space], FIXTURE_TOLERANCE);
  });
});

describe("toGamut: search that ends by narrowing the interval", () => {
  // Inputs where the §14.2.2 loop runs out (max - min <= epsilon) instead of
  // returning early. Expected values from colorjs.io 0.7.1 toGamutCSS,
  // clamped to [0, 1] as the generated fixtures are; computed once in the
  // scratchpad, not regenerated by scripts/generate-fixtures.mjs.
  test.each([
    {
      coords: [0.3, 0.4, 0],
      space: "srgb",
      expected: [0.3693319492728021, 0, 0.16818348804717573],
    },
    {
      coords: [0.3, 0.2, 0],
      space: "srgb",
      expected: [0.3693319492728021, 0, 0.16818348804717573],
    },
    {
      coords: [0.3, 0.4, 0],
      space: "display-p3",
      expected: [0.34961141766389175, 0, 0.16436423047278856],
    },
    {
      coords: [0.3, 0.2, 0],
      space: "display-p3",
      expected: [0.34961141766389175, 0, 0.16436423047278856],
    },
  ] as const)("oklch $coords -> $space", ({ coords, space, expected }) => {
    const output = toGamut(record("oklch", coords), space);
    expectClose(output.coords, expected, FIXTURE_TOLERANCE);
    expectWithinBounds(output);
  });
});

describe("toGamut: every fixture and bounded space", () => {
  const pairs = gamutFixtures.flatMap((fixture) =>
    boundedIds.map((space) => ({ fixture, space })),
  );

  test.each(pairs)(
    "$fixture.name -> $space is strictly within bounds",
    ({ fixture, space }) => {
      const output = toGamut(recordOf(fixture), space);
      expect(output.space).toBe(space);
      expectWithinBounds(output);
      expect(inGamut(output, space, 0)).toBe(true);
    },
  );

  test.each(pairs)(
    "$fixture.name -> $space is idempotent",
    ({ fixture, space }) => {
      const once = toGamut(recordOf(fixture), space);
      const twice = toGamut(once, space);
      expect(twice.space).toBe(space);
      expect(twice.coords).toEqual(once.coords);
    },
  );
});

describe("toGamut: unbounded spaces", () => {
  test.each(
    gamutFixtures.flatMap((fixture) =>
      unboundedIds.map((space) => ({ fixture, space })),
    ),
  )("$fixture.name -> $space equals convert", ({ fixture, space }) => {
    const input = recordOf(fixture);
    expect(toGamut(input, space)).toEqual(convert(input, space));
  });

  test("a same-space unbounded color is returned as is", () => {
    const input = record("oklch", [1.5, -0.4, 400]);
    expect(toGamut(input, "oklch")).toBe(input);
  });
});

describe("toGamut: in-gamut colors are unchanged", () => {
  test("srgb in srgb keeps its exact coords", () => {
    const input = record("srgb", [0.2, 0.4, 0.6]);
    const output = toGamut(input, "srgb");
    expect(output.coords).toEqual([0.2, 0.4, 0.6]);
    expect(output).not.toBe(input);
  });

  test("bounds themselves are in gamut", () => {
    const input = record("display-p3", [1, 0, 1]);
    expect(toGamut(input, "display-p3").coords).toEqual([1, 0, 1]);
  });

  test.each([
    { name: "srgb red", from: record("srgb", [1, 0, 0]), to: "display-p3" },
    {
      name: "p3 color inside rec2020",
      from: record("display-p3", [0.5, 0.2, 0.1]),
      to: "rec2020",
    },
    { name: "hsl", from: record("hsl", [210, 50, 40]), to: "hsl" },
    { name: "hwb", from: record("hwb", [90, 20, 30]), to: "hwb" },
    {
      name: "oklch inside srgb",
      from: record("oklch", [0.6, 0.1, 30]),
      to: "srgb",
    },
  ] as const)("$name -> $to equals convert", ({ from, to }) => {
    const output = toGamut(from, to);
    expectClose(output.coords, convert(from, to).coords, EXACT_TOLERANCE);
  });

  test.each([
    record("hsl", [210, 50, 40]),
    record("hsl", [0, 100, 100]),
    record("hsl", [null, 0, 50]),
    record("hwb", [45, 40, 80]),
    record("hwb", [90, 0, 0]),
  ])("same-space hsl/hwb within its ranges keeps exact coords: %o", (input) => {
    expect(toGamut(input, input.space).coords).toEqual(input.coords);
  });

  test("an in-range hsl hue outside [0, 360) is normalised", () => {
    const output = toGamut(record("hsl", [400, 50, 50]), "hsl");
    expect(output.coords).toEqual([40, 50, 50]);
    const negative = toGamut(record("hwb", [-90, 20, 30]), "hwb");
    expect(negative.coords).toEqual([270, 20, 30]);
  });

  test("hsl with a none saturation or lightness is mapped via srgb", () => {
    const output = toGamut(record("hsl", [120, null, 50]), "hsl");
    expectWithinBounds(output);
    expectClose(output.coords, [null, 0, 50], EXACT_TOLERANCE);
  });

  test("a seeded sample of srgb colors maps to itself", () => {
    const random = mulberry32(SEED);
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const coords = [random(), random(), random()] as const;
      const output = toGamut(record("srgb", coords), "srgb");
      expect(output.coords).toEqual(coords);
    }
  });
});

describe("toGamut: lightness out of range", () => {
  test.each([
    record("oklch", [1, 0.1, 100]),
    record("oklch", [1.2, 0.3, 30]),
    record("oklab", [1, 0.2, -0.2]),
    record("lab", [120, 40, 0]),
  ])("oklch L >= 1 gives white: %o", (input) => {
    for (const space of ["srgb", "display-p3", "rec2020"] as const) {
      const output = toGamut(input, space);
      expectClose(output.coords, [1, 1, 1], EXACT_TOLERANCE);
      expectWithinBounds(output);
    }
    const hsl = toGamut(input, "hsl");
    expect(hsl.coords[0]).toBeNull();
    expectClose(hsl.coords, [null, 0, 100], EXACT_TOLERANCE);
  });

  test.each([
    record("oklch", [0, 0.1, 100]),
    record("oklch", [-0.1, 0.2, 0]),
    record("oklch", [null, 0.2, 0]),
    record("lab", [-5, 40, 0]),
  ])("oklch L <= 0 gives black: %o", (input) => {
    for (const space of ["srgb", "display-p3", "rec2020"] as const) {
      const output = toGamut(input, space);
      expectClose(output.coords, [0, 0, 0], EXACT_TOLERANCE);
      expectWithinBounds(output);
    }
    const hwb = toGamut(input, "hwb");
    expectClose(hwb.coords, [null, 0, 100], EXACT_TOLERANCE);
  });

  test("white and black keep the input's alpha", () => {
    expect(toGamut(record("oklch", [1.2, 0.3, 30], 0.5), "srgb").alpha).toBe(
      0.5,
    );
    expect(toGamut(record("oklch", [-1, 0.3, 30], null), "srgb").alpha).toBe(
      null,
    );
  });
});

describe("toGamut: values just outside gamut", () => {
  test.each(["srgb", "display-p3", "rec2020"] as const)(
    "%s 1e-6 outside is clipped to the exact bound",
    (space) => {
      const above = record(space, [1 + JUST_OUTSIDE, 0.5, 0.2]);
      expect(inGamut(above, space)).toBe(true);
      expect(toGamut(above, space).coords).toEqual([1, 0.5, 0.2]);
      const below = record(space, [0.5, -JUST_OUTSIDE, 0.2]);
      expect(inGamut(below, space)).toBe(true);
      expect(toGamut(below, space).coords).toEqual([0.5, 0, 0.2]);
    },
  );

  test("hsl just past full saturation is clipped into bounds", () => {
    const input = record("hsl", [200, 100.0001, 50]);
    expect(inGamut(input, "hsl")).toBe(true);
    const output = toGamut(input, "hsl");
    expectWithinBounds(output);
    expectClose(output.coords, [200, 100, 50], 1e-3);
  });
});

describe("toGamut: chroma reduction", () => {
  test("reduces chroma, ending within one JND of the input's L and h", () => {
    const input = record("oklch", [0.7, 0.3, 150]);
    const mapped = convert(toGamut(input, "srgb"), "oklch");
    const chroma = mapped.coords[1] as number;
    expect(chroma).toBeLessThan(0.3);
    expect(deltaEOK(mapped, input)).toBeGreaterThan(0.02);
    // Local MINDE: the clipped result is less than one JND (§14.2.1, 0.02)
    // from a color of the input's lightness and hue.
    const sameLh = record("oklch", [0.7, chroma, 150]);
    expect(deltaEOK(mapped, sameLh)).toBeLessThan(0.02);
  });

  test("negative chroma maps like |C| at hue + 180 (open question 13)", () => {
    const negative = toGamut(record("oklch", [0.7, -0.4, 30]), "srgb");
    const positive = toGamut(record("oklch", [0.7, 0.4, 210]), "srgb");
    expectClose(negative.coords, positive.coords, EXACT_TOLERANCE);
    expectWithinBounds(negative);
  });

  test("an extreme chroma still terminates inside the gamut", () => {
    const output = toGamut(record("oklch", [0.5, 5, 0]), "srgb");
    expectWithinBounds(output);
  });

  test("a none hue is achromatic search input, never NaN", () => {
    const grayish = toGamut(record("oklch", [0.5, 0, null]), "srgb");
    expect(grayish.coords.some((c) => Number.isNaN(c))).toBe(false);
    expectWithinBounds(grayish);
    // none hue with chroma searches at hue 0, the value `none` converts as.
    const noneHue = toGamut(record("oklch", [0.5, 0.4, null]), "srgb");
    const zeroHue = toGamut(record("oklch", [0.5, 0.4, 0]), "srgb");
    expectClose(noneHue.coords, zeroHue.coords, EXACT_TOLERANCE);
  });

  test("none chroma is 0", () => {
    const output = toGamut(record("oklch", [0.5, null, 120]), "srgb");
    const gray = toGamut(record("oklch", [0.5, 0, 120]), "srgb");
    expectClose(output.coords, gray.coords, EXACT_TOLERANCE);
  });
});

describe("toGamut: hsl and hwb are mapped via srgb", () => {
  test.each(["hsl", "hwb"] as const)(
    "out-of-gamut %s output equals the srgb mapping converted",
    (space) => {
      const input = record("oklch", [0.7, 0.3, 150]);
      const viaSrgb = convert(toGamut(input, "srgb"), space);
      const output = toGamut(input, space);
      expect(output.space).toBe(space);
      expectClose(output.coords, viaSrgb.coords, EXACT_TOLERANCE);
    },
  );

  test.each(["hsl", "hwb"] as const)(
    "a seeded sample of srgb colors and edges lands within %s bounds",
    (space) => {
      const random = mulberry32(SEED);
      const edges = [0, 1, Number.MIN_VALUE, 1 - Number.EPSILON, 0.5];
      const samples: ChannelTuple[] = [];
      for (const a of edges) {
        for (const b of edges) {
          for (const c of edges) samples.push([a, b, c]);
        }
      }
      for (let i = 0; i < SAMPLE_COUNT; i++) {
        // Scaled past [0, 1] so some need mapping, too.
        samples.push([random() * 1.2 - 0.1, random(), random() * 1.2 - 0.1]);
      }
      for (const coords of samples) {
        expectWithinBounds(toGamut(record("srgb", coords), space));
      }
    },
  );
});

describe("toGamut: records", () => {
  test("alpha passes through unchanged, including none", () => {
    const outside = [1.5, -0.2, 0.3] as const;
    expect(toGamut(record("srgb", outside, 0.25), "srgb").alpha).toBe(0.25);
    expect(toGamut(record("srgb", outside, null), "srgb").alpha).toBeNull();
    expect(toGamut(record("srgb", outside, null), "hsl").alpha).toBeNull();
    expect(toGamut(record("srgb", outside, 0.25), "lab").alpha).toBe(0.25);
  });

  test("none input channels map as 0", () => {
    const output = toGamut(record("srgb", [null, 0.5, 1]), "srgb");
    expect(output.coords).toEqual([0, 0.5, 1]);
  });

  test("an unknown space throws TypeError", () => {
    const color = record("srgb", [0, 0, 0]);
    expect(() => toGamut(color, "nope" as ColorSpaceId)).toThrow(TypeError);
  });

  test("an overflowing conversion throws RangeError", () => {
    const huge = record("oklch", [0.5, 1e300, 0]);
    expect(() => toGamut(huge, "srgb")).toThrow(RangeError);
  });
});
