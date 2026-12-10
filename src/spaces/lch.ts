import type { ColorSpace } from "./ColorSpace.js";
import { normalizeHue } from "./hue.js";
import { powerlessToMissing } from "./powerless.js";

const DEGREES_PER_HALF_TURN = 180;
const DEGREES_PER_TURN = 360;

/**
 * Polar form of Lab. CSS Color 4 §9.3 (#specifying-lab-lch); conversion code
 * from §19 `Lab_to_LCH` and `LCH_to_Lab`. Unbounded: C is nominally 0-150 and
 * h 0-360 (the reference ranges), but negative C and any hue are stored as
 * given.
 *
 * `fromBase` always computes a finite hue, then `powerlessToMissing` turns it
 * into `null` (and zeroes C) at or below the §9.3 epsilon. This replaces the
 * spec code's `hue = NaN`, so NaN never leaves this file.
 */
export const lch: ColorSpace<"lch", readonly ["l", "c", "h"], "lab"> = {
  id: "lch",
  channels: ["l", "c", "h"],
  ranges: [
    [0, 100],
    [0, 150],
    [0, DEGREES_PER_TURN],
  ],
  base: "lab",
  gamut: "unbounded",
  toBase: ([l, c, h]) => {
    const radians = (h * Math.PI) / DEGREES_PER_HALF_TURN;
    return [l, c * Math.cos(radians), c * Math.sin(radians)];
  },
  fromBase: ([l, a, b]) => {
    const chroma = Math.sqrt(a ** 2 + b ** 2);
    const hue = normalizeHue(
      (Math.atan2(b, a) * DEGREES_PER_HALF_TURN) / Math.PI,
    );
    return powerlessToMissing("lch", [l, chroma, hue]);
  },
};
