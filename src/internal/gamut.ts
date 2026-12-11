import type {
  Channel,
  ChannelRange,
  ChannelTuple,
  NumericTuple,
} from "../spaces/ColorSpace.js";
import { normalizeHue } from "../spaces/hue.js";
import {
  type ColorSpaceId,
  getColorSpace,
  type RegisteredColorSpace,
} from "../spaces/index.js";
import type { ColorRecord } from "./ColorRecord.js";
import { convert, noneAsZero } from "./convert.js";

/*
 * Gamut checks and CSS gamut mapping, CSS Color 4 §14
 * (https://www.w3.org/TR/2026/CRD-css-color-4-20261207/#gamut-mapping).
 *
 * In the pinned revision §14.2.1 (#binary-search-gamut-map-with-local-minde)
 * describes "Binary Search Gamut Mapping with Local MINDE" and §14.2.2
 * (#pseudo-binsearch) gives its pseudocode, which `toGamut` follows step for
 * step (two reorderings that change no result are noted in
 * `mapInto`). colorjs.io 0.7.1 `toGamut({ method: "css" })`
 * (`toGamutCSS`), the source of our fixtures, implements the same pseudocode.
 */

/**
 * Default `inGamut` tolerance, in channel units of the space the bounds are
 * checked in (0-1 for every bounded space; srgb for hsl and hwb).
 *
 * 0.000075 is colorjs.io's default (`inGamut.js` `ε`), so results agree with
 * the library our fixtures come from. It sits far above conversion noise
 * (~1e-15, up to ~1e-7 near 0 through the rec2020 and a98 gamma curves) and
 * far below one 8-bit step (1/255 ~ 0.0039), so a color it accepts is
 * indistinguishable from one exactly in gamut.
 */
export const DEFAULT_GAMUT_EPSILON = 0.000075;

/**
 * §14.2.1: "For the OkLCh color space, one JND is an OkLCh difference of
 * 0.02."
 */
const JND = 0.02;
/**
 * §14.2.2 `let epsilon be 0.0001`: the search stops when the chroma interval
 * is this narrow, or when a clipped color is this close below one JND.
 */
const SEARCH_EPSILON = 0.0001;
const HALF_TURN = 180;
const HUE_CHANNEL = "h";

/** §14.2.2 returns `oklab(1 0 0)` / `oklab(0 0 0)` for L out of range. */
const OKLAB_WHITE: ColorRecord = {
  space: "oklab",
  coords: [1, 0, 0],
  alpha: 1,
};
const OKLAB_BLACK: ColorRecord = {
  space: "oklab",
  coords: [0, 0, 0],
  alpha: 1,
};

/**
 * deltaEOK, CSS Color 4 §20.3 (#color-difference-OK): the Euclidean distance
 * between two colors in oklab. Both are converted to oklab first; `none`
 * counts as 0 and alpha is ignored.
 *
 * @throws TypeError when either record's space is not registered
 * @throws RangeError when a conversion to oklab is not finite
 */
export function deltaEOK(a: ColorRecord, b: ColorRecord): number {
  const [l1, a1, b1] = noneAsZero(convert(a, "oklab").coords);
  const [l2, a2, b2] = noneAsZero(convert(b, "oklab").coords);
  // The spec's root sum of squares, not Math.hypot, to match it bit for bit.
  return Math.sqrt((l1 - l2) ** 2 + (a1 - a2) ** 2 + (b1 - b2) ** 2);
}

/**
 * The space whose channel ranges bound `space`, or `null` when unbounded.
 * §14.2.2: "For HSL and HWB, [inGamut] returns true if the color is inside
 * the gamut of sRGB."
 */
function boundingSpace(
  space: RegisteredColorSpace,
): RegisteredColorSpace | null {
  switch (space.gamut) {
    case "bounded":
      return space;
    case "bounded-via-srgb":
      return getColorSpace("srgb");
    case "unbounded":
      return null;
  }
}

type Ranges = RegisteredColorSpace["ranges"];

function isWithin(coords: NumericTuple, ranges: Ranges, epsilon: number) {
  return coords.every(
    (c, i) => c >= ranges[i][0] - epsilon && c <= ranges[i][1] + epsilon,
  );
}

