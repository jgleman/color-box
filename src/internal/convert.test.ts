import { describe, expect, test } from "vitest";
import {
  type ConversionFixture,
  conversionFixtures,
  FIXTURE_SPACES,
} from "../spaces/__fixtures__/conversions.js";
import type { ChannelTuple } from "../spaces/ColorSpace.js";
import {
  type ColorSpaceId,
  colorSpaces,
  getColorSpace,
} from "../spaces/index.js";
import type { ColorRecord } from "./ColorRecord.js";
import { convert, route } from "./convert.js";

/** Cross-space fixture tolerance (Discoveries, task 1: gamma noise near 0). */
const FIXTURE_TOLERANCE = 1e-6;
/** Reversible round trips, compared in xyz-d65 as the fixtures define it. */
const REVERSIBLE_TOLERANCE = 1e-9;
const DEGREES_PER_TURN = 360;

const ids = Object.keys(colorSpaces) as ColorSpaceId[];

/** Hue channels are angles: 359.9999999 and 0 are 1e-7 apart. */
function channelDistance(
  space: ColorSpaceId,
  index: number,
  actual: number,
  expected: number,
): number {
  const distance = Math.abs(actual - expected);
  if (colorSpaces[space].channels[index] !== "h") return distance;
  const wrapped = distance % DEGREES_PER_TURN;
  return Math.min(wrapped, DEGREES_PER_TURN - wrapped);
}

function expectCoordsClose(
  space: ColorSpaceId,
  actual: ChannelTuple,
  expected: ChannelTuple,
  tolerance: number,
): void {
  expect(actual).toHaveLength(3);
  expected.forEach((value, i) => {
    const channel = actual[i] as number | null;
    if (value === null) {
      expect(channel, `channel ${i}`).toBeNull();
      return;
    }
    expect(channel, `channel ${i}`).toBeTypeOf("number");
    expect(
      channelDistance(space, i, channel as number, value),
      `channel ${i}: ${channel} vs ${value}`,
    ).toBeLessThan(tolerance);
  });
}

function recordOf(fixture: ConversionFixture): ColorRecord {
  return { space: fixture.space, coords: fixture.coords, alpha: 1 };
}

/** Deep-frozen record: any mutation by `convert` would throw. */
function frozen(record: ColorRecord): ColorRecord {
  return Object.freeze({
    ...record,
    coords: Object.freeze([...record.coords]) as unknown as ChannelTuple,
  });
}

const fixturePairs = conversionFixtures.flatMap((fixture) =>
  FIXTURE_SPACES.map((target) => ({ fixture, target })),
);

describe("fixtures: every space pair", () => {
  test.each(fixturePairs)("$fixture.name -> $target", ({ fixture, target }) => {
    const input = frozen(recordOf(fixture));
    const output = convert(input, target);
    expect(output.space).toBe(target);
    expect(output.alpha).toBe(1);
    expect(output.coords.some((c) => Number.isNaN(c))).toBe(false);
    if (target === fixture.space) {
      expect(output).toBe(input);
      return;
    }
    expectCoordsClose(
      target,
      output.coords,
      fixture.expected[target],
      FIXTURE_TOLERANCE,
    );
  });
});

describe("fixtures: lossy annotations", () => {
  // Generator criterion: a path is reversible when input -> target ->
  // xyz-d65 matches input -> xyz-d65 within 1e-9 per channel. Paths listed in
  // `lossy` are tested with their own expectations in
  // convertRoundTrip.test.ts.
  const cases = fixturePairs.filter(
    ({ fixture, target }) => target !== fixture.space,
  );

  test.each(cases)(
    "$fixture.name via $target matches the fixture's lossy list",
    ({ fixture, target }) => {
      const input = recordOf(fixture);
      const direct = convert(input, "xyz-d65").coords;
      const roundTrip = convert(convert(input, target), "xyz-d65").coords;
      const maxError = Math.max(
        ...direct.map((value, i) =>
          Math.abs((roundTrip[i] as number) - (value as number)),
        ),
      );
      if (fixture.lossy.includes(target)) {
        expect(maxError).toBeGreaterThan(REVERSIBLE_TOLERANCE);
      } else {
        expect(maxError).toBeLessThan(REVERSIBLE_TOLERANCE);
      }
    },
  );
});

