import type { Channel, ChannelTuple } from "../spaces/ColorSpace.js";
import { type ColorSpaceId, isColorSpaceId } from "../spaces/index.js";

/*
 * Checks for a color given as a space and coordinates, shared by the Color
 * constructor and the functions that take (space, coords) in place of a
 * Color, so both reject the same input with the same errors.
 */

const CHANNEL_COUNT = 3;

/**
 * @throws TypeError when `value` is neither a number nor `null`
 * @throws RangeError when `value` is not finite
 */
export function checkChannel(value: unknown): Channel {
  if (value === null) return null;
  if (typeof value !== "number") {
    throw new TypeError(
      `Color channels must be a number or null, got ${typeof value}`,
    );
  }
  if (!Number.isFinite(value)) {
    throw new RangeError(`Color channels must be finite, got ${value}`);
  }
  return value;
}

/**
 * A new tuple of three checked channels.
 *
 * @throws TypeError when `value` is not an array of three channels
 * @throws RangeError when a channel is not finite
 */
export function checkCoords(value: unknown): ChannelTuple {
  if (!Array.isArray(value) || value.length !== CHANNEL_COUNT) {
    throw new TypeError(
      `Color coords must be an array of ${CHANNEL_COUNT} channels`,
    );
  }
  // A new array, so later changes to the caller's array cannot reach the
  // result. Indexing reads a hole of a sparse array as `undefined`, which
  // checkChannel rejects. Direct calls rather than mapping with Array.from,
  // which was over a quarter of a conversion's cost in V8.
  return [
    checkChannel(value[0]),
    checkChannel(value[1]),
    checkChannel(value[2]),
  ];
}

/** @throws TypeError when `value` is not a registered space id */
export function checkSpace(value: unknown): ColorSpaceId {
  if (typeof value !== "string" || !isColorSpaceId(value)) {
    throw new TypeError(`Unknown color space: ${JSON.stringify(value)}`);
  }
  return value;
}
