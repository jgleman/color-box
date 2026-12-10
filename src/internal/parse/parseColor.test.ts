import { describe, expect, test } from "vitest";
import type { Channel } from "../../spaces/ColorSpace.js";
import {
  type ColorSpaceId,
  colorSpaces,
  isColorSpaceId,
} from "../../spaces/index.js";
import type { ColorRecord } from "../ColorRecord.js";
import { convert } from "../convert.js";
import {
  type WptValidCase,
  wptInvalidCases,
  wptValidCases,
} from "./__fixtures__/wpt.js";
import { parseColor } from "./parseColor.js";

/** WPT's legacy output rounds each channel to an integer 0-255. */
const RGB_8BIT_MAX = 255;
const RGB_ROUNDING_TOLERANCE = 0.5;
/**
 * Exact halves (hwb(320deg 30% 40%) has blue 127.5, printed as 128) land on
 * the rounding boundary; this absorbs float noise on that boundary only.
 */
const BOUNDARY_NOISE = 1e-9;
/** Modern serialisations (coords) are compared this closely. */
const COORDS_TOLERANCE = 1e-6;
const EXACT_TOLERANCE = 1e-12;
const DEGREES_PER_TURN = 360;

/** Fixed so every run tests the same strings; any 32-bit value works. */
const FUZZ_SEED = 0x20261210;
const FUZZ_COUNT = 10_000;
const MAX_MUTATIONS = 3;
const MAX_RANDOM_LENGTH = 40;
/**
 * Floor on how many fuzz strings must parse, so a fuzz that only ever hits
 * the `null` paths fails loudly. The fixed seed gives about 3% (most
 * mutations break the string); 1% leaves room for fixture changes.
 */
const MIN_VALID_FRACTION = 0.01;
/** Characters the grammar cares about, so mutations hit real code paths. */
const FUZZ_ALPHABET = "0123456789.+-eE%#/,() \t\nnoe degradturn abcdefxyz";

/** Hue channels are angles: WPT prints 380deg as 20. */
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

function expectChannel(actual: Channel, expected: Channel, label: string) {
  if (expected === null) {
    expect(actual, label).toBeNull();
    return;
  }
  expect(actual, label).toBeTypeOf("number");
  expect(Math.abs((actual as number) - expected), label).toBeLessThan(
    COORDS_TOLERANCE,
  );
}

function expectWptMatch(record: ColorRecord, wpt: WptValidCase): void {
  const { expected } = wpt;
  if (expected.kind === "rgb") {
    expect(record.coords, "no none channels").not.toContain(null);
    const srgb = convert(record, "srgb");
    expected.rgb.forEach((value, i) => {
      const channel = (srgb.coords[i] as number) * RGB_8BIT_MAX;
      expect(
        Math.abs(channel - value),
        `channel ${i}: ${channel} vs ${value}`,
      ).toBeLessThanOrEqual(RGB_ROUNDING_TOLERANCE + BOUNDARY_NOISE);
    });
    expectChannel(record.alpha, expected.alpha, "alpha");
    return;
  }

  expect(record.space).toBe(expected.space);
  const tolerance = wpt.tolerance ?? COORDS_TOLERANCE;
  expected.coords.forEach((value, i) => {
    const channel = record.coords[i] as Channel;
    if (value === null) {
      expect(channel, `channel ${i}`).toBeNull();
      return;
    }
    expect(channel, `channel ${i}`).toBeTypeOf("number");
    expect(
      channelDistance(record.space, i, channel as number, value),
      `channel ${i}: ${channel} vs ${value}`,
    ).toBeLessThan(tolerance);
  });
  expectChannel(record.alpha, expected.alpha, "alpha");
}

/** Parses and fails the test (instead of returning null) on invalid input. */
function parsed(input: string): ColorRecord {
  const record = parseColor(input);
  if (record === null) throw new Error(`${JSON.stringify(input)} is invalid`);
  return record;
}

describe("WPT valid cases", () => {
  test.each(wptValidCases.map((wpt) => [wpt.file, wpt.input, wpt] as const))(
    "%s: %s",
    (_file, input, wpt) => {
      expectWptMatch(parsed(input), wpt);
    },
  );
});

describe("WPT invalid cases", () => {
  test.each(wptInvalidCases.map((wpt) => [wpt.file, wpt.input] as const))(
    "%s: %j",
    (_file, input) => {
      expect(parseColor(input)).toBeNull();
    },
  );
});

