import type { ColorSpace } from "./ColorSpace.js";
import { normalizeHue } from "./hue.js";
import { powerlessToMissing } from "./powerless.js";

const DEGREES_PER_HALF_TURN = 180;
const DEGREES_PER_TURN = 360;

/**
 * OKLCH, the polar form of OKLab. CSS Color 4 §9.4 (#ok-lab); conversion
 * from the §19 sample code (#color-conversion-code) `OKLab_to_OKLCH` and
 * `OKLCH_to_OKLab`. Unbounded, like oklab.
 */
export const oklch: ColorSpace<"oklch", readonly ["l", "c", "h"], "oklab"> = {
  id: "oklch",
  channels: ["l", "c", "h"],
  ranges: [
    [0, 1],
    [0, 0.4],
    [0, DEGREES_PER_TURN],
  ],
  base: "oklab",
  gamut: "unbounded",
  toBase: ([l, chroma, hue]) => {
    // A negative chroma is not clamped: it points the opposite way (§4.4.1).
    const radians = (hue * Math.PI) / DEGREES_PER_HALF_TURN;
    return [l, chroma * Math.cos(radians), chroma * Math.sin(radians)];
  },
  fromBase: ([l, a, b]) => {
    const hue = normalizeHue(
      (Math.atan2(b, a) * DEGREES_PER_HALF_TURN) / Math.PI,
    );
    // The spec code sets the hue to NaN when powerless; we return `null`
    // (none) from powerlessToMissing, which also zeroes the chroma.
    return powerlessToMissing("oklch", [l, Math.hypot(a, b), hue]);
  },
};
