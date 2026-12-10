import type { ColorSpace } from "./ColorSpace.js";
import { type Matrix3, multiplyMatrix } from "./matrix.js";

// §19 sample code (#color-conversion-code) `lin_2020` / `gam_2020`,
// https://www.w3.org/TR/2026/CRD-css-color-4-20261207/
/**
 * Pure 2.4 power curve: the Rec. ITU-R BT.1886 reference EOTF with black lift
 * 0 and gain 1, defined over the extended range. This revision of the spec
 * does not use the BT.2020 alpha/beta piecewise curve.
 */
const TRANSFER_EXPONENT = 2.4;

/**
 * Primaries to XYZ (D65, no chromatic adaptation) and back, from
 * `lin_2020_to_XYZ` and `XYZ_to_lin_2020`, as exact fractions.
 */
const LIN_2020_TO_XYZ: Matrix3 = [
  [63426534 / 99577255, 20160776 / 139408157, 47086771 / 278816314],
  [26158966 / 99577255, 472592308 / 697040785, 8267143 / 139408157],
  [0 / 1, 19567812 / 697040785, 295819943 / 278816314],
];

const XYZ_TO_LIN_2020: Matrix3 = [
  [30757411 / 17917100, -6372589 / 17917100, -4539589 / 17917100],
  [-19765991 / 29648200, 47925759 / 29648200, 467509 / 29648200],
  [792561 / 44930125, -1921689 / 44930125, 42328811 / 44930125],
];

/** Negative values mirror on the origin (extended range). */
function decode(value: number): number {
  return Math.sign(value) * Math.abs(value) ** TRANSFER_EXPONENT;
}

function encode(value: number): number {
  return Math.sign(value) * Math.abs(value) ** (1 / TRANSFER_EXPONENT);
}

/**
 * Gamma-encoded Rec. 2020 (ITU-R BT.2020-2). CSS Color 4 §10.8
 * (#predefined-rec2020). No public linear form, so the transfer function and
 * matrix both live here. Bounded to [0, 1] per channel.
 */
export const rec2020: ColorSpace<
  "rec2020",
  readonly ["r", "g", "b"],
  "xyz-d65"
> = {
  id: "rec2020",
  channels: ["r", "g", "b"],
  ranges: [
    [0, 1],
    [0, 1],
    [0, 1],
  ],
  base: "xyz-d65",
  gamut: "bounded",
  toBase: ([r, g, b]) =>
    multiplyMatrix(LIN_2020_TO_XYZ, [decode(r), decode(g), decode(b)]),
  fromBase: (coords) => {
    const [r, g, b] = multiplyMatrix(XYZ_TO_LIN_2020, coords);
    return [encode(r), encode(g), encode(b)];
  },
};
