/*
 * Interpolating two colors per CSS Color 4 §13 (#interpolation), W3C
 * Candidate Recommendation Draft of 7 December 2026:
 * https://www.w3.org/TR/2026/CRD-css-color-4-20261207/
 *
 * What the pinned revision says, read verbatim before this was written:
 *
 * Order of steps (§13, numbered list): "1. checking the two colors for
 * analogous components and analogous sets which will be carried forward;
 * 2. (if conversion is required) changing any powerless components to
 * missing values; 3. (if required) converting them both to a given color
 * space [the interpolation color space]; 4. (if required) re-inserting
 * carried forward values in the converted colors; 5. fill in missing
 * components with the other color's component values; 6. (if required)
 * fixing up the hues, depending on the selected <hue-interpolation-method>;
 * 7. changing the color components to premultiplied form; 8. linearly
 * interpolating each component ... separately; 9. undoing premultiplication."
 * So missing components are classified on the *original* colors, before
 * powerless handling and before conversion turns `none` into 0, and put back
 * after conversion (§13.4: "the identification of carried-forward components
 * must be performed before any powerless component handling").
 *
 * Powerless vs `none`: a powerless component is turned into a missing one
 * only "if conversion is required" (step 2), i.e. when the color is not
 * already in the interpolation space. Because step 1 came first, a
 * component made missing that way is not carried forward: it converts as
 * 0 like any other missing component. Without conversion a powerless
 * component "acts as normal" (§4.4.1), so an explicitly written hue on a
 * gray is interpolated (WPT: `color-mix(in oklch, oklch(1 0 40deg),
 * oklch(1 0 60deg))` is `oklch(1 0 50)`). Conversion into a polar space
 * still produces `none` hues (§13.6 note); `convert` does that.
 *
 * Analogous components (§13.4 table): Reds r, x; Greens g, y; Blues b, z;
 * Lightness L; Colorfulness C, S; Hue H; Opponent a; Opponent b; Alpha.
 * "The XYZ spaces are considered super-saturated RGB spaces"; hsl S is
 * Colorfulness; "The Whiteness and Blackness components of HWB have no
 * analogs in other color spaces." A missing analogous component is carried
 * forward individually.
 *
 * Analogous sets (§13.4, #analogous-set): "for any two color spaces, the
 * components that remain after removing all analogous components form an
 * analogous set of components." "If every component of an analogous set
 * in the original color is a missing component, they are all carried
 * forward and re-inserted in the corresponding analogous set of the
 * interpolation color space." Example: lab(50% none none) to lch gives
 * lch(50% none none); rgb(none none none / 50%) to oklab gives
 * oklab(none none none / 50%).
 *
 * Alpha (§13.4, §13.5): alpha is its own analogous component, carried and
 * filled like the others, and premultiplication uses the filled value. If
 * the alpha is none, nothing is premultiplied; a none component stays none;
 * polar hues are never premultiplied; un-premultiplying is skipped when the
 * interpolated alpha is 0 or none. "If both colors are missing a given
 * component, the interpolated color will also be missing that component."
 */
import type { Channel, ChannelTuple } from "../spaces/ColorSpace.js";
import { normalizeHue } from "../spaces/hue.js";
import type { ColorSpaceId } from "../spaces/index.js";
import { type PolarSpaceId, powerlessToMissing } from "../spaces/powerless.js";
import type { ColorRecord } from "./ColorRecord.js";
import { convert } from "./convert.js";

/** §13.6 `<hue-interpolation-method>`, without the `hue` keyword. */
export type HueInterpolation =
  | "shorter"
  | "longer"
  | "increasing"
  | "decreasing";

/** The rows of the §13.4 analogous components table (alpha aside). */
type Category =
  | "reds"
  | "greens"
  | "blues"
  | "lightness"
  | "colorfulness"
  | "hue"
  | "opponentA"
  | "opponentB";

type Categories = readonly [Category | null, Category | null, Category | null];

const RGB: Categories = ["reds", "greens", "blues"];
const LAB: Categories = ["lightness", "opponentA", "opponentB"];
const LCH: Categories = ["lightness", "colorfulness", "hue"];

/**
 * Each space's channels by §13.4 category, in channel order; `null` for a
 * channel with no analog (hwb whiteness and blackness). Keyed by every
 * registered id, so a new space fails `tsc` until it is classified.
 */
