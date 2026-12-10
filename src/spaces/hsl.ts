import type { ColorSpace } from "./ColorSpace.js";
import { normalizeHue, rgbToHue } from "./hue.js";
import { powerlessToMissing } from "./powerless.js";

const PERCENT = 100;
const DEGREES_PER_TURN = 360;
const HALF_TURN = 180;
const HUE_SECTOR = 30;
const HUE_SECTORS = 12;
/**
 * §7.2 rgbToHsl `epsilon = 1 / 100000`, on the spec's 0-1 lightness scale
 * (the sample code comments "max Sat is 1, in this code").
 */
const LIGHTNESS_EPSILON = 1 / 100000;

/**
 * hsl to srgb, §7.1 `hslToRgb` (#hsl-to-rgb). Takes our 0-100 scales and any
 * hue; the spec code expects hue in [0, 360), so it is normalised first.
 */
export function hslToSrgb(
  hue: number,
  saturation: number,
  lightness: number,
): [number, number, number] {
  const h = normalizeHue(hue);
  const s = saturation / PERCENT;
  const l = lightness / PERCENT;
  const channel = (n: number): number => {
    const k = (n + h / HUE_SECTOR) % HUE_SECTORS;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [channel(0), channel(8), channel(4)];
}

/**
 * HSL, the cylindrical form of srgb. CSS Color 4 §7 (#the-hsl-notation);
 * conversion code §7.1 `hslToRgb` and §7.2 `rgbToHsl`. Saturation and
 * lightness are on the CSS 0-100 reference scale. Bounded via srgb.
 *
 * `fromBase` follows §7.2 with two points worth knowing:
 * - When lightness is within epsilon of 0 or 1 the spec code sets saturation
 *   to 0, so extended-range srgb such as `[2, -2, 0]` loses its colorfulness.
 *   Lossy but finite; documented, not an error.
 * - Negative saturation (wide-gamut input) is normalised: hue + 180 and
 *   abs(saturation).
 * The spec's NaN hue (achromatic) is replaced by a numeric hue, then
 * `powerlessToMissing` sets it to `null` (the single place the s <= 0.001
 * threshold lives).
 */
export const hsl: ColorSpace<"hsl", readonly ["h", "s", "l"], "srgb"> = {
  id: "hsl",
  channels: ["h", "s", "l"],
  ranges: [
    [0, DEGREES_PER_TURN],
    [0, PERCENT],
    [0, PERCENT],
  ],
  base: "srgb",
  gamut: "bounded-via-srgb",
  toBase: ([h, s, l]) => hslToSrgb(h, s, l),
  fromBase: ([red, green, blue]) => {
    const max = Math.max(red, green, blue);
    const min = Math.min(red, green, blue);
    const lightness = (min + max) / 2;
    const delta = max - min;
    let hue = 0;
    let saturation = 0;
    if (delta !== 0) {
      const isDegenerate =
        Math.abs(lightness) <= LIGHTNESS_EPSILON ||
        Math.abs(1 - lightness) < LIGHTNESS_EPSILON;
      saturation = isDegenerate
        ? 0
        : (max - lightness) / Math.min(lightness, 1 - lightness);
      hue = rgbToHue(red, green, blue);
    }
    if (saturation < 0) {
      hue = normalizeHue(hue + HALF_TURN);
      saturation = Math.abs(saturation);
    }
    return powerlessToMissing("hsl", [
      hue,
      saturation * PERCENT,
      lightness * PERCENT,
    ]);
  },
};
