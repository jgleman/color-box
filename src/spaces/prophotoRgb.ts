import type { ColorSpace } from "./ColorSpace.js";
import { type Matrix3, multiplyMatrix } from "./matrix.js";

// §19 sample code (#color-conversion-code) `lin_ProPhoto` / `gam_ProPhoto`,
// https://www.w3.org/TR/2026/CRD-css-color-4-20261207/
const TRANSFER_EXPONENT = 1.8;
const LINEAR_SLOPE = 16;
/** Encoded value at or below which decoding is linear (`Et2 = 16/512`). */
const ENCODED_LINEAR_LIMIT = 16 / 512;
/** Linear value below which encoding is linear (`Et = 1/512`). */
const LINEAR_CURVE_START = 1 / 512;

/**
 * Primaries to XYZ (D50) and back, from `lin_ProPhoto_to_XYZ` and
 * `XYZ_to_lin_ProPhoto`. As in the spec these are 64-bit decimals, not
 * fractions (see https://github.com/w3c/csswg-drafts/issues/7675).
 */
const LIN_PROPHOTO_TO_XYZ: Matrix3 = [
  [0.7977666449006423, 0.13518129740053308, 0.0313477341283922],
  [0.2880748288194013, 0.711835234241873, 0.00008993693872564],
  [0.0, 0.0, 0.8251046025104602],
];

const XYZ_TO_LIN_PROPHOTO: Matrix3 = [
  [1.3457868816471583, -0.25557208737979464, -0.05110186497554526],
  [-0.5446307051249019, 1.5082477428451468, 0.02052744743642139],
  [0.0, 0.0, 1.2119675456389452],
];

/** Negative values mirror on the origin (extended range). */
function decode(value: number): number {
  if (Math.abs(value) <= ENCODED_LINEAR_LIMIT) return value / LINEAR_SLOPE;
  return Math.sign(value) * Math.abs(value) ** TRANSFER_EXPONENT;
}

function encode(value: number): number {
  if (Math.abs(value) < LINEAR_CURVE_START) return LINEAR_SLOPE * value;
  return Math.sign(value) * Math.abs(value) ** (1 / TRANSFER_EXPONENT);
}

/**
 * Gamma-encoded ProPhoto RGB. CSS Color 4 §10.7 (#predefined-prophoto-rgb).
 * Its white point is D50, so the base is `xyz-d50` (Bradford adaptation to
 * D65 happens in `xyz-d50`). No public linear form, so the transfer function
 * and matrix both live here. Bounded to [0, 1] per channel.
 */
export const prophotoRgb: ColorSpace<
  "prophoto-rgb",
  readonly ["r", "g", "b"],
  "xyz-d50"
> = {
  id: "prophoto-rgb",
  channels: ["r", "g", "b"],
  ranges: [
    [0, 1],
    [0, 1],
    [0, 1],
  ],
  base: "xyz-d50",
  gamut: "bounded",
  toBase: ([r, g, b]) =>
    multiplyMatrix(LIN_PROPHOTO_TO_XYZ, [decode(r), decode(g), decode(b)]),
  fromBase: (coords) => {
    const [r, g, b] = multiplyMatrix(XYZ_TO_LIN_PROPHOTO, coords);
    return [encode(r), encode(g), encode(b)];
  },
};