describe("same space", () => {
  test.each(ids)("%s returns the input object", (id) => {
    const input: ColorRecord = { space: id, coords: [null, -1, 2], alpha: 0 };
    expect(convert(input, id)).toBe(input);
  });

  test("returns the input even when its coords are not finite", () => {
    // Same-space convert does no arithmetic; validation is the caller's job.
    const input: ColorRecord = {
      space: "srgb",
      coords: [Number.NaN, 0, 0],
      alpha: 1,
    };
    expect(convert(input, "srgb")).toBe(input);
  });
});

describe("none and alpha", () => {
  test("none coords convert as 0", () => {
    const withNone = convert(
      { space: "srgb", coords: [null, 0.5, null], alpha: 1 },
      "oklab",
    );
    const withZero = convert(
      { space: "srgb", coords: [0, 0.5, 0], alpha: 1 },
      "oklab",
    );
    expect(withNone.coords).toEqual(withZero.coords);
  });

  test("all-none coords convert as black", () => {
    const output = convert(
      { space: "srgb", coords: [null, null, null], alpha: 1 },
      "xyz-d65",
    );
    expect(output.coords).toEqual([0, 0, 0]);
  });

  test("none converts as 0 when no toBase step runs (base to child)", () => {
    // srgb-linear is srgb's base, so only srgb.fromBase runs.
    const output = convert(
      { space: "srgb-linear", coords: [null, 1, null], alpha: 1 },
      "srgb",
    );
    expectCoordsClose("srgb", output.coords, [0, 1, 0], 1e-15);
  });

  test("a none hue converts as 0", () => {
    const withNone = convert(
      { space: "oklch", coords: [0.5, 0.15, null], alpha: 1 },
      "srgb",
    );
    const withZero = convert(
      { space: "oklch", coords: [0.5, 0.15, 0], alpha: 1 },
      "srgb",
    );
    expect(withNone.coords).toEqual(withZero.coords);
  });

  test.each([null, 0, 0.5, 1])("alpha %s passes through untouched", (a) => {
    const output = convert(
      { space: "srgb", coords: [0.2, 0.4, 0.6], alpha: a },
      "oklch",
    );
    expect(output.alpha).toBe(a);
  });

  test("alpha is not validated or clamped", () => {
    const output = convert(
      { space: "srgb", coords: [0.2, 0.4, 0.6], alpha: 7 },
      "lab",
    );
    expect(output.alpha).toBe(7);
  });

  test("null in the output only comes from a powerless polar hue", () => {
    for (const fixture of conversionFixtures) {
      for (const target of FIXTURE_SPACES) {
        if (target === fixture.space) continue;
        const coords = convert(recordOf(fixture), target).coords;
        coords.forEach((channel, i) => {
          if (channel !== null) return;
          expect(colorSpaces[target].channels[i]).toBe("h");
        });
      }
    }
  });
});

describe("output record", () => {
  test("is a new object with a new coords array", () => {
    const input = frozen({
      space: "srgb",
      coords: [0.2, 0.4, 0.6],
      alpha: 1,
    });
    const output = convert(input, "srgb-linear");
    expect(output).not.toBe(input);
    expect(output.coords).not.toBe(input.coords);
    expect(input.coords).toEqual([0.2, 0.4, 0.6]);
  });

  test("routes through the common ancestor, not always the hub", () => {
    // lab -> lch is a single fromBase step: L must come through exactly.
    const output = convert(
      { space: "lab", coords: [42.123456789, 10, -20], alpha: 1 },
      "lch",
    );
    expect(output.coords[0]).toBe(42.123456789);
  });

  test("routes between siblings with a shared base (hsl -> hwb)", () => {
    const output = convert(
      { space: "hsl", coords: [120, 100, 50], alpha: 1 },
      "hwb",
    );
    expectCoordsClose("hwb", output.coords, [120, 0, 0], 1e-12);
  });
});

