import type { ColorSpace } from "./ColorSpace.js";
import { linearToSrgb, srgbToLinear } from "./srgb.js";

/**
 * Gamma-encoded Display P3. CSS Color 4 §10.4 (#predefined-display-p3).
 * The transfer function is sRGB's (§19 sample code `lin_P3` / `gam_P3` call
 * `lin_sRGB` / `gam_sRGB`), so it reuses the srgb helpers; the primaries
 * live in `display-p3-linear`. Bounded to [0, 1] per channel.
 */
export const displayP3: ColorSpace<
  "display-p3",
  readonly ["r", "g", "b"],
  "display-p3-linear"
> = {
  id: "display-p3",
  channels: ["r", "g", "b"],
  ranges: [
    [0, 1],
    [0, 1],
    [0, 1],
  ],
  base: "display-p3-linear",
  gamut: "bounded",
  toBase: ([r, g, b]) => [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)],
  fromBase: ([r, g, b]) => [linearToSrgb(r), linearToSrgb(g), linearToSrgb(b)],
};
