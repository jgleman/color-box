import type { ColorSpace } from "./ColorSpace.js";
import { type Matrix3, multiplyMatrix } from "./matrix.js";

/**
 * Display P3 primaries to XYZ (D65, no chromatic adaptation) and back. Copied
 * from the §19 sample code (#color-conversion-code) `lin_P3_to_XYZ` and
 * `XYZ_to_lin_P3`; kept as exact fractions as in the spec.
 */
const LIN_P3_TO_XYZ: Matrix3 = [
  [608311 / 1250200, 189793 / 714400, 198249 / 1000160],
  [35783 / 156275, 247089 / 357200, 198249 / 2500400],
  [0 / 1, 32229 / 714400, 5220557 / 5000800],
];

const XYZ_TO_LIN_P3: Matrix3 = [
  [446124 / 178915, -333277 / 357830, -72051 / 178915],
  [-14852 / 17905, 63121 / 35810, 423 / 17905],
  [11844 / 330415, -50337 / 660830, 316169 / 330415],
];

/**
 * Linear-light Display P3: the display-p3 primaries with no transfer
 * function. CSS Color 4 §10.5 (#predefined-display-p3-linear). Bounded to
 * [0, 1] per channel; `display-p3` uses this as its base.
 */
export const displayP3Linear: ColorSpace<
  "display-p3-linear",
  readonly ["r", "g", "b"],
  "xyz-d65"
> = {
  id: "display-p3-linear",
  channels: ["r", "g", "b"],
  ranges: [
    [0, 1],
    [0, 1],
    [0, 1],
  ],
  base: "xyz-d65",
  gamut: "bounded",
  toBase: (coords) => multiplyMatrix(LIN_P3_TO_XYZ, coords),
  fromBase: (coords) => multiplyMatrix(XYZ_TO_LIN_P3, coords),
};
