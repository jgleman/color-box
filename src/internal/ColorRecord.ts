import type { Channel, ChannelTuple } from "../spaces/ColorSpace.js";
import type { ColorSpaceId } from "../spaces/index.js";

/**
 * A color as plain data: the shape `convert()` and the other internal
 * modules work on, so they need no dependency on the `Color` class. A `Color`
 * has these same readonly fields and can be passed wherever a record is
 * expected.
 *
 * `null` in `coords` or `alpha` is CSS `none`. Values are not validated or
 * clamped here.
 */
export interface ColorRecord {
  readonly space: ColorSpaceId;
  readonly coords: ChannelTuple;
  readonly alpha: Channel;
}
