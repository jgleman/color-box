import { describe, expect, test } from "vitest";
import { conversionFixtures } from "../spaces/__fixtures__/conversions.js";
import type { Channel, ChannelTuple } from "../spaces/ColorSpace.js";
import { type ColorSpaceId, colorSpaces } from "../spaces/index.js";
import { gamutFixtures } from "./__fixtures__/gamut.js";
import type { ColorRecord } from "./ColorRecord.js";
import { convert, noneAsZero } from "./convert.js";
import { inGamut } from "./gamut.js";
import { parseColor } from "./parse/parseColor.js";
import { hexString, hslString, rgbString, serialize } from "./serialize.js";

/** Approach, "Serialisation": the numerical round-trip guarantee. */
const NUMERICAL_TOLERANCE = 1e-9;
const BYTE_MAX = 255;
/** Gamut fixtures (colorjs) match our toGamut within this (task 8). */
const GAMUT_FIXTURE_TOLERANCE = 1e-4;
/**
 * Precisions the textual fixed point is checked on the fixtures at, besides
 * the default. Only the default is guaranteed: random srgb colors can drift
 * in the last digit at about 14-16 decimals (parser `/ 255` step).
 */
const FIXED_POINT_PRECISIONS = [
  0,
  1,
  2,
  5,
  8,
  10,
  13,
  14,
  17,
  Infinity,
] as const;
const ALPHAS: readonly Channel[] = [1, 0.25, null];

const ids = Object.keys(colorSpaces) as ColorSpaceId[];

/** Deep-frozen record: any mutation of the input would throw. */
function record(
  space: ColorSpaceId,
  coords: ChannelTuple,
  alpha: Channel = 1,
): ColorRecord {
  return Object.freeze({
    space,
    coords: Object.freeze([...coords]) as unknown as ChannelTuple,
    alpha,
  });
}

function parsed(text: string): ColorRecord {
  const result = parseColor(text);
  if (result === null) throw new Error(`Does not parse: ${text}`);
  return result;
}

/** Largest per-channel difference of two colors compared in xyz-d65. */
function xyzDistance(a: ColorRecord, b: ColorRecord): number {
  const first = noneAsZero(convert(a, "xyz-d65").coords);
  const second = noneAsZero(convert(b, "xyz-d65").coords);
  return Math.max(...first.map((c, i) => Math.abs(c - second[i])));
}

/** Which channels (then alpha) are `none`. */
function nonePattern(color: ColorRecord): boolean[] {
  return [...color.coords, color.alpha].map((c) => c === null);
}

/**
 * How far past a clamp bound a value may be and still count as on it. The
 * fixtures are either float noise past a bound (~1e-16, e.g. white in
 * oklch) or far outside (>= 0.003), so any value in between classifies
 * them the same; the serialiser's own tolerance is far below this.
 */
const CLAMP_NOISE = 1e-9;

/**
 * The spec's parse-time clamps (§5.1, §7, §9.3, §9.4), restated here
 * independently of the serialiser: a color with a value outside one of
 * them cannot be written in its own function, so it must fall back to
 * `color(xyz-d65 …)`. srgb is not listed: out-of-range srgb uses
 * `color(srgb …)`, which does not clamp.
 */
function isOutsideParseClamps({ space, coords }: ColorRecord): boolean {
  const [first, second] = coords;
  const lightnessMax = { lab: 100, lch: 100, oklab: 1, oklch: 1 } as const;
  if (space in lightnessMax && first !== null) {
    const max = lightnessMax[space as keyof typeof lightnessMax];
    if (first < -CLAMP_NOISE || first > max + CLAMP_NOISE) return true;
  }
  const isNonNegative = space === "lch" || space === "oklch" || space === "hsl";
  return isNonNegative && second !== null && second < -CLAMP_NOISE;
}

/**
 * hsl and hwb are read as sRGB-only by browsers, so one whose srgb value is
 * outside [0, 1] must be written as `color(srgb …)`. Restated independently
 * of the serialiser, with the same noise allowance as above.
 */