const CATEGORIES: { readonly [Id in ColorSpaceId]: Categories } = {
  srgb: RGB,
  "srgb-linear": RGB,
  "display-p3": RGB,
  "display-p3-linear": RGB,
  "a98-rgb": RGB,
  "prophoto-rgb": RGB,
  rec2020: RGB,
  // "the XYZ spaces are considered super-saturated RGB spaces"
  "xyz-d65": RGB,
  "xyz-d50": RGB,
  lab: LAB,
  oklab: LAB,
  lch: LCH,
  oklch: LCH,
  hsl: ["hue", "colorfulness", "lightness"],
  hwb: ["hue", null, null],
};

const POLAR_SPACES: ReadonlySet<string> = new Set<PolarSpaceId>([
  "hsl",
  "hwb",
  "lch",
  "oklch",
]);

const DEGREES_PER_TURN = 360;
const HALF_TURN = 180;
const MIN_ALPHA = 0;
const MAX_ALPHA = 1;

/** Whether `id` is one of the §13.3 `<polar-color-space>`s. */
export function isPolarSpace(id: string): id is PolarSpaceId {
  return POLAR_SPACES.has(id);
}

/** Index of the hue channel of `space`, or -1 for rectangular spaces. */
function hueIndex(space: ColorSpaceId): number {
  return CATEGORIES[space].indexOf("hue");
}

/**
 * §13 step 1: which channels of `target` must be `none` after conversion,
 * from the missing channels of `coords` (in `source`).
 */
function carriedForward(
  source: ColorSpaceId,
  coords: ChannelTuple,
  target: ColorSpaceId,
): [boolean, boolean, boolean] {
  const sourceCategories = CATEGORIES[source];
  const targetCategories = CATEGORIES[target];
  const carried: [boolean, boolean, boolean] = [false, false, false];

  const targetSet: number[] = [];
  targetCategories.forEach((category, i) => {
    const analog = category === null ? -1 : sourceCategories.indexOf(category);
    if (analog === -1) targetSet.push(i);
    else carried[i] = coords[analog] === null;
  });

  const sourceSet = coords.filter(
    (_, j) =>
      sourceCategories[j] === null ||
      !targetCategories.includes(sourceCategories[j]),
  );
  // An empty set must not count as "every component missing". The two
  // sets always have the same size: each space has at most one channel per
  // category, so analogous channels pair one to one.
  if (sourceSet.length > 0 && sourceSet.every((c) => c === null)) {
    for (const i of targetSet) carried[i] = true;
  }
  return carried;
}

/**
 * §13 steps 1-4: express `record` in the interpolation space `space`,
 * keeping missing components that have an analog (or a fully missing
 * analogous set) as `none` instead of the 0 that conversion gives them.
 * A record already in `space` is used as stored, powerless hue included.
 *
 * @throws RangeError when a converted channel is not finite
 */
export function toInterpolationSpace(
  record: ColorRecord,
  space: ColorSpaceId,
): ColorRecord {
  if (record.space === space) {
    return { space, coords: [...record.coords], alpha: record.alpha };
  }
  const carried = carriedForward(record.space, record.coords, space);
  const source = isPolarSpace(record.space)
    ? powerlessToMissing(record.space, record.coords)
    : record.coords;
  const converted = convert(
    { space: record.space, coords: source, alpha: record.alpha },
    space,
  );
  const coords = converted.coords.map((c, i) =>
    carried[i] ? null : c,
  ) as unknown as ChannelTuple;
  return { space, coords, alpha: converted.alpha };
}

/**
 * §13.6 hue fix-up. Both hues are first normalised to [0, 360) (the spec's
 * pseudo-code assumes that range; stored hues may lie outside it), then one
 * of them may gain 360 so that interpolating from the first to the second
 * follows the chosen arc.
 */
