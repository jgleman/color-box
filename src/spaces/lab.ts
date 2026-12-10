import type { ColorSpace, NumericTuple } from "./ColorSpace.js";

/**
 * D50 reference white as the §19 sample code (#color-conversion-code) defines
 * it, from 4-figure CIE x,y chromaticities: `const D50 = [0.3457 / 0.3585,
 * 1.00000, (1.0 - 0.3457 - 0.3585) / 0.3585]`.
 */
const D50_WHITE: NumericTuple = [
  0.3457 / 0.3585,
  1,
  (1 - 0.3457 - 0.3585) / 0.3585,
];

// CIE rational forms of the constants, as written in §19 `XYZ_to_Lab` and
// `Lab_to_XYZ`: epsilon = 6^3/29^3, kappa = 29^3/3^3.
const EPSILON = 216 / 24389;
const KAPPA = 24389 / 27;

// Lab is defined in terms of f(t) = 116 * f - 16 for L; these appear
// verbatim in the sample code.
const LIGHTNESS_OFFSET = 16;
const LIGHTNESS_SCALE = 116;
const A_SCALE = 500;
const B_SCALE = 200;

/** §19 `XYZ_to_Lab`: forward companding of one white-relative component. */
function labF(value: number): number {
  if (value > EPSILON) return Math.cbrt(value);
  return (KAPPA * value + LIGHTNESS_OFFSET) / LIGHTNESS_SCALE;
}

/**
 * CIE Lab (D50). CSS Color 4 §9.3 (#specifying-lab-lch); conversion code from
 * §19 `XYZ_to_Lab` and `Lab_to_XYZ`. Unbounded: L is nominally 0-100 and
 * a/b -125 to 125 (the percentage reference range), but neither is a limit.
 */
export const lab: ColorSpace<"lab", readonly ["l", "a", "b"], "xyz-d50"> = {
  id: "lab",
  channels: ["l", "a", "b"],
  ranges: [
    [0, 100],
    [-125, 125],
    [-125, 125],
  ],
  base: "xyz-d50",
  gamut: "unbounded",
  toBase: ([l, a, b]) => {
    // Keep L out of L + 16 for near-black precision, as the spec does.
    const lightness116 = l / LIGHTNESS_SCALE;
    const a500 = a / A_SCALE;
    const b200 = b / B_SCALE;

    const fY = lightness116 + LIGHTNESS_OFFSET / LIGHTNESS_SCALE;
    const fX = fY + a500;
    const fZ = fY - b200;

    const x =
      fX ** 3 > EPSILON
        ? fX ** 3
        : (lightness116 + a500) * (LIGHTNESS_SCALE / KAPPA);
    const y =
      l > KAPPA * EPSILON
        ? ((l + LIGHTNESS_OFFSET) / LIGHTNESS_SCALE) ** 3
        : l / KAPPA;
    const z =
      fZ ** 3 > EPSILON
        ? fZ ** 3
        : (lightness116 - b200) * (LIGHTNESS_SCALE / KAPPA);

    return [x * D50_WHITE[0], y * D50_WHITE[1], z * D50_WHITE[2]];
  },
  fromBase: ([x, y, z]) => {
    const fX = labF(x / D50_WHITE[0]);
    const fY = labF(y / D50_WHITE[1]);
    const fZ = labF(z / D50_WHITE[2]);
    return [
      LIGHTNESS_SCALE * fY - LIGHTNESS_OFFSET,
      A_SCALE * (fX - fY),
      B_SCALE * (fY - fZ),
    ];
  },
};
