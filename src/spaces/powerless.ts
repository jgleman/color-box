/*
 * Powerless hue rules for the polar spaces (hsl, hwb, lch, oklch), decided
 * once here and applied by each polar space's `fromBase`.
 *
 * Every citation refers to the pinned revision, CSS Color 4 W3C Candidate
 * Recommendation Draft of 7 December 2026:
 * https://www.w3.org/TR/2026/CRD-css-color-4-20261207/
 *
 * §4.4.1 "Powerless Color Components" (#powerless): when conversion produces a
 * powerless hue, the hue becomes missing (`none`, our `null`) and the
 * colorfulness component is set to 0 "to avoid amplifying floating-point
 * noise". Negative colorfulness is not clamped. For hwb, W + B is instead
 * topped up to 100.
 *
 * `powerlessToMissing` follows the §19 sample code function of the same name
 * (#color-conversion-code), line for line. All thresholds are on our channel
 * scales, which equal the spec's reference ranges: hsl s and hwb w/b 0-100,
 * lch C as in lab, oklch C as in oklab.
 */

type Channel = number | null;

export type PolarSpaceId = "hsl" | "hwb" | "lch" | "oklch";

export type PolarCoords = [Channel, Channel, Channel];

/**
 * The colorfulness at or below which (hwb: the W + B at or above which) a
 * converted hue is powerless.
 */
export const POWERLESS_EPSILON = {
  // §7 hsl table (#prr-hsl) "Powerless hue ε: S <= 0.001"; §19
  // powerlessToMissing `if (sat <= 0.001) {`. §7.2 rgbToHsl (#rgb-to-hsl)
  // writes the same threshold on a 0-1 scale:
  // `let epsilon = 1 / 100000;   // max Sat is 1, in this code` with
  // `if (sat <= epsilon) {`, and 1/100000 * 100 = 0.001.
  hsl: 0.001,
  // §8 hwb table (#prr-hwb) "Powerless hue ε: W + B >= 99.999"; §19
  // powerlessToMissing `if (white + black >= 99.999) {`. §8.2 rgbToHwb
  // (#rgb-to-hwb) writes it on a 0-1 scale:
  // `let epsilon = 1 / 100000;  // account for multiply by 100` with
  // `if (white + black >= 1 - epsilon) {`.
  hwb: 99.999,
  // §9.3 lch table (#prr-lch) "Powerless hue ε: C <= 0.0015"; §19 Lab_to_LCH
  // `var epsilon = 0.0015;` with `if (chroma <= epsilon) {`; §19
  // powerlessToMissing `if (chroma <= 0.0015) {`.
  lch: 0.0015,
  // §9.4 oklch table (#prr-oklch) "Powerless hue ε: C <= 0.000004"; §19
  // OKLab_to_OKLCH `var epsilon = 0.000004;` with `if (chroma <= epsilon) {`;
  // §19 powerlessToMissing `if (chroma <= 0.000004) {`. Confirmed verbatim in
  // all three places.
  oklch: 0.000004,
} as const;

/** Highest hwb W + B: at 100 the color is already exactly achromatic. */
const HWB_ACHROMATIC_SUM = 100;

/**
 * Apply the powerless-hue rule of `space` to converted coords.
 *
 * When the hue is powerless it becomes `null`, and positive colorfulness
 * (hsl s, lch/oklch C) becomes 0; for hwb, a W + B in [99.999, 100) is topped
 * up to exactly 100. A `null` colorfulness counts as 0 and stays `null`.
 * Call this only on the output of a conversion: a hue the user wrote
 * explicitly is stored as given (§4.4.1).
 *
 * @param space the polar space the coords are in
 * @param coords coords on our channel scales, in the space's channel order
 * @returns a new coords array; the input is not modified
 */
export function powerlessToMissing(
  space: PolarSpaceId,
  coords: readonly [Channel, Channel, Channel],
): PolarCoords {
  const out: PolarCoords = [coords[0], coords[1], coords[2]];
  switch (space) {
    case "hsl":
      return clearHue(out, 0, 1, POWERLESS_EPSILON.hsl);
    case "hwb":
      return clearHwbHue(out);
    case "lch":
      return clearHue(out, 2, 1, POWERLESS_EPSILON.lch);
    case "oklch":
      return clearHue(out, 2, 1, POWERLESS_EPSILON.oklch);
  }
}

function clearHue(
  out: PolarCoords,
  hueIndex: 0 | 2,
  chromaIndex: 1,
  epsilon: number,
): PolarCoords {
  // §19: `let chroma = out[1] === null ? 0 : out[1];`
  const chroma = out[chromaIndex] ?? 0;
  if (chroma > epsilon) return out;
  out[hueIndex] = null;
  // §4.4.1: "Negative values are not clamped to zero, this value is only set
  // to zero when it is larger than zero but smaller or equal to ε."
  if (chroma > 0) out[chromaIndex] = 0;
  return out;
}

function clearHwbHue(out: PolarCoords): PolarCoords {
  const [, white, black] = out;
  const sum = (white ?? 0) + (black ?? 0);
  if (sum < POWERLESS_EPSILON.hwb) return out;
  out[0] = null;
  if (sum >= HWB_ACHROMATIC_SUM) return out;
  // §4.4.1 hwb steps / §19 powerlessToMissing: make W + B exactly 100,
  // adjusting B unless only W is present.
  if (white === null) {
    out[2] = HWB_ACHROMATIC_SUM;
  } else if (black === null) {
    out[1] = HWB_ACHROMATIC_SUM;
  } else {
    out[2] = HWB_ACHROMATIC_SUM - white;
  }
  return out;
}