describe("hex", () => {
  test.each([
    ["#f00", [1, 0, 0], 1],
    ["#F00", [1, 0, 0], 1],
    ["#0f08", [0, 1, 0], 0x88 / 255],
    ["#336699", [0x33 / 255, 0x66 / 255, 0x99 / 255], 1],
    ["#33669900", [0x33 / 255, 0x66 / 255, 0x99 / 255], 0],
    ["#ABCDEF80", [0xab / 255, 0xcd / 255, 0xef / 255], 0x80 / 255],
  ])("%s", (input, coords, alpha) => {
    expect(parseColor(input)).toEqual({ space: "srgb", coords, alpha });
  });

  test.each([
    "336699",
    "#",
    "#12345",
    "#1234567",
    "# fff",
    "#fff ff",
    "##fff",
    "#ggg",
    "#١٢٣",
  ])("rejects %j", (input) => {
    expect(parseColor(input)).toBeNull();
  });
});

describe("named colors", () => {
  test("are ASCII case-insensitive", () => {
    expect(parseColor("ReBeCcApUrPlE")).toEqual({
      space: "srgb",
      coords: [0x66 / 255, 0x33 / 255, 0x99 / 255],
      alpha: 1,
    });
  });

  test("transparent is transparent black", () => {
    expect(parseColor("TRANSPARENT")).toEqual({
      space: "srgb",
      coords: [0, 0, 0],
      alpha: 0,
    });
  });

  test.each([
    "constructor",
    "__proto__",
    "toString",
    "hasOwnProperty",
    "red red",
    "red-",
    "Kaki",
    "currentcolor",
    "canvastext",
  ])("rejects %j", (input) => {
    expect(parseColor(input)).toBeNull();
  });
});

describe("surrounding text", () => {
  test.each([
    ["  red  "],
    ["\t\n\r\fred\n"],
    [" rgb(255 0 0) "],
    ["RGB(255 0 0)"],
    ["Rgba(255 0 0)"],
  ])("accepts %j", (input) => {
    expect(parsed(input)).toEqual({
      space: "srgb",
      coords: [1, 0, 0],
      alpha: 1,
    });
  });

  test.each([
    "",
    "   ",
    " red",
    "red　",
    "rgb(255/**/ 0 0)",
    "rgb(1.2.3 0)",
    "rgb(255 0 0)junk",
    "rgb(255 0 0) junk",
    "rgb (255 0 0)",
    "rgb(255 0 0",
    "rgb(255 0 0))",
    "rgb((255 0 0)",
    "rgb(255 0 \\30)",
    "rgb(255 0 0);",
    "srgb(1 0 0)",
    "rgbx(255 0 0)",
  ])("rejects %j", (input) => {
    expect(parseColor(input)).toBeNull();
  });
});

describe("rgb()", () => {
  test("stores numbers on the 0-1 scale", () => {
    expect(parsed("rgb(128 64 255)").coords).toEqual([128 / 255, 64 / 255, 1]);
  });

  test("mixes numbers and percentages in modern syntax", () => {
    expect(parsed("rgb(100% 0 0)").coords).toEqual([1, 0, 0]);
    expect(parsed("rgb(50% 51 none)").coords).toEqual([0.5, 0.2, null]);
  });

  test("legacy syntax needs all numbers or all percentages", () => {
    expect(parseColor("rgb(100%, 0, 0)")).toBeNull();
    expect(parseColor("rgb(255, 0%, 0)")).toBeNull();
    expect(parsed("rgb(100%, 0%, 0%)").coords).toEqual([1, 0, 0]);
    expect(parsed("rgb(255,0,0)").coords).toEqual([1, 0, 0]);
    expect(parsed("rgb( 255 , 0 , 0 )").coords).toEqual([1, 0, 0]);
  });

  test("legacy alpha may be a number or a percentage", () => {
    expect(parsed("rgba(255, 0, 0, 0.25)").alpha).toBe(0.25);
    expect(parsed("rgb(100%, 0%, 0%, 25%)").alpha).toBe(0.25);
  });

  test.each([
    "rgb(255, 0, 0 / 0.5)",
    "rgb(255 0 0, 0.5)",
    "rgb(255 0 0 / 0.5 / 1)",
    "rgb(255 0 0 /)",
    "rgb(255 0 0 0.5)",
    "rgb(/ 0.5)",
    "rgb(255 0 / 0.5)",
    "rgb(255 0 0 / 0.5deg)",
    "rgb(255 0 0deg)",
    "rgba(255, 0, 0, 0.5,)",
    "rgb(255, 0, 0, none)",
    "rgb(255 0 0 / 0.5 none)",
  ])("rejects %j", (input) => {
    expect(parseColor(input)).toBeNull();
  });
});