function clampTo(value: number, [min, max]: ChannelRange): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * §14.2.2 `clip(color)`: clamp each channel to its reference range. Also
 * turns `-0` into `0`, as `Math.max(0, -0)` is `0`.
 */
function clip(coords: NumericTuple, ranges: Ranges): NumericTuple {
  return [
    clampTo(coords[0], ranges[0]),
    clampTo(coords[1], ranges[1]),
    clampTo(coords[2], ranges[2]),
  ];
}

/**
 * Whether a color is inside the gamut of `space`, allowing each channel to
 * be up to `epsilon` past its bounds. Unbounded spaces (xyz, lab, lch,
 * oklab, oklch) always return true. hsl and hwb are checked in srgb, since
 * their own channels cannot express the srgb cube. `none` counts as 0.
 *
 * @param epsilon tolerance in channel units of the checked space; 0 for
 *   exact bounds. Defaults to {@link DEFAULT_GAMUT_EPSILON}.
 * @throws RangeError when `epsilon` is negative or not finite, or when the
 *   conversion is not finite
 * @throws TypeError when `space` or `record.space` is not registered
 */
export function inGamut(
  record: ColorRecord,
  space: ColorSpaceId,
  epsilon: number = DEFAULT_GAMUT_EPSILON,
): boolean {
  if (!(Number.isFinite(epsilon) && epsilon >= 0)) {
    throw new RangeError(
      `Gamut epsilon must be a finite number >= 0, got ${epsilon}`,
    );
  }
  // Validates the input's space even when the target needs no conversion.
  getColorSpace(record.space);
  const bounds = boundingSpace(getColorSpace(space));
  if (bounds === null) return true;
  const coords = noneAsZero(convert(record, bounds.id).coords);
  return isWithin(coords, bounds.ranges, epsilon);
}

/**
 * The color as oklch with `none` as 0 and chroma >= 0 (§14.2.2
 * `origin_OkLCh`).
 *
 * Conversion never yields C < 0, but a stored oklch color may have it. The
 * spec search would start with `max` < 0 and never run; plan Open question
 * 13 decides to normalise first to |C| at hue + 180, which is the same color
 * (§19 OKLCH_to_OKLab), so it maps as that color written any other way does.
 */
function searchOrigin(record: ColorRecord): NumericTuple {
  const [lightness, chroma, hue] = noneAsZero(convert(record, "oklch").coords);
  if (chroma >= 0) return [lightness, chroma, hue];
  return [lightness, -chroma, normalizeHue(hue + HALF_TURN)];
}

/**
 * §14.2.2 Binary Search Gamut Mapping with Local MINDE, into `bounds` (a
 * bounded RGB space). Returns coords in `bounds`, clipped to its ranges.
 */
function mapInto(
  record: ColorRecord,
  bounds: RegisteredColorSpace,
): NumericTuple {
  const { ranges } = bounds;
  const toBounds = (color: ColorRecord): NumericTuple =>
    noneAsZero(convert(color, bounds.id).coords);
  const inBounds = (coords: NumericTuple): ColorRecord => ({
    space: bounds.id,
    coords,
    alpha: 1,
  });

  // Two deliberate deviations from the §14.2.2 step order, neither of which
  // changes a result beyond float noise:
  // - The spec converts origin_OkLCh; we convert the input directly. Same
  //   color, fewer float steps, so an in-gamut input comes back
  //   bit-identical (relative colorimetric intent, §14.2).
  // - The in-gamut check runs before the lightness checks. A color inside
  //   an RGB gamut has oklch L in [0, 1] and is white or black exactly when
  //   L is 1 or 0 (checked numerically over every bounded space's cube), so
  //   the spec would return the same color; checking first
  //   keeps srgb white `[1, 1, 1]` from picking up noise via oklab.
  // The check is strict, as in §14.2.2 and colorjs; a color within
  // tolerance is caught by the first clip below.
  const direct = toBounds(record);
  if (isWithin(direct, ranges, 0)) return clip(direct, ranges);

  const [lightness, originChroma, hue] = searchOrigin(record);
  if (lightness >= 1) return clip(toBounds(OKLAB_WHITE), ranges);
  if (lightness <= 0) return clip(toBounds(OKLAB_BLACK), ranges);

  const oklchOf = (chroma: number): ColorRecord => ({
    space: "oklch",
    coords: [lightness, chroma, hue],
    alpha: 1,
  });
  let clipped = clip(direct, ranges);
  let delta = deltaEOK(inBounds(clipped), oklchOf(originChroma));
  if (delta < JND) return clipped;

  let min = 0;
  let max = originChroma;
  let isMinInGamut = true;
  while (max - min > SEARCH_EPSILON) {
    const chroma = (min + max) / 2;
    const current = oklchOf(chroma);
    const coords = toBounds(current);
    if (isMinInGamut && isWithin(coords, ranges, 0)) {
      min = chroma;
      continue;
    }
    clipped = clip(coords, ranges);
    delta = deltaEOK(inBounds(clipped), current);
    if (delta >= JND) {
      max = chroma;
      continue;
    }
    if (JND - delta < SEARCH_EPSILON) return clipped;
    isMinInGamut = false;
    min = chroma;
  }
  return clipped;
}