function isOutsideBrowserSrgb(color: ColorRecord): boolean {
  if (color.space !== "hsl" && color.space !== "hwb") return false;
  return convert(color, "srgb").coords.some(
    (c) => c !== null && (c < -CLAMP_NOISE || c > 1 + CLAMP_NOISE),
  );
}

/** Every fixture converted into every space, with a readable label. */
function fixtureColors(): { label: string; color: ColorRecord }[] {
  const colors: { label: string; color: ColorRecord }[] = [];
  for (const fixture of conversionFixtures) {
    const input = record(fixture.space, fixture.coords);
    for (const space of ids) {
      colors.push({
        label: `${fixture.name} in ${space}`,
        color: convert(input, space),
      });
    }
  }
  return colors;
}

describe("golden strings", () => {
  test.each<[ColorSpaceId, ChannelTuple, string]>([
    ["srgb", [1, 0.5, 0], "rgb(255 127.5 0)"],
    ["srgb-linear", [0.2, 0.4, 0.6], "color(srgb-linear 0.2 0.4 0.6)"],
    ["display-p3", [1, 0, 0.25], "color(display-p3 1 0 0.25)"],
    [
      "display-p3-linear",
      [0.5, 0.25, 0],
      "color(display-p3-linear 0.5 0.25 0)",
    ],
    ["a98-rgb", [0.1, 0.2, 0.3], "color(a98-rgb 0.1 0.2 0.3)"],
    ["prophoto-rgb", [0.4, 0.5, 0.6], "color(prophoto-rgb 0.4 0.5 0.6)"],
    ["rec2020", [0.7, 0.8, 0.9], "color(rec2020 0.7 0.8 0.9)"],
    ["xyz-d65", [0.25, 0.5, 0.75], "color(xyz-d65 0.25 0.5 0.75)"],
    ["xyz-d50", [0.3, 0.2, 0.1], "color(xyz-d50 0.3 0.2 0.1)"],
    ["lab", [50, 20, -30], "lab(50 20 -30)"],
    ["lch", [50, 30, 270], "lch(50 30 270)"],
    ["oklab", [0.5, 0.1, -0.1], "oklab(0.5 0.1 -0.1)"],
    ["oklch", [0.7, 0.1, 200], "oklch(0.7 0.1 200)"],
    ["hsl", [210, 50, 40], "hsl(210 50% 40%)"],
    ["hwb", [90, 20, 30], "hwb(90 20% 30%)"],
  ])("one per space: %s %j -> %s", (space, coords, expected) => {
    expect(serialize(record(space, coords))).toBe(expected);
  });

  test("rounds to 5 decimal places by default, trailing zeros stripped", () => {
    expect(serialize(record("oklch", [0.123456789, 0.1, 1 / 3]))).toBe(
      "oklch(0.12346 0.1 0.33333)",
    );
    expect(serialize(record("lab", [50.000004, 0.10000001, -2]))).toBe(
      "lab(50 0.1 -2)",
    );
  });

  test("rgb() channels are rounded on the 0-255 scale", () => {
    expect(serialize(record("srgb", [1 / 3, 2 / 3, 0.123456789]))).toBe(
      "rgb(85 170 31.48148)",
    );
  });

  test("none channels and none alpha", () => {
    expect(serialize(record("oklch", [0.5, null, null], null))).toBe(
      "oklch(0.5 none none / none)",
    );
    expect(serialize(record("srgb", [null, 0, 1]))).toBe("rgb(none 0 255)");
    expect(serialize(record("hsl", [null, 0, 50]))).toBe("hsl(none 0% 50%)");
    expect(serialize(record("display-p3", [null, null, null], null))).toBe(
      "color(display-p3 none none none / none)",
    );
  });

  test("alpha is written after a slash, and omitted when it rounds to 1", () => {
    expect(serialize(record("srgb", [1, 0, 0], 0.5))).toBe(
      "rgb(255 0 0 / 0.5)",
    );
    expect(serialize(record("lab", [50, 0, 0], 0))).toBe("lab(50 0 0 / 0)");
    expect(serialize(record("srgb", [1, 0, 0], 0.123456))).toBe(
      "rgb(255 0 0 / 0.12346)",
    );
    expect(serialize(record("srgb", [1, 0, 0], 1))).toBe("rgb(255 0 0)");
    expect(serialize(record("srgb", [1, 0, 0], 0.999999))).toBe("rgb(255 0 0)");
    expect(serialize(record("srgb", [1, 0, 0], 0.999994))).toBe(
      "rgb(255 0 0 / 0.99999)",
    );
  });

  test("srgb outside [0, 1] after rounding -> color(srgb …)", () => {
    expect(serialize(record("srgb", [1.5, 1.2, 1.1]))).toBe(
      "color(srgb 1.5 1.2 1.1)",
    );
    expect(serialize(record("srgb", [-0.1, 0, 0.5]))).toBe(
      "color(srgb -0.1 0 0.5)",
    );
    expect(serialize(record("srgb", [1.00001, 0, 0]))).toBe(
      "color(srgb 1.00001 0 0)",
    );
    expect(serialize(record("srgb", [1, 0, 0], 0.5))).toBe(
      "rgb(255 0 0 / 0.5)",
    );
    expect(serialize(record("srgb", [2, -2, 0], null))).toBe(
      "color(srgb 2 -2 0 / none)",
    );
  });

  test("srgb that rounds into [0, 1] stays rgb(), clamped to 0-255", () => {
    // 1.000001 prints as 1 in color(srgb), so rgb() is used; at the finer
    // 0-255 scale it would be 255.00026, which the parser would clamp.
    expect(serialize(record("srgb", [1.000001, -0.000001, 0]))).toBe(
      "rgb(255 0 0)",
    );
  });

  test("white via oklch (float noise) -> rgb(255 255 255)", () => {
    const white = record("srgb", [1, 1, 1]);
    const back = convert(convert(white, "oklch"), "srgb");
    // The noise is real: the round trip does not land exactly on 1.
    expect(back.coords).not.toEqual([1, 1, 1]);
    expect(serialize(back)).toBe("rgb(255 255 255)");
    expect(serialize(convert(white, "oklch"), { space: "srgb" })).toBe(
      "rgb(255 255 255)",
    );
  });

  test("-0 is written as 0", () => {
    expect(serialize(record("srgb", [-0, 0, 0]))).toBe("rgb(0 0 0)");
    expect(serialize(record("oklab", [0.5, -0, -0.000001]))).toBe(
      "oklab(0.5 0 0)",
    );
    expect(serialize(record("lab", [50, -0, 0]), { precision: Infinity })).toBe(
      "lab(50 0 0)",
    );
    expect(serialize(record("lab", [50, -1e-9, 0]), { precision: 2 })).toBe(
      "lab(50 0 0)",
    );
  });

  test("hues are written as stored, not normalised", () => {
    expect(serialize(record("hsl", [-720, 50, 50]))).toBe("hsl(-720 50% 50%)");
    expect(serialize(record("oklch", [0.5, 0.1, 400]))).toBe(
      "oklch(0.5 0.1 400)",
    );
  });

  test("values without a parse-time clamp are written as they are", () => {
    // hsl L and hwb W/B are not clamped on parse. Colors with one outside
    // srgb are still written as color(srgb …), so only srgb-inside values
    // show it here.
    expect(serialize(record("hsl", [0, 50, 100]))).toBe("hsl(0 50% 100%)");
    expect(serialize(record("hsl", [0, 50, 0]))).toBe("hsl(0 50% 0%)");
    expect(serialize(record("hwb", [0, 50, 50]))).toBe("hwb(0 50% 50%)");
    expect(serialize(record("lab", [50, 200, -300]))).toBe("lab(50 200 -300)");
    expect(serialize(record("oklab", [0.5, 1, -1]))).toBe("oklab(0.5 1 -1)");
    expect(serialize(record("display-p3", [1.2, -0.1, 0]))).toBe(
      "color(display-p3 1.2 -0.1 0)",
    );
  });

  test("values on a clamp bound, or rounding onto it, keep their space", () => {
    expect(serialize(record("lab", [100, 0, 0]))).toBe("lab(100 0 0)");
    expect(serialize(record("lab", [100.000001, 0, 0]))).toBe("lab(100 0 0)");
    expect(serialize(record("lch", [0, 0, 0]))).toBe("lch(0 0 0)");
    expect(serialize(record("lch", [-0.000001, -0.000001, 0]))).toBe(
      "lch(0 0 0)",
    );
    expect(serialize(record("oklch", [1, 0, 0]))).toBe("oklch(1 0 0)");
    expect(serialize(record("oklab", [0, 0, 0]))).toBe("oklab(0 0 0)");
    expect(serialize(record("hsl", [0, 0, 50]))).toBe("hsl(0 0% 50%)");
  });

  test("lab L > 100 -> color(xyz-d65 …)", () => {
    // xyz-d65 [1, 1, 1] has lab L 100.115 (spec §11.1 example).
    const xyz = record("xyz-d65", [1, 1, 1]);
    expect(serialize(convert(xyz, "lab"))).toBe("color(xyz-d65 1 1 1)");
    expect(serialize(convert(xyz, "lch"))).toBe("color(xyz-d65 1 1 1)");
    expect(serialize(record("lab", [100.5, 0, 0]))).toBe(
      "color(xyz-d65 0.9628 1.01299 1.1032)",
    );
  });

  test("oklch C < 0 -> color(xyz-d65 …)", () => {
    const negative = record("oklch", [0.5, -0.1, 30]);
    expect(serialize(negative)).toBe("color(xyz-d65 0.09322 0.13232 0.23362)");
    // The same color, written with |C| at hue + 180.
    expect(
      serialize(record("oklch", [0.5, 0.1, 210]), { space: "xyz-d65" }),
    ).toBe(serialize(negative));
  });

  test("every other parse-clamped channel -> color(xyz-d65 …)", () => {
    const fallsBack = (color: ColorRecord) =>
      serialize(color).startsWith("color(xyz-d65 ");
    expect(fallsBack(record("lab", [-0.00001, 0, 0]))).toBe(true);
    expect(fallsBack(record("lch", [100.00001, 10, 0]))).toBe(true);
    expect(fallsBack(record("lch", [50, -0.00001, 0]))).toBe(true);
    expect(fallsBack(record("oklab", [1.00001, 0, 0]))).toBe(true);
    expect(fallsBack(record("oklab", [-0.00001, 0, 0]))).toBe(true);
    expect(fallsBack(record("oklch", [-0.00001, 0.1, 0]))).toBe(true);
    expect(serialize(record("hsl", [0, -10, 50]))).toBe(
      "color(xyz-d65 0.21203 0.24358 0.28493)",
    );
  });

  test("oklch [1.2, 0.3, none] falls back: space and none are lost", () => {
    const color = record("oklch", [1.2, 0.3, null], null);
    const text = serialize(color);
    expect(text).toBe("color(xyz-d65 2.37949 1.56497 1.71485 / none)");
    const back = parsed(text);
    expect(back.space).toBe("xyz-d65");
    expect(back.coords.every((c) => c !== null)).toBe(true);
    // Alpha `none` survives: alpha has no clamp problem.
    expect(back.alpha).toBeNull();
  });

  test("space option converts first", () => {
    const red = record("srgb", [1, 0, 0]);
    expect(serialize(red, { space: "oklch" })).toBe(
      "oklch(0.62796 0.25768 29.23388)",
    );
    expect(serialize(red, { space: "srgb" })).toBe("rgb(255 0 0)");
    expect(serialize(red, { space: "hsl" })).toBe("hsl(0 100% 50%)");
    expect(() =>
      serialize(red, { space: "nope" as unknown as ColorSpaceId }),
    ).toThrow(TypeError);
  });

  test("unknown record space -> TypeError", () => {
    const bogus = { space: "nope", coords: [0, 0, 0], alpha: 1 };
    expect(() => serialize(bogus as unknown as ColorRecord)).toThrow(TypeError);
  });
});

