import type { ColorSpace } from "./ColorSpace.js";

/**
 * CIE XYZ with the D65 white point. The hub of the conversion graph, so it
 * has no base space and both conversions are the identity.
 *
 * CSS Color 4 §10.9 (#predefined-xyz). `color(xyz ...)` is an alias of this
 * space. Unbounded: any finite XYZ is in gamut. The 0-1 reference range is the
 * nominal range of Y for reflective colors, not a limit.
 */
export const xyzD65: ColorSpace<"xyz-d65", readonly ["x", "y", "z"], null> = {
  id: "xyz-d65",
  channels: ["x", "y", "z"],
  ranges: [
    [0, 1],
    [0, 1],
    [0, 1],
  ],
  base: null,
  gamut: "unbounded",
  toBase: ([x, y, z]) => [x, y, z],
  fromBase: ([x, y, z]) => [x, y, z],
};
