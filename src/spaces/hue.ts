const DEGREES_PER_TURN = 360;
const DEGREES_PER_SIXTH = 60;

/**
 * Wrap an angle in degrees to [0, 360).
 *
 * A tiny negative angle gains 360 and can round up to exactly 360 in double
 * precision; that is mapped to 0 so the result is always below 360.
 */
export function normalizeHue(degrees: number): number {
  let hue = degrees % DEGREES_PER_TURN;
  if (hue < 0) hue += DEGREES_PER_TURN;
  if (hue >= DEGREES_PER_TURN) return 0;
  // Adding 0 turns -0 into 0.
  return hue + 0;
}

/**
 * Hue in degrees of an srgb triple, from §8.2 `rgbToHue`
 * (#rgb-to-hwb). Returns 0 for achromatic input, where the spec code returns
 * NaN; `powerlessToMissing` turns that case into `null`.
 */
export function rgbToHue(red: number, green: number, blue: number): number {
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  if (delta === 0) return 0;
  let hue: number;
  if (max === red) hue = (green - blue) / delta + (green < blue ? 6 : 0);
  else if (max === green) hue = (blue - red) / delta + 2;
  else hue = (red - green) / delta + 4;
  return normalizeHue(hue * DEGREES_PER_SIXTH);
}
