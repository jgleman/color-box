import type { ColorSpace } from "./ColorSpace.js";
import { type Matrix3, multiplyMatrix } from "./matrix.js";

/**
 * sRGB primaries to XYZ (D65, no chromatic adaptation) and back. Copied from
 * the §19 sample code (#color-conversion-code) `lin_sRGB_to_XYZ` and
 * `XYZ_to_lin_sRGB`; kept as exact fractions as in the spec.
 */
const LIN_SRGB_TO_XYZ: Matrix3 = [
  [506752 / 1228815, 87881 / 245763, 12673 / 70218],
  [87098 / 409605, 175762 / 245763, 12673 / 175545],
  [7918 / 409605, 87881 / 737289, 1001167 / 1053270],
];

const XYZ_TO_LIN_SRGB: Matrix3 = [
  [12831 / 3959, -329 / 214, -1974 / 3959],
  [-851781 / 878810, 1648619 / 878810, 36519 / 878810],
  [705 / 12673, -2585 / 12673, 705 / 667],
];

/**
 * Linear-light sRGB. CSS Color 4 §10.3 (#predefined-sRGB-linear). Bounded to
 * [0, 1] per channel like the other RGB spaces; values outside are valid
 * wide-gamut colors.
 */
export const srgbLinear: ColorSpace<
  "srgb-linear",
  readonly ["r", "g", "b"],
  "xyz-d65"
> = {
  id: "srgb-linear",
  channels: ["r", "g", "b"],
  ranges: [
    [0, 1],
    [0, 1],
    [0, 1],
  ],
  base: "xyz-d65",
  gamut: "bounded",
  toBase: (coords) => multiplyMatrix(LIN_SRGB_TO_XYZ, coords),
  fromBase: (coords) => multiplyMatrix(XYZ_TO_LIN_SRGB, coords),
};
