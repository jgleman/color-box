import { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { channelIndex } from "./internal/channelAccess.js";
import { convert } from "./internal/convert.js";
import type { Channel, ChannelTuple } from "./spaces/ColorSpace.js";
import type { ColorSpaceChannels, ColorSpaceId } from "./spaces/index.js";

function checkValue(value: unknown): Channel {
  if (value === null) return null;
  if (typeof value !== "number") {
    throw new TypeError(
      `Channel value must be a number or null, got ${typeof value}`,
    );
  }
  if (!Number.isFinite(value)) {
    throw new RangeError(`Channel value must be finite, got ${value}`);
  }
  return value;
}

function replaceAt(
  coords: ChannelTuple,
  index: number,
  value: Channel,
): ChannelTuple {
  const next: Channel[] = [...coords];
  next[index] = value;
  return next as unknown as ChannelTuple;
}

/**
 * Set one channel of a color in any space, returning a color in the input's
 * own space.
 *
 * The color is converted to `space`, the channel replaced, and the result
 * converted back, except when `space` is the color's own space, where only
 * the channel is replaced and every value stays exact. The value is not
 * clamped (the model allows out-of-range channels).
 *
 * Converting back can lose what was set: a hue written to a gray is
 * powerless in the original space and reads as `null` afterwards, and a
 * result outside the original space's gamut is kept, not mapped.
 *
 * Setting `null` through a different `space` converts back with `none` read
 * as 0 (setting the oklch hue of `#336699` to `null` gives a hue-0 color).
 * `none` survives only when `space` is the color's own space.
 *
 * @param space - the space to edit the channel in
 * @param channel - a channel name of `space`, e.g. `"l"` for `"oklch"`
 * @param value - the new value, or `null` for `none`
 * @returns a new color in `color.space`, or `color` itself when the channel
 *   already has that value (compared in `space`)
 * @throws TypeError when `color` is not a `Color`, `value` is not a number
 *   or `null`, or `space` or `channel` is unknown (untyped callers only)
 * @throws RangeError when `value` or a conversion result is not finite
 *
 * @example
 * setChannel(new Color("#336699"), "oklch", "l", 0.8).space; // "srgb"
 */
export function setChannel<C extends ColorSpaceId, S extends ColorSpaceId>(
  color: Color<C>,
  space: S,
  channel: ColorSpaceChannels[S][number],
  value: number | null,
): Color<C> {
  assertColor(color);
  const index = channelIndex(space, channel);
  const next = checkValue(value);

  const working = convert(color, space);
  if (working.coords[index] === next) return color;

  const edited = replaceAt(working.coords, index, next);
  if ((space as ColorSpaceId) === color.space) {
    return new Color(color.space, edited, color.alpha);
  }
  const back = convert(
    { space, coords: edited, alpha: color.alpha },
    color.space,
  );
  return new Color(color.space, back.coords, back.alpha);
}