describe("hsl and hwb outside srgb -> color(srgb …)", () => {
  // Browsers treat hsl() and hwb() as sRGB-only, so they would clamp these.
  const p3Red = record("display-p3", [1, 0, 0]);

  test.each(["hsl", "hwb"] as const)("display-p3 red in %s", (space) => {
    const color = convert(p3Red, space);
    const text = serialize(color);
    expect(text.startsWith("color(srgb ")).toBe(true);
    expect(
      xyzDistance(color, parsed(serialize(color, { precision: Infinity }))),
    ).toBeLessThan(NUMERICAL_TOLERANCE);
    expect(serialize(parsed(text))).toBe(text);
  });

  test("the space option applies the same rule", () => {
    expect(serialize(p3Red, { space: "hsl" }).startsWith("color(srgb ")).toBe(
      true,
    );
    expect(serialize(p3Red, { space: "hwb" }).startsWith("color(srgb ")).toBe(
      true,
    );
  });

  test("explicit out-of-srgb hsl and hwb values", () => {
    const outside = [
      record("hsl", [0, 150, 50]),
      record("hsl", [0, 50, 120]),
      record("hwb", [0, 120, -10]),
      record("hwb", [0, -20, 30]),
    ];
    for (const color of outside) {
      expect(serialize(color).startsWith("color(srgb ")).toBe(true);
    }
  });

  test("alpha is kept", () => {
    expect(serialize({ ...convert(p3Red, "hsl"), alpha: 0.5 })).toMatch(
      /^color\(srgb [^/]+ \/ 0\.5\)$/,
    );
  });

  test("none channels are lost on the fallback", () => {
    const text = serialize(record("hsl", [null, 150, 50]));
    expect(text.startsWith("color(srgb ")).toBe(true);
    expect(text).not.toContain("none");
  });

  test("in-gamut hsl and hwb keep their function and none", () => {
    expect(serialize(record("hsl", [210, 50, 40]))).toBe("hsl(210 50% 40%)");
    expect(serialize(record("hwb", [90, 20, 30]))).toBe("hwb(90 20% 30%)");
    expect(serialize(record("hsl", [0, 100, 50]))).toBe("hsl(0 100% 50%)");
    expect(serialize(record("hsl", [null, 0, 50]))).toBe("hsl(none 0% 50%)");
    expect(serialize(record("hsl", [null, 0, 100]))).toBe("hsl(none 0% 100%)");
    expect(serialize(record("hwb", [null, 100, 0]))).toBe("hwb(none 100% 0%)");
    expect(serialize(record("hwb", [0, 0, 0]))).toBe("hwb(0 0% 0%)");
    expect(serialize(record("hsl", [120, 100, 0]))).toBe("hsl(120 100% 0%)");
  });

  test("float noise around 1 in srgb is not outside srgb", () => {
    const white = convert(record("oklch", [1, 0, 0]), "hsl");
    expect(serialize(white)).toBe("hsl(none 0% 100%)");
    expect(
      serialize(convert(record("srgb", [1, 1, 1]), "oklch"), {
        space: "hsl",
      }),
    ).toBe("hsl(none 0% 100%)");
  });
});

