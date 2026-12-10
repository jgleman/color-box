/**
 * Shape shared by every color space definition in `src/spaces/`.
 *
 * Spaces form a graph rooted at `xyz-d65` (see CSS Color 4 §19 sample code,
 * https://www.w3.org/TR/2026/CRD-css-color-4-20261207/#color-conversion-code):
 * each space names one base space and converts to and from it. The registry
 * (`./index.ts`) and `convert()` (`src/internal/convert.ts`) walk the graph;
 * this file only defines what one space declares.
 */

/** A channel value; `null` is CSS `none`. */
export type Channel = number | null;

/** Coords of a color as stored: any channel may be `none`. */
export type ChannelTuple = readonly [Channel, Channel, Channel];

/** Coords with `none` already converted to 0, as `toBase` receives them. */
export type NumericTuple = readonly [number, number, number];

/** The three channel names of a space, in coordinate order. */
export type ChannelNames = readonly [string, string, string];

/** CSS reference range of one channel (the 100% value maps to `max`). */
export type ChannelRange = readonly [min: number, max: number];

/**
 * How `inGamut` / `toGamut` bound a space.
 * - `bounded`: every channel must lie inside its reference range (RGB-style).
 * - `bounded-via-srgb`: bounds are checked after converting to srgb (hsl, hwb).
 * - `unbounded`: always in gamut (lab, lch, oklab, oklch, xyz).
 */
export type GamutKind = "bounded" | "bounded-via-srgb" | "unbounded";

export interface ColorSpace<
  Id extends string = string,
  Channels extends ChannelNames = ChannelNames,
  BaseId extends string | null = string | null,
> {
  /** The CSS identifier, e.g. `srgb-linear`. */
  readonly id: Id;
  /** Channel names in coordinate order; typed so bad names fail to compile. */
  readonly channels: Channels;
  /** Reference range per channel, in the same order as `channels`. */
  readonly ranges: readonly [ChannelRange, ChannelRange, ChannelRange];
  /** Id of the space this one converts through; `null` only for `xyz-d65`. */
  readonly base: BaseId;
  readonly gamut: GamutKind;
  /**
   * Convert coords in this space to the base space. Pure; returns a new
   * array. `none` has already been replaced by 0 by the caller.
   */
  readonly toBase: (coords: NumericTuple) => [number, number, number];
  /**
   * Convert coords in the base space to this space. Pure; returns a new
   * array. Polar spaces may return `null` hues (powerless components).
   */
  readonly fromBase: (coords: NumericTuple) => [Channel, Channel, Channel];
}
