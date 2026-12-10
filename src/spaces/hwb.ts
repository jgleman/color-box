import type { ColorSpace } from "./ColorSpace.js";
import { hslToSrgb } from "./hsl.js";
import { rgbToHue } from "./hue.js";
import { powerlessToMissing } from "./powerless.js";

const PERCENT = 100;
const DEGREES_PER_TURN = 360;
const FULL_SATURATION = 100;
const HALF_LIGHTNESS = 50;

/**
 * HWB, hue with whiteness and blackness mixed in. CSS Color 4 §8
 * (#the-hwb-notation); conversion code §8.1 `hwbToRgb` and §8.2 `rgbToHwb`.
 * Whiteness and blackness are on the CSS 0-100 reference scale. Bounded via
 * srgb.
 *
 * `fromBase` computes a numeric hue (the spec code gives NaN when
 * achromatic); `powerlessToMissing` then applies the w + b >= 99.999 rule,
 * including topping B up so w + b is exactly 100.
 */
export const hwb: ColorSpace<"hwb", readonly ["h", "w", "b"], "srgb"> = {
  id: "hwb",
  channels: ["h", "w", "b"],
  ranges: [
    [0, DEGREES_PER_TURN],
    [0, PERCENT],
    [0, PERCENT],
  ],
  base: "srgb",
  gamut: "bounded-via-srgb",
  toBase: ([h, whiteness, blackness]) => {
    const white = whiteness / PERCENT;
    const black = blackness / PERCENT;
    // §8.1: at or past 100% combined the color is the gray w / (w + b).
    if (white + black >= 1) {
      const gray = white / (white + black);
      return [gray, gray, gray];
    }
    const [red, green, blue] = hslToSrgb(h, FULL_SATURATION, HALF_LIGHTNESS);
    const scale = 1 - white - black;
    return [red * scale + white, green * scale + white, blue * scale + white];
  },
  fromBase: ([red, green, blue]) => {
    const hue = rgbToHue(red, green, blue);
    const white = Math.min(red, green, blue);
    const black = 1 - Math.max(red, green, blue);
    return powerlessToMissing("hwb", [hue, white * PERCENT, black * PERCENT]);
  },
};
