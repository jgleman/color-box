import type { HSLColor } from "../types.js";
import {
  CSS_NUMBER,
  clamp,
  isNumberOrPercentage,
  parseAlpha,
  splitColorArguments,
} from "./cssNumber.js";

// A CSS <number> followed by an optional angle unit.
// "grad" is listed before "rad" so the alternation can't stop early on "grad".
const HUE_PATTERN = new RegExp(`^(${CSS_NUMBER})(deg|grad|rad|turn)?$`, "i");

const DEGREES_PER_UNIT: Record<string, number> = {
  deg: 1,
  grad: 180 / 200,
  rad: 180 / Math.PI,
  turn: 360,
};

/**
 * Parses a CSS hue into degrees wrapped to [0, 360). Unitless hues are degrees.
 *
 * @returns the hue in degrees, or null if the hue is not a valid CSS hue
 */
function parseHue(hue: string): number | null {
  const match = hue.match(HUE_PATTERN);
  if (!match) return null;

  const unit = (match[2] ?? "deg").toLowerCase();
  const degrees = parseFloat(match[1]) * DEGREES_PER_UNIT[unit];
  // JS % keeps the dividend's sign, so add 360 before the second % to wrap negatives.
  return ((degrees % 360) + 360) % 360;
}

/**
 * Parses HSL saturation or lightness into 0–1, clamped as CSS does. Both `50%` and the
 * CSS Color 4 unitless form `50` mean 50%.
 *
 * @returns the value, or null if it is not a number or percentage
 */
function parseSaturationOrLightness(value: string): number | null {
  if (!isNumberOrPercentage(value)) return null;
  return clamp(parseFloat(value) / 100, 0, 1);
}

/**
 * @returns the parsed color, or null if the string does not have a valid hue, saturation
 * and lightness plus an optional alpha
 */
export function parseHSL(hslAsString: string): HSLColor | null {
  const parts = splitColorArguments(hslAsString);
  if (!parts) return null;

  const h = parseHue(parts[0]);
  const s = parseSaturationOrLightness(parts[1]);
  const l = parseSaturationOrLightness(parts[2]);
  const a = parts[3] === undefined ? undefined : parseAlpha(parts[3]);
  if (h === null || s === null || l === null || a === null) return null;

  return { h, s, l, a };
}