/**
 * For a record already in hsl or hwb, its coords with the hue normalised
 * when every other channel is within the space's own ranges; otherwise
 * `null`. Such a color is always inside srgb (§7.1: each channel is
 * l +- s * min(l, 1 - l), within [0, 1]; §8.1: each lies between w and
 * 1 - b, or is the gray w / (w + b)), so it is in gamut and returned
 * unchanged rather than via an srgb round trip, which would add noise
 * (hue drifts by ~1e-10 near gray) and break exact idempotence.
 */
function ownCoordsInGamut(
  record: ColorRecord,
  space: RegisteredColorSpace,
): ChannelTuple | null {
  if (record.space !== space.id) return null;
  const coords: Channel[] = [];
  for (const [i, channel] of record.coords.entries()) {
    const isHue = space.channels[i] === HUE_CHANNEL;
    if (isHue && channel === null) {
      coords.push(null);
      continue;
    }
    if (channel === null || !Number.isFinite(channel)) return null;
    if (isHue) {
      coords.push(normalizeHue(channel));
      continue;
    }
    const [min, max] = space.ranges[i];
    if (channel < min || channel > max) return null;
    // Adding 0 turns -0 into 0, as clip() does for rgb channels.
    coords.push(channel + 0);
  }
  return [coords[0], coords[1], coords[2]];
}

/**
 * Map a color into the gamut of `space` with CSS Color 4 §14.2.1 Binary
 * Search Gamut Mapping with Local MINDE (deltaEOK, JND 0.02), returning a
 * record in `space`. Alpha (including `none`) is copied; `none` channels
 * map as 0; the input is never modified.
 *
 * - Unbounded spaces: the result of `convert` (the input itself when it is
 *   already in `space`).
 * - oklch lightness >= 1 gives white, <= 0 black.
 * - Every output channel is within the space's reference range, exactly:
 *   the final clip always runs, also for colors `inGamut` accepts within its
 *   tolerance. So the result is idempotent: mapping it again returns the
 *   same coords.
 * - hsl and hwb are mapped in srgb, then converted; an hsl/hwb input whose
 *   channels are within their ranges is returned with only its hue
 *   normalised.
 *
 * @throws TypeError when `space` or `record.space` is not registered
 * @throws RangeError when a conversion is not finite (extreme input)
 */
export function toGamut(record: ColorRecord, space: ColorSpaceId): ColorRecord {
  const target = getColorSpace(space);
  const bounds = boundingSpace(target);
  if (bounds === null) return convert(record, space);

  if (bounds === target) {
    return { space, coords: mapInto(record, bounds), alpha: record.alpha };
  }
  const own = ownCoordsInGamut(record, target);
  if (own !== null) return { space, coords: own, alpha: record.alpha };
  const coords = mapInto(record, bounds);
  // srgb in [0, 1] converts to hsl/hwb within their ranges with no clamp:
  // §7.2 gives 0 <= s <= 1 and l in [0, 1], §8.2 gives w = min and
  // b = 1 - max in [0, 1], and every float step involved (halving, 1 - x,
  // dividing a value by one at least as large, * 100) rounds monotonically,
  // so it cannot push a bound by an ulp. Hues are normalised to [0, 360) or
  // `null`. Tested over a seeded sample and the cube's edges.
  return convert({ space: bounds.id, coords, alpha: record.alpha }, space);
}
