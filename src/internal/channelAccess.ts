import { getColorSpace } from "../spaces/index.js";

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
