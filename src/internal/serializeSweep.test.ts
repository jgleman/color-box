import { describe, expect, test } from "vitest";
import { type ColorSpaceId, colorSpaces } from "../spaces/index.js";
import type { ColorRecord } from "./ColorRecord.js";
import { convert, noneAsZero } from "./convert.js";
import { parseColor } from "./parse/parseColor.js";
import { hexString, serialize } from "./serialize.js";

/** Fixed so every run tests the same colors; any 32-bit value works. */
const SEED = 0x20261211;
const RANDOM_COUNT = 10_000;
const SHORT_HEX_COUNT = 16 ** 3;
const SHORT_HEX_ALPHA_COUNT = 16 ** 4;
const BYTE_COUNT = 256;
const OPAQUE_BYTE = "ff";
/** Approach, "Serialisation": the numerical round-trip guarantee. */
const NUMERICAL_TOLERANCE = 1e-9;
const FALLBACK_PREFIX = "color(xyz-d65 ";

const ids = Object.keys(colorSpaces) as ColorSpaceId[];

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

function parsed(text: string): ColorRecord {
  const result = parseColor(text);
  if (result === null) throw new Error(`Does not parse: ${text}`);
  return result;
}

function hexDigits(value: number, width: number): string {
  return value.toString(16).padStart(width, "0");
}

/** Every `#rgb` (or `#rgba` with `digits` 4), in order. */
function shortHexes(count: number, digits: number): string[] {
  return Array.from({ length: count }, (_, i) => `#${hexDigits(i, digits)}`);
}

/** Seeded random `#rrggbb` (or `#rrggbbaa` with `bytes` 4). */
function randomHexes(bytes: number): string[] {
  const random = mulberry32(SEED + bytes);
  return Array.from({ length: RANDOM_COUNT }, () => {
    const parts = Array.from({ length: bytes }, () =>
      hexDigits(Math.floor(random() * BYTE_COUNT), 2),
    );
    return `#${parts.join("")}`;
  });
}

/**
 * What `hexString` should give for a hex input: lowercase, long form, with
 * the alpha byte dropped when it is `ff` (alpha exactly 1).
 */
function canonicalHex(hex: string): string {
  const digits = hex.slice(1).toLowerCase();
  const long =
    digits.length <= 4
      ? [...digits].map((digit) => digit + digit).join("")
      : digits;
  return long.length === 8 && long.endsWith(OPAQUE_BYTE)
    ? `#${long.slice(0, 6)}`
    : `#${long}`;
}

/**
 * For each hex and each space: write the color in that space, parse it
 * back, and take its hex. Returns the failures, and asserts on the way
 * that no in-gamut color took the xyz fallback.
 */
function sweepThroughSpaces(hexes: readonly string[]): string[] {
  const failures: string[] = [];
  for (const hex of hexes) {
    const color = parsed(hex);
    const expected = canonicalHex(hex);
    for (const space of ids) {
      const text = serialize(convert(color, space));
      if (space !== "xyz-d65" && text.startsWith(FALLBACK_PREFIX)) {
        failures.push(`${hex} in ${space}: fell back to ${text}`);
        continue;
      }
      const actual = hexString(parsed(text));
      if (actual !== expected) {
        failures.push(`${hex} in ${space}: ${text} -> ${actual}`);
      }
    }
  }
  return failures;
}

describe("hex identity through every space", () => {
  test(`all ${SHORT_HEX_COUNT} #rgb`, () => {
    const failures = sweepThroughSpaces(shortHexes(SHORT_HEX_COUNT, 3));
    expect(failures.slice(0, 10)).toEqual([]);
    expect(failures).toHaveLength(0);
  });

  test(`${RANDOM_COUNT} seeded random #rrggbb`, () => {
    const hexes = randomHexes(3);
    expect(new Set(hexes).size).toBeGreaterThan(RANDOM_COUNT * 0.99);
    const failures = sweepThroughSpaces(hexes);
    expect(failures.slice(0, 10)).toEqual([]);
    expect(failures).toHaveLength(0);
  });
});

describe("hex alpha quantisation round-trips", () => {
  test(`all ${SHORT_HEX_ALPHA_COUNT} #rgba`, () => {
    const failures = shortHexes(SHORT_HEX_ALPHA_COUNT, 4).filter(
      (hex) => hexString(parsed(hex)) !== canonicalHex(hex),
    );
    expect(failures.slice(0, 10)).toEqual([]);
    expect(failures).toHaveLength(0);
  });

  test(`${RANDOM_COUNT} seeded random #rrggbbaa`, () => {
    const failures = randomHexes(4).filter(
      (hex) => hexString(parsed(hex)) !== canonicalHex(hex),
    );
    expect(failures.slice(0, 10)).toEqual([]);
    expect(failures).toHaveLength(0);
  });

  test("canonicalHex expands, lowercases and drops an opaque alpha", () => {
    expect(canonicalHex("#AbC")).toBe("#aabbcc");
    expect(canonicalHex("#abcf")).toBe("#aabbcc");
    expect(canonicalHex("#abc8")).toBe("#aabbcc88");
    expect(canonicalHex("#11223380")).toBe("#11223380");
    expect(canonicalHex("#112233ff")).toBe("#112233");
  });
});

describe("in-gamut colors at precision Infinity", () => {
  // Continuous (not 8-bit) srgb colors, so values land anywhere, including
  // within float noise of a clamp bound after conversion.
  test(`${RANDOM_COUNT} seeded srgb colors keep their space in every space`, () => {
    const random = mulberry32(SEED);
    const failures: string[] = [];
    for (let i = 0; i < RANDOM_COUNT; i++) {
      const color: ColorRecord = {
        space: "srgb",
        coords: [random(), random(), random()],
        alpha: 1,
      };
      for (const space of ids) {
        const start = convert(color, space);
        const text = serialize(start, { precision: Infinity });
        const back = parsed(text);
        const a = noneAsZero(convert(start, "xyz-d65").coords);
        const b = noneAsZero(convert(back, "xyz-d65").coords);
        const distance = Math.max(...a.map((c, j) => Math.abs(c - b[j])));
        const isSame =
          back.space === space &&
          back.coords.every(
            (c, j) => (c === null) === (start.coords[j] === null),
          ) &&
          distance <= NUMERICAL_TOLERANCE;
        if (!isSame) failures.push(`${space}: ${text} (${distance})`);
      }
    }
    expect(failures.slice(0, 10)).toEqual([]);
    expect(failures).toHaveLength(0);
  });
});
