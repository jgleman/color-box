import { Color } from "../Color.js";
import { getColorSpace } from "../spaces/index.js";

/**
 * Throw `TypeError` unless `color` is a `Color`. A plain record or string
 * would pass the type-less checks below and fail confusingly later.
 */
export function assertColor(color: unknown, caller: string): void {
  if (color instanceof Color) return;
  throw new TypeError(`${caller} expects a Color, got ${typeof color}`);
}

/**
 * The coordinate index of `channel` in `space`.
 *
 * @throws TypeError when `space` is unknown or `channel` is not one of its
 *   channel names (the compile-time types rule this out; JS callers get here)
 */
export function channelIndex(space: unknown, channel: unknown): number {
  if (typeof space !== "string") {
    throw new TypeError(`Unknown color space: ${JSON.stringify(space)}`);
  }
  const channels: readonly unknown[] = getColorSpace(space).channels;
  const index = channels.indexOf(channel);
  if (index === -1) {
    throw new TypeError(
      `Unknown channel ${JSON.stringify(channel)} for space "${space}"`,
    );
  }
  return index;
}