describe("precision", () => {
  test("Infinity writes shortest round-trip numbers", () => {
    expect(
      serialize(record("oklch", [0.123456789012345, 0.1, 1 / 3]), {
        precision: Infinity,
      }),
    ).toBe("oklch(0.123456789012345 0.1 0.3333333333333333)");
    expect(
      serialize(record("srgb", [0.5, 0.25, 1]), { precision: Infinity }),
    ).toBe("rgb(127.5 63.75 255)");
    expect(
      serialize(record("srgb", [1.5, 0.25, 1]), { precision: Infinity }),
    ).toBe("color(srgb 1.5 0.25 1)");
  });

  test("Infinity can write exponents, and the parser reads them back", () => {
    const tiny = record("xyz-d65", [1e-7, -2.5e-20, 0.5]);
    const tinyText = serialize(tiny, { precision: Infinity });
    expect(tinyText).toBe("color(xyz-d65 1e-7 -2.5e-20 0.5)");
    expect(parsed(tinyText).coords).toEqual([1e-7, -2.5e-20, 0.5]);

    const huge = record("xyz-d65", [1.5e25, 1e21, 0]);
    const hugeText = serialize(huge, { precision: Infinity });
    expect(hugeText).toBe("color(xyz-d65 1.5e+25 1e+21 0)");
    expect(parsed(hugeText).coords).toEqual([1.5e25, 1e21, 0]);
  });

  test("finite precision never writes an exponent", () => {
    const huge = record("xyz-d65", [1.5e25, -1e21, 1e-7]);
    expect(serialize(huge)).toBe(
      "color(xyz-d65 15000000000000000000000000 -1000000000000000000000 0)",
    );
    expect(parsed(serialize(huge)).coords).toEqual([1.5e25, -1e21, 0]);
    expect(serialize(huge, { precision: 7 })).toBe(
      "color(xyz-d65 15000000000000000000000000 -1000000000000000000000 " +
        "0.0000001)",
    );
    expect(serialize(record("xyz-d65", [1e300, 0, 0]))).toMatch(
      /^color\(xyz-d65 1(0{300}) 0 0\)$/,
    );
  });

  test("0 rounds to integers; 100 is accepted", () => {
    expect(
      serialize(record("lab", [50.4, 20.6, -30.2]), { precision: 0 }),
    ).toBe("lab(50 21 -30)");
    const text = serialize(record("oklab", [0.1, 0, 0]), { precision: 100 });
    // toFixed(100) writes the double's exact decimal expansion.
    expect(text).toBe(
      "oklab(0.1000000000000000055511151231257827021181583404541015625 0 0)",
    );
    expect(parsed(text).coords[0]).toBe(0.1);
  });

  test.each([-1, 1.5, 101, Number.NaN, -Infinity])(
    "precision %s throws RangeError",
    (precision) => {
      expect(() => serialize(record("srgb", [1, 0, 0]), { precision })).toThrow(
        RangeError,
      );
    },
  );

  test("bad precision throws before any conversion", () => {
    // xyz-d65 [1e300, 0, 0] -> lch overflows (RangeError either way), so
    // use an unknown space to tell the two apart.
    expect(() =>
      serialize(record("srgb", [1, 0, 0]), {
        space: "nope" as unknown as ColorSpaceId,
        precision: -1,
      }),
    ).toThrow(RangeError);
  });

  test("non-number precision throws TypeError", () => {
    expect(() =>
      serialize(record("srgb", [1, 0, 0]), {
        precision: "5" as unknown as number,
      }),
    ).toThrow(TypeError);
  });

  test("non-finite channels and alpha outside [0, 1] throw RangeError", () => {
    expect(() => serialize(record("srgb", [Number.NaN, 0, 0]))).toThrow(
      RangeError,
    );
    expect(() => serialize(record("oklch", [0.5, 0.1, Infinity]))).toThrow(
      RangeError,
    );
    expect(() => serialize(record("srgb", [1, 0, 0], 1.5))).toThrow(RangeError);
    expect(() => serialize(record("srgb", [1, 0, 0], -0.1))).toThrow(
      RangeError,
    );
    expect(() => serialize(record("srgb", [1, 0, 0], Number.NaN))).toThrow(
      RangeError,
    );
  });
});