describe("errors", () => {
  test("unknown target space throws TypeError", () => {
    const input: ColorRecord = { space: "srgb", coords: [0, 0, 0], alpha: 1 };
    expect(() => convert(input, "nope" as ColorSpaceId)).toThrow(TypeError);
    expect(() => convert(input, "toString" as ColorSpaceId)).toThrow(TypeError);
  });

  test("unknown source space throws TypeError", () => {
    const input = {
      space: "xyz",
      coords: [0, 0, 0],
      alpha: 1,
    } as unknown as ColorRecord;
    expect(() => convert(input, "srgb")).toThrow(TypeError);
  });

  test("unknown space that equals the target still throws TypeError", () => {
    const input = {
      space: "nope",
      coords: [0, 0, 0],
      alpha: 1,
    } as unknown as ColorRecord;
    expect(() => convert(input, "nope" as ColorSpaceId)).toThrow(TypeError);
  });

  test("an overflowing result throws RangeError naming the spaces", () => {
    // oklab toBase cubes LMS: (1e300)^3 overflows to Infinity, and the next
    // matrix row gives Infinity - Infinity = NaN.
    const input = frozen({ space: "oklab", coords: [1e300, 0, 0], alpha: 1 });
    expect(() => convert(input, "xyz-d65")).toThrow(RangeError);
    expect(() => convert(input, "xyz-d65")).toThrow(/oklab.*xyz-d65/);
    expect(input.coords).toEqual([1e300, 0, 0]);
  });

  test("lab with a huge L overflows on the way to srgb", () => {
    const input: ColorRecord = {
      space: "lab",
      coords: [1e200, 0, 0],
      alpha: 1,
    };
    expect(() => convert(input, "srgb")).toThrow(RangeError);
  });

  test("a non-finite input coord throws RangeError", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const input: ColorRecord = {
        space: "srgb",
        coords: [bad, 0, 0],
        alpha: 1,
      };
      expect(() => convert(input, "oklab")).toThrow(RangeError);
    }
  });

  describe("xyz-d65 [1e300, 0, 0]", () => {
    const input: ColorRecord = {
      space: "xyz-d65",
      coords: [1e300, 0, 0],
      alpha: 1,
    };

    test("-> lch throws RangeError: C = sqrt(a^2 + b^2) overflows", () => {
      // lab b is ~1.7e301 here (labF's linear branch for negative z), so
      // b ** 2 is Infinity. A finite lab still overflows in lch.
      expect(() => convert(input, "lch")).toThrow(RangeError);
      expect(() => convert(input, "lch")).toThrow(/xyz-d65 to lch/);
    });

    // The plan names this input -> oklab as its overflow example, but oklab
    // only takes cube roots on the way down, so the result (~1e100) is
    // finite. Pinned so the RangeError tests above are known to use inputs
    // that really overflow, and so a change in that behavior is noticed.
    test.each(ids.filter((id) => id !== "lch"))("-> %s is finite", (id) => {
      for (const channel of convert(input, id).coords) {
        expect(channel === null || Number.isFinite(channel)).toBe(true);
      }
    });
  });
});

describe("route", () => {
  test("is worked out once per pair of spaces and then reused", () => {
    for (const from of ids) {
      for (const to of ids) {
        const steps = route(getColorSpace(from), getColorSpace(to));
        expect(route(getColorSpace(from), getColorSpace(to))).toBe(steps);
      }
    }
  });

  test("goes through the nearest shared base", () => {
    const steps = route(getColorSpace("oklch"), getColorSpace("display-p3"));
    expect(steps.map((step) => step.resultSpace)).toEqual([
      "oklab",
      "xyz-d65",
      "display-p3-linear",
      "display-p3",
    ]);
    expect(route(getColorSpace("lab"), getColorSpace("lch"))).toHaveLength(1);
  });
});
