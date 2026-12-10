import type { ColorSpace } from "./ColorSpace.js";
import { type Matrix3, multiplyMatrix } from "./matrix.js";

/**
 * Bradford chromatic adaptation between D65 and D50, copied from the §19
 * sample code (#color-conversion-code) `D65_to_D50` and `D50_to_D65`. The
 * spec derives them as 64-bit floats, so they are not written as fractions.
 */
const D65_TO_D50: Matrix3 = [
  [1.0479297925449969, 0.022946870601609652, -0.05019226628920524],
  [0.02962780877005599, 0.9904344267538799, -0.017073799063418826],
  [-0.009243040646204504, 0.015055191490298152, 0.7518742814281371],
];

const D50_TO_D65: Matrix3 = [
  [0.955473421488075, -0.02309845494876471, 0.06325924320057072],
  [-0.0283697093338637, 1.0099953980813041, 0.021041441191917323],
  [0.012314014864481998, -0.020507649298898964, 1.330365926242124],
];

/**
 * CIE XYZ with the D50 white point, reached from `xyz-d65` by Bradford
 * adaptation. CSS Color 4 §10.9 (#predefined-xyz). Unbounded; the 0-1
 * reference range matches `xyz-d65`.
 */
export const xyzD50: ColorSpace<
  "xyz-d50",
  readonly ["x", "y", "z"],
  "xyz-d65"
> = {
  id: "xyz-d50",
  channels: ["x", "y", "z"],
  ranges: [
    [0, 1],
    [0, 1],
    [0, 1],
  ],
  base: "xyz-d65",
  gamut: "unbounded",
  toBase: (coords) => multiplyMatrix(D50_TO_D65, coords),
  fromBase: (coords) => multiplyMatrix(D65_TO_D50, coords),
};
