import { describe, expect, test } from "vitest";
import { conversionFixtures } from "./__fixtures__/conversions.js";
import { a98Rgb } from "./a98Rgb.js";
import type { ChannelTuple, ColorSpace, NumericTuple } from "./ColorSpace.js";
import { displayP3 } from "./displayP3.js";
import { displayP3Linear } from "./displayP3Linear.js";
import { prophotoRgb } from "./prophotoRgb.js";
import { rec2020 } from "./rec2020.js";
import { linearToSrgb, srgbToLinear } from "./srgb.js";

const FIXTURE_TOLERANCE = 1e-6;
const ROUND_TRIP_TOLERANCE = 1e-12;
const MIRROR_TOLERANCE = 1e-15;

type WideGamutId =
  | "display-p3"
  | "display-p3-linear"
  | "a98-rgb"
  | "prophoto-rgb"
  | "rec2020";

interface Case {
  readonly space: ColorSpace<WideGamutId>;
  /** Fixture key of the space that `toBase` / `fromBase` converts with. */
  readonly baseKey: "xyz-d65" | "xyz-d50" | "display-p3-linear";
}

const cases: readonly Case[] = [
  { space: displayP3, baseKey: "display-p3-linear" },
  { space: displayP3Linear, baseKey: "xyz-d65" },
  { space: a98Rgb, baseKey: "xyz-d65" },
  { space: prophotoRgb, baseKey: "xyz-d50" },
  { space: rec2020, baseKey: "xyz-d65" },
];

const numeric = (coords: ChannelTuple): NumericTuple => [
  coords[0] ?? 0,
  coords[1] ?? 0,
  coords[2] ?? 0,
];

const negate = (coords: NumericTuple): NumericTuple => [
  -coords[0],
  -coords[1],
  -coords[2],
];

function expectClose(
  actual: readonly (number | null)[],
  expected: readonly (number | null)[],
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

describe("declarations", () => {
  test.each([
    ["display-p3", displayP3, "display-p3-linear"],
    ["display-p3-linear", displayP3Linear, "xyz-d65"],
    ["a98-rgb", a98Rgb, "xyz-d65"],
    ["prophoto-rgb", prophotoRgb, "xyz-d50"],
    ["rec2020", rec2020, "xyz-d65"],
  ] as const)("%s id, base, channels, ranges, gamut", (id, space, base) => {
    expect(space.id).toBe(id);
    expect(space.base).toBe(base);
    expect(space.channels).toEqual(["r", "g", "b"]);
    expect(space.ranges).toEqual([
      [0, 1],
      [0, 1],
      [0, 1],
    ]);
    expect(space.gamut).toBe("bounded");
  });
});

describe("fixtures", () => {
  test.each(cases)(
    "$space.id matches fixtures both directions",
    ({ space, baseKey }) => {
      for (const { expected } of conversionFixtures) {
        const own = expected[space.id];
        expectClose(
          space.fromBase(numeric(expected[baseKey])),
          own,
          FIXTURE_TOLERANCE,
        );
        expectClose(
          space.toBase(numeric(own)),
          expected[baseKey],
          FIXTURE_TOLERANCE,
        );
      }
    },
  );
});

describe("round trips", () => {
  const baseSamples: NumericTuple[] = [
    [0.9505, 1, 1.089],
    [0.2, 0.5, 0.8],
    [0.001, 0.002, 0.003],
    [-0.1, 0.3, 1.7],
  ];
  const encodedSamples: NumericTuple[] = [
    [0.2, 0.5, 0.8],
    [0.01, 0.02, 0.03],
    [-0.4, 1.3, 0.6],
  ];

  test.each(cases)(
    "$space.id base -> space -> base within 1e-12",
    ({ space }) => {
      for (const coords of baseSamples) {
        expectClose(
          space.toBase(numeric(space.fromBase(coords))),
          coords,
          ROUND_TRIP_TOLERANCE,
        );
      }
    },
  );

  test.each(cases)(
    "$space.id space -> base -> space within 1e-12",
    ({ space }) => {
      for (const coords of encodedSamples) {
        expectClose(
          space.fromBase(space.toBase(coords)),
          coords,
          ROUND_TRIP_TOLERANCE,
        );
      }
    },
  );

  // A zero channel comes back from the matrix as ~1e-17 linear noise, which
  // the 1/2.2 and 1/2.4 exponents amplify to ~1e-8 in encoded values. The
  // color is unchanged, so compare in the base space.
  test.each(cases)(
    "$space.id zero channels round-trip in base space",
    ({ space }) => {
      const samples: NumericTuple[] = [
        [0, 0.5, 1],
        [0, 0, 0.7],
      ];
      for (const coords of samples) {
        const base = space.toBase(coords);
        expectClose(
          space.toBase(numeric(space.fromBase(base))),
          base,
          ROUND_TRIP_TOLERANCE,
        );
      }
    },
  );
});

describe("negative values mirror through the transfer function", () => {
  const samples: NumericTuple[] = [
    [0.5, 0.2, 0.9],
    // Inside prophoto-rgb's linear segment (encoded below 16/512).
    [0.01, 0.02, 0.03],
    [0.0001, 0.2, 1.5],
  ];

  test.each(cases)("$space.id toBase(-x) equals -toBase(x)", ({ space }) => {
    for (const coords of samples) {
      expectClose(
        space.toBase(negate(coords)),
        negate(space.toBase(coords)),
        MIRROR_TOLERANCE,
      );
    }
  });

  test.each(cases)(
    "$space.id fromBase(-x) equals -fromBase(x)",
    ({ space }) => {
      for (const coords of samples) {
        expectClose(
          space.fromBase(negate(coords)),
          negate(numeric(space.fromBase(coords))),
          MIRROR_TOLERANCE,
        );
      }
    },
  );
});

describe("display-p3-linear", () => {
  const samples: NumericTuple[] = [
    [0.2, 0.5, 0.8],
    [0.02, 0.5, 1],
    [-0.3, 1.2, 0.04],
  ];

  test("display-p3 toBase is the sRGB transfer, with no matrix", () => {
    for (const coords of samples) {
      expect(displayP3.toBase(coords)).toEqual(coords.map(srgbToLinear));
      expect(displayP3.fromBase(coords)).toEqual(coords.map(linearToSrgb));
    }
  });

  test("equals linearised display-p3 through to xyz-d65", () => {
    for (const coords of samples) {
      const linear = numeric(displayP3.toBase(coords));
      expect(displayP3Linear.toBase(linear)).toEqual(
        displayP3Linear.toBase(
          coords.map(srgbToLinear) as [number, number, number],
        ),
      );
    }
  });

  test("fixtures: display-p3-linear is display-p3 linearised", () => {
    for (const { expected } of conversionFixtures) {
      expectClose(
        numeric(expected["display-p3"]).map(srgbToLinear),
        expected["display-p3-linear"],
        FIXTURE_TOLERANCE,
      );
    }
  });
});