export function fixHues(
  first: number,
  second: number,
  method: HueInterpolation,
): [number, number] {
  let h1 = normalizeHue(first);
  let h2 = normalizeHue(second);
  const delta = h2 - h1;
  switch (method) {
    // §13.6.1: θ₂ - θ₁ in [-180, 180]
    case "shorter":
      if (delta > HALF_TURN) h1 += DEGREES_PER_TURN;
      else if (delta < -HALF_TURN) h2 += DEGREES_PER_TURN;
      break;
    // §13.6.2: θ₂ - θ₁ in (-360, -180] or [180, 360)
    case "longer":
      if (delta > 0 && delta < HALF_TURN) h1 += DEGREES_PER_TURN;
      else if (delta > -HALF_TURN && delta <= 0) h2 += DEGREES_PER_TURN;
      break;
    // §13.6.3: θ₂ - θ₁ in [0, 360)
    case "increasing":
      if (h2 < h1) h2 += DEGREES_PER_TURN;
      break;
    // §13.6.4: θ₂ - θ₁ in (-360, 0]
    case "decreasing":
      if (h1 < h2) h1 += DEGREES_PER_TURN;
      break;
  }
  return [h1, h2];
}

/** §13 step 5: a `none` on one side takes the other side's value. */
function fill(own: Channel, other: Channel): Channel {
  return own ?? other;
}

/** §13.5: premultiply (`divide` false) or undo it (`divide` true). */
function premultiply(
  coords: Channel[],
  alpha: Channel,
  hue: number,
  divide: boolean,
): Channel[] {
  // "If the alpha value is none, the premultiplied value is the
  // un-premultiplied value"; undoing is also skipped for alpha 0, which
  // would divide by zero (§19 `rectangular_un_premultiply`).
  if (alpha === null || (divide && alpha === 0)) return coords;
  return coords.map((c, i) => {
    if (c === null || i === hue) return c;
    return divide ? c / alpha : c * alpha;
  });
}

/**
 * §13.2 color progress: `start * (1 - progress) + end * progress`, which
 * gives each endpoint exactly at progress 0 and 1. Equal endpoints return
 * themselves, so two opaque colors mix to an alpha of exactly 1 rather
 * than 1 minus float noise. `none` only remains when both sides are none.
 */
function lerp(start: Channel, end: Channel, progress: number): Channel {
  if (start === null || end === null) return null;
  if (start === end) return start;
  return start * (1 - progress) + end * progress;
}

/**
 * Interpolate two colors in `space` per CSS Color 4 §13: carry forward
 * missing analogous components and sets, fill `none` from the other color,
 * fix up hues (polar spaces only), and interpolate premultiplied by alpha.
 *
 * @param progress - how far from `a` towards `b`, 0 to 1 (§13.2 "color
 *   progress": the amount of `b`); not validated here
 * @returns a new record in `space`; a hue result is normalised to
 *   [0, 360) and alpha stays within [0, 1]
 * @throws RangeError when a conversion gives a non-finite value
 */
export function interpolate(
  a: ColorRecord,
  b: ColorRecord,
  progress: number,
  space: ColorSpaceId,
  method: HueInterpolation,
): ColorRecord {
  const start = toInterpolationSpace(a, space);
  const end = toInterpolationSpace(b, space);
  const hue = hueIndex(space);

  const startCoords = start.coords.map((c, i) => fill(c, end.coords[i]));
  const endCoords = end.coords.map((c, i) => fill(c, start.coords[i]));
  const startAlpha = fill(start.alpha, end.alpha);
  const endAlpha = fill(end.alpha, start.alpha);

  if (hue !== -1) {
    const [h1, h2] = [startCoords[hue], endCoords[hue]];
    if (h1 !== null && h2 !== null) {
      [startCoords[hue], endCoords[hue]] = fixHues(h1, h2, method);
    }
  }

  const startPremultiplied = premultiply(startCoords, startAlpha, hue, false);
  const endPremultiplied = premultiply(endCoords, endAlpha, hue, false);
  const mixed = startPremultiplied.map((c, i) =>
    lerp(c, endPremultiplied[i], progress),
  );
  let alpha = lerp(startAlpha, endAlpha, progress);
  // Both alphas are in [0, 1], so only float rounding could step outside.
  if (alpha !== null) alpha = Math.min(MAX_ALPHA, Math.max(MIN_ALPHA, alpha));

  const coords = premultiply(mixed, alpha, hue, true);
  if (hue !== -1) {
    const h = coords[hue];
    if (h !== null) coords[hue] = normalizeHue(h);
  }
  return { space, coords: coords as unknown as ChannelTuple, alpha };
}
