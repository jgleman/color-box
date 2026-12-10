import type { ColorSpace } from "./ColorSpace.js";
import { type Matrix3, multiplyMatrix } from "./matrix.js";

// §19 sample code (#color-conversion-code) `lin_a98rgb` / `gam_a98rgb`,
// https://www.w3.org/TR/2026/CRD-css-color-4-20261207/
/** Decoding exponent, 2.19921875 (Adobe RGB (1998) section 4.3.4.2). */
const DECODE_EXPONENT = 563 / 256;

/**
 * Primaries to XYZ (D65) and back, from `lin_a98rgb_to_XYZ` and
 * `XYZ_to_lin_a98rgb` in the same sample code, as exact fractions.
 */
const LIN_A98_TO_XYZ: Matrix3 = [
  [573536 / 994567, 263643 / 1420810, 187206 / 994567],
  [591459 / 1989134, 6239551 / 9945670, 374412 / 4972835],
  [53769 / 1989134, 351524 / 4972835, 4929758 / 4972835],
];

const XYZ_TO_LIN_A98: Matrix3 = [
  [1829569 / 896150, -506331 / 896150, -308931 / 896150],
  [-851781 / 878810, 1648619 / 878810, 36519 / 878810],
  [16779 / 1248040, -147721 / 1248040, 1266979 / 1248040],
];

/** Pure power curve; negative values mirror on the origin (extended range). */
function decode(value: number): number {
  return Math.sign(value) * Math.abs(value) ** DECODE_EXPONENT;
}

function encode(value: number): number {
  return Math.sign(value) * Math.abs(value) ** (1 / DECODE_EXPONENT);
}

/**
 * Gamma-encoded A98 RGB (Adobe RGB 1998). CSS Color 4 §10.6
 * (#predefined-a98-rgb). No public linear form, so the transfer function and
 * matrix both live here. Bounded to [0, 1] per channel.
 */
export const a98Rgb: ColorSpace<
  "a98-rgb",
  readonly ["r", "g", "b"],
  "xyz-d65"
> = {
  id: "a98-rgb",
  channels: ["r", "g", "b"],
  ranges: [
    [0, 1],
    [0, 1],
    [0, 1],
  ],
  base: "xyz-d65",
  gamut: "bounded",
  toBase: ([r, g, b]) =>
    multiplyMatrix(LIN_A98_TO_XYZ, [decode(r), decode(g), decode(b)]),
  fromBase: (coords) => {
    const [r, g, b] = multiplyMatrix(XYZ_TO_LIN_A98, coords);
    return [encode(r), encode(g), encode(b)];
  },
};