describe("surrounding whitespace kinds", () => {
  const RED = { space: "srgb", coords: [1, 0, 0], alpha: 1 };

  test.each([
    ["space", " "],
    ["tab", "\t"],
    ["line feed", "\n"],
    ["carriage return", "\r"],
    ["form feed", "\f"],
  ])("trims %s on either side", (_name, space) => {
    expect(parsed(`${space}red`)).toEqual(RED);
    expect(parsed(`red${space}`)).toEqual(RED);
    expect(parsed(`${space}${space}rgb(255 0 0)${space}${space}`)).toEqual(RED);
  });

  test.each([
    ["no-break space", " "],
    ["vertical tab", "\v"],
    ["byte order mark", "﻿"],
    ["line separator", " "],
    ["en space", " "],
  ])("does not trim %s", (_name, space) => {
    expect(parseColor(`${space}red`)).toBeNull();
    expect(parseColor(`red${space}`)).toBeNull();
    expect(parseColor(`${space}rgb(255 0 0)`)).toBeNull();
    expect(parseColor(`rgb(255 0 0)${space}`)).toBeNull();
  });
});

describe("very large input", () => {
  // A quadratic trim makes this take minutes, which is the regression guard;
  // no wall-clock assertion, those are flaky.
  const HUGE = 1_000_000;
  const spaces = " ".repeat(HUGE);

  test("parses a million spaces inside and around rgb()", () => {
    expect(parsed(`${spaces}rgb(255${spaces}0${spaces}0)${spaces}`)).toEqual({
      space: "srgb",
      coords: [1, 0, 0],
      alpha: 1,
    });
  });

  test("rejects a million spaces around invalid text", () => {
    expect(parseColor(`${spaces}x${spaces}x${spaces}`)).toBeNull();
    expect(parseColor(spaces)).toBeNull();
  });
});

describe("hsl() and hwb() store their own coords", () => {
  test.each([
    ["hsl(120 30% 50%)", [120, 30, 50], 1],
    ["hsl(120 30 50 / 0.5)", [120, 30, 50], 0.5],
    ["hsla(120deg 30% 50)", [120, 30, 50], 1],
    ["hsl(120, 30%, 50%)", [120, 30, 50], 1],
    ["hsla(120deg, 30%, 50%, 50%)", [120, 30, 50], 0.5],
    ["hsl(0.5turn 100% 50%)", [180, 100, 50], 1],
    ["hsl(200grad 100% 50%)", [180, 100, 50], 1],
    ["hsl(-720deg 50% 50%)", [-720, 50, 50], 1],
    ["hsl(400 50% 150%)", [400, 50, 150], 1],
    ["hwb(120 30% 50%)", [120, 30, 50], 1],
    ["hwb(120 30 50% / 25%)", [120, 30, 50], 0.25],
    ["hwb(-30 -10% 120%)", [-30, -10, 120], 1],
  ])("%s", (input, coords, alpha) => {
    const record = parsed(input);
    expect(record.space).toBe(input.startsWith("hwb") ? "hwb" : "hsl");
    expect(record.coords).toEqual(coords);
    expect(record.alpha).toBe(alpha);
  });

  test("rad hues convert to degrees", () => {
    const hue = parsed("hsl(1.28rad 50% 50%)").coords[0] as number;
    expect(Math.abs(hue - (1.28 * 180) / Math.PI)).toBeLessThan(
      EXACT_TOLERANCE,
    );
  });

  test.each([
    "hsl(120, 30, 50%)",
    "hsl(120, 30%, 50)",
    "hsl(120, 30%, none)",
    "hsl(30%, 30%, 50%)",
    "hsl(120 30% 50deg)",
    "hwb(120, 30%, 50%)",
    "hwba(120 30% 50%)",
  ])("rejects %j", (input) => {
    expect(parseColor(input)).toBeNull();
  });
});

