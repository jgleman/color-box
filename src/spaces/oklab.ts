import type { ColorSpace } from "./ColorSpace.js";
import { type Matrix3, multiplyMatrix } from "./matrix.js";

/**
 * Matrices copied verbatim from the §19 sample code
 * (#color-conversion-code) `XYZ_to_OKLab` and `OKLab_to_XYZ`. The XYZ <-> LMS
 * pair is the one recalculated for a consistent D65 reference white (see
 * csswg-drafts issue 6642 and color.js PR 357, cited in the spec), not
 * Bottosson's original.
 */
const XYZ_TO_LMS: Matrix3 = [
  [0.819022437996703, 0.3619062600528904, -0.1288737815209879],
  [0.0329836539323885, 0.9292868615863434, 0.0361446663506424],
  [0.0481771893596242, 0.2642395317527308, 0.6335478284694309],
];

const LMS_TO_OKLAB: Matrix3 = [
  [0.210454268309314, 0.7936177747023054, -0.0040720430116193],
  [1.9779985324311684, -2.42859224204858, 0.450593709617411],
  [0.0259040424655478, 0.7827717124575296, -0.8086757549230774],
];

const LMS_TO_XYZ: Matrix3 = [
  [1.2268798758459243, -0.5578149944602171, 0.2813910456659647],
  [-0.0405757452148008, 1.112286803280317, -0.0717110580655164],
  [-0.0763729366746601, -0.4214933324022432, 1.5869240198367816],
];

const OKLAB_TO_LMS: Matrix3 = [
  [1.0, 0.3963377773761749, 0.2158037573099136],
  [1.0, -0.1055613458156586, -0.0638541728258133],
  [1.0, -0.0894841775298119, -1.2914855480194092],
];

/**
 * OKLab. CSS Color 4 §9.2 (#ok-lab); conversion from the §19 sample code
 * (#color-conversion-code). Unbounded: a and b have no hard limit, the
 * reference range (-0.4 to 0.4) is only what 100% maps to in CSS syntax.
 */
export const oklab: ColorSpace<"oklab", readonly ["l", "a", "b"], "xyz-d65"> = {
  id: "oklab",
  channels: ["l", "a", "b"],
  ranges: [
    [0, 1],
    [-0.4, 0.4],
    [-0.4, 0.4],
  ],
  base: "xyz-d65",
  gamut: "unbounded",
  toBase: (coords) => {
    const [l, m, s] = multiplyMatrix(OKLAB_TO_LMS, coords);
    return multiplyMatrix(LMS_TO_XYZ, [l ** 3, m ** 3, s ** 3]);
  },
  fromBase: (coords) => {
    const [l, m, s] = multiplyMatrix(XYZ_TO_LMS, coords);
    // Math.cbrt keeps the sign of a negative input, as the spec code notes;
    // a general power function would give NaN.
    return multiplyMatrix(LMS_TO_OKLAB, [
      Math.cbrt(l),
      Math.cbrt(m),
      Math.cbrt(s),
    ]);
  },
};
