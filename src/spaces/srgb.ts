import type { ColorSpace } from "./ColorSpace.js";

// Constants from the §19 sample code (#color-conversion-code) `lin_sRGB` and
// `gam_sRGB`, https://www.w3.org/TR/2026/CRD-css-color-4-20261207/
/** Encoded value at or below which the transfer function is linear. */
const ENCODED_LINEAR_LIMIT = 0.04045;
/** Linear value above which the transfer function is a power curve. */
const LINEAR_CURVE_START = 0.0031308;
const LINEAR_SLOPE = 12.92;
const CURVE_SCALE = 1.055;
const CURVE_OFFSET = 0.055;
const CURVE_EXPONENT = 2.4;

/**
 * Decode one sRGB channel to linear light. Negative values mirror the
 * function on the origin (extended range), as in the spec sample code.
 */
export function srgbToLinear(value: number): number {
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  if (abs <= ENCODED_LINEAR_LIMIT) return value / LINEAR_SLOPE;
  return sign * ((abs + CURVE_OFFSET) / CURVE_SCALE) ** CURVE_EXPONENT;
}

/** Encode one linear-light channel as sRGB; inverse of `srgbToLinear`. */
export function linearToSrgb(value: number): number {
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  if (abs > LINEAR_CURVE_START) {
    return sign * (CURVE_SCALE * abs ** (1 / CURVE_EXPONENT) - CURVE_OFFSET);
  }
  return LINEAR_SLOPE * value;
}

/**
 * Gamma-encoded sRGB, the space of `rgb()` and hex colors.
 * CSS Color 4 §10.2 (#predefined-sRGB). Bounded to [0, 1] per channel.
 */
export const srgb: ColorSpace<"srgb", readonly ["r", "g", "b"], "srgb-linear"> =
  {
    id: "srgb",
    channels: ["r", "g", "b"],
    ranges: [
      [0, 1],
      [0, 1],
      [0, 1],
    ],
    base: "srgb-linear",
    gamut: "bounded",
    toBase: ([r, g, b]) => [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)],
    fromBase: ([r, g, b]) => [
      linearToSrgb(r),
      linearToSrgb(g),
      linearToSrgb(b),
    ],
  };