describe("none becomes null in every function", () => {
  test.each([
    ["rgb(none none none / none)", "srgb"],
    ["rgba(none none none / none)", "srgb"],
    ["hsl(none none none / none)", "hsl"],
    ["hsla(none none none / none)", "hsl"],
    ["hwb(none none none / none)", "hwb"],
    ["lab(none none none / none)", "lab"],
    ["lch(none none none / none)", "lch"],
    ["oklab(none none none / none)", "oklab"],
    ["oklch(none none none / none)", "oklch"],
    ["color(srgb none none none / none)", "srgb"],
    ["color(xyz NONE None none / nOnE)", "xyz-d65"],
  ])("%s", (input, space) => {
    expect(parseColor(input)).toEqual({
      space,
      coords: [null, null, null],
      alpha: null,
    });
  });

  test("in any single position", () => {
    expect(parsed("oklch(0.5 none 120)").coords).toEqual([0.5, null, 120]);
    expect(parsed("lab(none 20 -30 / 0.5)")).toEqual({
      space: "lab",
      coords: [null, 20, -30],
      alpha: 0.5,
    });
  });
});

describe("parse-time clamps (strings only)", () => {
  test.each([
    // §5.1: r, g, b clamped to [0, 255] at parsed-value time.
    ["rgb(300 -5 255)", [1, 0, 1]],
    ["rgb(150% -10% 100%)", [1, 0, 1]],
    ["rgb(300, -5, 128)", [1, 0, 128 / 255]],
    // §7: hsl saturation below 0% clamped to 0%; lightness is not clamped.
    ["hsl(10 -50% 150%)", [10, 0, 150]],
    ["hsl(10, -50%, -20%)", [10, 0, -20]],
    // §9.3: lab/lch L clamped to [0, 100]; lch C below 0 clamped to 0.
    ["lab(-10 -200 200)", [0, -200, 200]],
    ["lab(150% 0 0)", [100, 0, 0]],
    ["lch(101 -5 380)", [100, 0, 380]],
    ["lch(50 -10% 20)", [50, 0, 20]],
    // §9.4: oklab/oklch L clamped to [0, 1]; oklch C below 0 clamped to 0.
    ["oklab(1.5 -0.6 0.6)", [1, -0.6, 0.6]],
    ["oklab(-5% 0 0)", [0, 0, 0]],
    ["oklch(110% -0.1 -30)", [1, 0, -30]],
    // §8: hwb has no parse-time clamp.
    ["hwb(0 -20 150)", [0, -20, 150]],
  ])("%s", (input, coords) => {
    expect(parsed(input).coords).toEqual(coords);
  });

  test.each([
    // §4.2: alpha clamped to [0, 1] in every function.
    ["rgb(0 0 0 / 1.5)", 1],
    ["rgb(0 0 0 / -50%)", 0],
    ["rgba(0, 0, 0, 200%)", 1],
    ["hsla(0, 0%, 0%, -1)", 0],
    ["lab(0 0 0 / 2)", 1],
    ["oklch(0 0 0 / -0.5)", 0],
    ["color(srgb 0 0 0 / 300%)", 1],
  ])("alpha: %s", (input, alpha) => {
    expect(parsed(input).alpha).toBe(alpha);
  });

  test("lch C above its reference range is not clamped", () => {
    expect(parsed("lch(50 230 0)").coords).toEqual([50, 230, 0]);
  });
});

describe("percentage reference ranges", () => {
  test.each([
    ["lab(50% 50% -20%)", [50, 62.5, -25]],
    ["lch(50% 50% 20)", [50, 75, 20]],
    ["oklab(50% 100% -100%)", [0.5, 0.4, -0.4]],
    ["oklch(50% 50% 20)", [0.5, 0.2, 20]],
    ["color(xyz-d50 50% 100% 0%)", [0.5, 1, 0]],
  ])("%s", (input, coords) => {
    const record = parsed(input);
    coords.forEach((value, i) => {
      expect(Math.abs((record.coords[i] as number) - value)).toBeLessThan(
        EXACT_TOLERANCE,
      );
    });
  });
});

describe("percentages on a 0-100 reference store the number unchanged", () => {
  test.each([
    ["hsl(0 50.00045% 40.1234567890123%)", [0, 50.00045, 40.1234567890123]],
    ["hwb(0 50.00045% 40.1234567890123%)", [0, 50.00045, 40.1234567890123]],
    ["lab(33.33333333333333% 0 0)", [33.33333333333333, 0, 0]],
    ["lch(50.00045% 0 0)", [50.00045, 0, 0]],
  ])("%s", (input, coords) => {
    expect(parsed(input).coords).toEqual(coords);
  });
});

