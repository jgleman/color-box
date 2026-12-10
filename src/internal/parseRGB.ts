import type { RGBColor } from "../types.js";
import {
  clamp,
  isNumberOrPercentage,
  parseAlpha,
  splitColorArguments,
} from "./cssNumber.js";

const MAX_CHANNEL = 255;

/**
 * Parses an RGB channel (a number 0–255, or a percentage of 255), clamped to 0–255 as
 * CSS does.
 *
 * @returns the channel, or null if the value is not a number or percentage
 */
function parseChannel(value: string): number | null {
  if (!isNumberOrPercentage(value)) return null;
  const channel = value.endsWith("%")
    ? (parseFloat(value) / 100) * MAX_CHANNEL
    : parseFloat(value);
  return clamp(channel, 0, MAX_CHANNEL);
}

/**
 * @returns the parsed color, or null if the string does not have 3 channels plus an
 * optional alpha, each a CSS number or percentage
 */
export function parseRGB(rgbAsString: string): RGBColor | null {
  const parts = splitColorArguments(rgbAsString);
  if (!parts) return null;

  const r = parseChannel(parts[0]);
  const g = parseChannel(parts[1]);
  const b = parseChannel(parts[2]);
  const a = parts[3] === undefined ? undefined : parseAlpha(parts[3]);
  if (r === null || g === null || b === null || a === null) return null;

  return { r, g, b, a };
}