describe("hexString, rgbString, hslString", () => {
  test("hex is #rrggbb, lowercase, channels rounded to bytes", () => {
    expect(hexString(record("srgb", [1, 0.5, 0]))).toBe("#ff8000");
    expect(hexString(record("srgb", [0, 0, 0]))).toBe("#000000");
    expect(
      hexString(record("srgb", [0x33 / 255, 0x66 / 255, 0x99 / 255])),
    ).toBe("#336699");
    expect(hexString(record("srgb", [null, 1, null]))).toBe("#00ff00");
  });

  test("hex adds an alpha byte below 1; none alpha counts as 1", () => {
    expect(hexString(record("srgb", [1, 0, 0], 0.5))).toBe("#ff000080");
    expect(hexString(record("srgb", [1, 0, 0], 0))).toBe("#ff000000");
    expect(hexString(record("srgb", [1, 0, 0], null))).toBe("#ff0000");
    // Rounds to the byte ff: written as opaque, the shortest hex for it.
    expect(hexString(record("srgb", [1, 0, 0], 0.999))).toBe("#ff0000");
  });

  test("hex gamut-maps wide-gamut and out-of-range colors to srgb", () => {
    expect(hexString(record("display-p3", [1, 0, 0]))).toBe("#ff0b0c");
    for (const fixture of gamutFixtures) {
      const actual = hexString(record(fixture.space, fixture.coords));
      for (const [i, c] of fixture.toGamut.srgb.entries()) {
        // colorjs fixtures agree with toGamut within 1e-4, not exactly, so
        // a channel that close to a byte rounding tie (x.5) may round
        // either way (the hsl s 0.0009 gray, which colorjs nudges, does).
        const scaled = (c ?? 0) * BYTE_MAX;
        const slack = GAMUT_FIXTURE_TOLERANCE * BYTE_MAX;
        const byte = Number.parseInt(actual.slice(1 + 2 * i, 3 + 2 * i), 16);
        expect(byte, fixture.name).toBeGreaterThanOrEqual(
          Math.round(scaled - slack),
        );
        expect(byte, fixture.name).toBeLessThanOrEqual(
          Math.round(scaled + slack),
        );
      }
    }
  });

  test("rgbString is serialize() of the srgb gamut-mapped color", () => {
    expect(rgbString(record("srgb", [1, 0.5, 0]))).toBe("rgb(255 127.5 0)");
    expect(rgbString(record("display-p3", [1, 0, 0]))).toBe(
      "rgb(255 11.36523 11.71256)",
    );
    expect(rgbString(record("srgb", [1.5, 1.2, 1.1]))).toMatch(/^rgb\(/);
    expect(rgbString(record("srgb", [1, 0, 0], 0.5))).toBe(
      "rgb(255 0 0 / 0.5)",
    );
    expect(rgbString(record("srgb", [1, 0, 0], null))).toBe(
      "rgb(255 0 0 / none)",
    );
    // none channels map as 0.
    expect(rgbString(record("oklch", [0.5, 0.1, null]))).toBe(
      rgbString(record("oklch", [0.5, 0.1, 0])),
    );
  });

  test("hslString is serialize() of the hsl gamut-mapped color", () => {
    expect(hslString(record("srgb", [1, 0, 0]))).toBe("hsl(0 100% 50%)");
    expect(hslString(record("srgb", [0.5, 0.5, 0.5]))).toBe("hsl(none 0% 50%)");
    expect(hslString(record("hsl", [-720, 50, 40], 0.5))).toBe(
      "hsl(0 50% 40% / 0.5)",
    );
    expect(hslString(record("display-p3", [0, 1, 0]))).toMatch(
      /^hsl\([\d.]+ [\d.]+% [\d.]+%\)$/,
    );
  });

  test("the input is not modified (frozen records would throw)", () => {
    const color = record("display-p3", [1, 0, 0], 0.5);
    hexString(color);
    rgbString(color);
    hslString(color);
    serialize(color, { space: "oklch" });
    expect(color.coords).toEqual([1, 0, 0]);
  });
});

describe("textual fixed point over every fixture in every space", () => {
  const colors = fixtureColors();

  test("toString(parse(toString(c))) === toString(c), default precision", () => {
    const failures: string[] = [];
    for (const { label, color } of colors) {
      for (const alpha of ALPHAS) {
        const withAlpha = { ...color, alpha };
        const first = serialize(withAlpha);
        const second = serialize(parsed(first));
        if (first !== second) failures.push(`${label}: ${first} -> ${second}`);
      }
    }
    expect(failures).toEqual([]);
  });

  test.each(FIXED_POINT_PRECISIONS)("also at precision %s", (precision) => {
    const failures: string[] = [];
    for (const { label, color } of colors) {
      const first = serialize(color, { precision });
      const second = serialize(parsed(first), { precision });
      if (first !== second) failures.push(`${label}: ${first} -> ${second}`);
    }
    expect(failures).toEqual([]);
  });

  test("hue -720 is a fixed point", () => {
    const text = serialize(record("hsl", [-720, 50, 50]));
    expect(serialize(parsed(text))).toBe(text);
  });
});

describe("round trips at precision Infinity", () => {
  const colors = fixtureColors();

  test("numerical: every fixture in every space within 1e-9 in xyz-d65", () => {
    const failures: string[] = [];
    for (const { label, color } of colors) {
      const text = serialize(color, { precision: Infinity });
      const distance = xyzDistance(color, parsed(text));
      if (distance > NUMERICAL_TOLERANCE) {
        failures.push(`${label}: ${text} (${distance})`);
      }
    }
    expect(failures).toEqual([]);
  });

  test("representation: space and none kept unless a fallback applies", () => {
    const failures: string[] = [];
    const fellBack = new Set<string>();
    for (const { label, color } of colors) {
      for (const alpha of ALPHAS) {
        const withAlpha = { ...color, alpha };
        const text = serialize(withAlpha, { precision: Infinity });
        const back = parsed(text);
        if (isOutsideBrowserSrgb(withAlpha)) {
          if (!text.startsWith("color(srgb ")) failures.push(label);
          if (back.space !== "srgb") failures.push(`${label}: ${text}`);
          if (xyzDistance(withAlpha, back) > NUMERICAL_TOLERANCE) {
            failures.push(`${label}: ${text}`);
          }
          continue;
        }
        if (isOutsideParseClamps(withAlpha)) {
          fellBack.add(label);
          if (!text.startsWith("color(xyz-d65 ")) failures.push(label);
          continue;
        }
        const isSame =
          back.space === color.space &&
          nonePattern(back).join() === nonePattern(withAlpha).join() &&
          xyzDistance(withAlpha, back) <= NUMERICAL_TOLERANCE;
        if (!isSame) failures.push(`${label}: ${text}`);
      }
    }
    expect(failures).toEqual([]);
    // Guard: the fallback branch is exercised, but only by a few colors.
    expect(fellBack.size).toBeGreaterThan(0);
    expect(fellBack.size).toBeLessThan(colors.length / 20);
  });

  // Converted values only: a stored value the user wrote (oklch C -0.1 is
  // inside srgb) falls back by design. Conversion never yields C or s < 0,
  // and an srgb color has L within range, up to float noise.
  test("colors inside srgb never fall back once converted", () => {
    const failures: string[] = [];
    let checked = 0;
    for (const fixture of conversionFixtures) {
      const input = record(fixture.space, fixture.coords);
      if (!inGamut(input, "srgb")) continue;
      for (const space of ids) {
        if (space === fixture.space || space === "xyz-d65") continue;
        const text = serialize(convert(input, space), { precision: Infinity });
        checked++;
        if (text.startsWith("color(xyz-d65 ")) {
          failures.push(`${fixture.name} in ${space}: ${text}`);
        }
      }
    }
    expect(failures).toEqual([]);
    expect(checked).toBeGreaterThan(conversionFixtures.length * 5);
  });

  test("float noise past a clamp bound is not a fallback", () => {
    // srgb white converts to oklch L 1.0000000000000002.
    const white = convert(record("srgb", [1, 1, 1]), "oklch");
    expect(white.coords[0]).toBeGreaterThan(1);
    expect(serialize(white, { precision: Infinity })).toBe("oklch(1 0 none)");
  });
});