describe("color()", () => {
  test("stores channels unclamped, with nulls", () => {
    expect(parseColor("color(display-p3 1.2 -0.1 none / none)")).toEqual({
      space: "display-p3",
      coords: [1.2, -0.1, null],
      alpha: null,
    });
  });

  test.each([
    ["srgb", "srgb"],
    ["srgb-linear", "srgb-linear"],
    ["display-p3", "display-p3"],
    ["display-p3-linear", "display-p3-linear"],
    ["a98-rgb", "a98-rgb"],
    ["prophoto-rgb", "prophoto-rgb"],
    ["rec2020", "rec2020"],
    ["xyz", "xyz-d65"],
    ["xyz-d50", "xyz-d50"],
    ["xyz-d65", "xyz-d65"],
    ["Display-P3-LINEAR", "display-p3-linear"],
  ])("color(%s ...) is in %s", (ident, space) => {
    expect(parseColor(`color(${ident} 0.25 0.5 0.75)`)).toEqual({
      space,
      coords: [0.25, 0.5, 0.75],
      alpha: 1,
    });
  });

  test.each([
    "color(lab 50 0 0)",
    "color(hsl 120 50 50)",
    "color(oklch 0.5 0.1 120)",
    "color(srgb1 2 3)",
    "color(srgb.5 .5 .5)",
    "color(srgb/0.5)",
    "color(srgb)",
    "color( 1 1 1)",
    "color(srgb 1 1 1deg)",
    "color(none 1 1 1)",
    "color(srgb srgb 1 1 1)",
    "color(Kyz 1 1 1)",
  ])("rejects %j", (input) => {
    expect(parseColor(input)).toBeNull();
  });
});

describe("unrepresentable numbers", () => {
  // Finite in the string, non-finite once scaled: the record cannot hold it.
  test.each([
    "lab(50 1.7e308% 0)",
    "hsl(1e306turn 50% 50%)",
    "lch(50 10 1e307rad)",
  ])("%s is null", (input) => {
    expect(parseColor(input)).toBeNull();
  });

  test("huge values that stay finite are kept", () => {
    expect(parsed("color(srgb 1e308 -1e308 0)").coords).toEqual([
      1e308, -1e308, 0,
    ]);
    expect(parsed("rgb(1e308% 0 0)").coords).toEqual([1, 0, 0]);
  });
});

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

function fuzzStrings(): string[] {
  const random = mulberry32(FUZZ_SEED);
  const pick = (length: number) => Math.floor(random() * length);
  // Mostly the grammar's own characters, sometimes any code unit (lone
  // surrogates included).
  const randomChar = () =>
    random() < 0.8
      ? FUZZ_ALPHABET.charAt(pick(FUZZ_ALPHABET.length))
      : String.fromCharCode(pick(0x10000));
  const seeds = wptValidCases.map((wpt) => wpt.input);

  const mutate = (input: string): string => {
    const at = pick(input.length + 1);
    switch (pick(4)) {
      case 0:
        return input.slice(0, at) + input.slice(at + 1);
      case 1:
        return input.slice(0, at) + randomChar() + input.slice(at);
      case 2:
        return input.slice(0, at) + randomChar() + input.slice(at + 1);
      default:
        return input.slice(0, at) + input.slice(pick(input.length + 1));
    }
  };

  return Array.from({ length: FUZZ_COUNT }, (_, i) => {
    if (i % 2 === 1) {
      const length = pick(MAX_RANDOM_LENGTH + 1);
      return Array.from({ length }, randomChar).join("");
    }
    let input = seeds[pick(seeds.length)] as string;
    const mutations = 1 + pick(MAX_MUTATIONS);
    for (let m = 0; m < mutations; m++) input = mutate(input);
    return input;
  });
}

function isFiniteOrNull(channel: unknown): boolean {
  return channel === null || Number.isFinite(channel);
}

describe("fuzz", () => {
  test(`${FUZZ_COUNT} seeded strings give null or a record`, () => {
    let validCount = 0;
    for (const input of fuzzStrings()) {
      let record: ColorRecord | null;
      try {
        record = parseColor(input);
      } catch (error) {
        throw new Error(`${JSON.stringify(input)} threw: ${error}`);
      }
      if (record === null) continue;
      validCount += 1;
      const label = JSON.stringify(input);
      expect(isColorSpaceId(record.space), label).toBe(true);
      expect(record.coords, label).toHaveLength(3);
      expect(record.coords.every(isFiniteOrNull), label).toBe(true);
      expect(isFiniteOrNull(record.alpha), label).toBe(true);
      if (record.alpha !== null) {
        expect(record.alpha, label).toBeGreaterThanOrEqual(0);
        expect(record.alpha, label).toBeLessThanOrEqual(1);
      }
    }
    expect(validCount).toBeGreaterThan(FUZZ_COUNT * MIN_VALID_FRACTION);
  });
});
