import { a98Rgb } from "./a98Rgb.js";
import type { ChannelNames, ColorSpace } from "./ColorSpace.js";
import { displayP3 } from "./displayP3.js";
import { displayP3Linear } from "./displayP3Linear.js";
import { hsl } from "./hsl.js";
import { hwb } from "./hwb.js";
import { lab } from "./lab.js";
import { lch } from "./lch.js";
import { oklab } from "./oklab.js";
import { oklch } from "./oklch.js";
import { prophotoRgb } from "./prophotoRgb.js";
import { rec2020 } from "./rec2020.js";
import { srgb } from "./srgb.js";
import { srgbLinear } from "./srgbLinear.js";
import { xyzD50 } from "./xyzD50.js";
import { xyzD65 } from "./xyzD65.js";

/**
 * Every supported color space, keyed by its CSS identifier.
 *
 * Built from explicit named imports on purpose: a space that registered
 * itself as an import side effect could be dropped by a bundler honouring
 * `"sideEffects": false` in package.json. `xyz` is not listed: it is a
 * `color()` alias of `xyz-d65`, resolved by the parser.
 */
export const colorSpaces = {
  srgb,
  "srgb-linear": srgbLinear,
  "display-p3": displayP3,
  "display-p3-linear": displayP3Linear,
  "a98-rgb": a98Rgb,
  "prophoto-rgb": prophotoRgb,
  rec2020,
  "xyz-d65": xyzD65,
  "xyz-d50": xyzD50,
  lab,
  lch,
  oklab,
  oklch,
  hsl,
  hwb,
} as const;

/** The CSS identifier of a supported color space. */
export type ColorSpaceId = keyof typeof colorSpaces;

/**
 * Each space's channel names in coordinate order, e.g.
 * `ColorSpaceChannels["oklch"]` is `readonly ["l", "c", "h"]`.
 */
export type ColorSpaceChannels = {
  readonly [Id in ColorSpaceId]: (typeof colorSpaces)[Id]["channels"];
};

/** A registered space, its base narrowed to a registered id. */
export type RegisteredColorSpace = ColorSpace<
  ColorSpaceId,
  ChannelNames,
  ColorSpaceId | null
>;

/**
 * `colorSpaces` seen through a type that only compiles when every entry's
 * `id` equals its key and every `base` is itself registered, so a typo in
 * either fails `tsc` instead of a conversion.
 */
const registry: {
  readonly [Id in ColorSpaceId]: ColorSpace<
    Id,
    ChannelNames,
    ColorSpaceId | null
  >;
} = colorSpaces;

// A Set rather than `id in registry`, which would accept inherited names such
// as `toString` or `__proto__`. (`Object.hasOwn` is ES2022, past our lib.)
const SPACE_IDS: ReadonlySet<string> = new Set(Object.keys(registry));

/** Whether `id` names a registered space. */
export function isColorSpaceId(id: string): id is ColorSpaceId {
  return SPACE_IDS.has(id);
}

/**
 * Look up a space by its CSS identifier.
 *
 * @throws TypeError when `id` is not a registered space
 */
export function getColorSpace(id: string): RegisteredColorSpace {
  if (!isColorSpaceId(id)) {
    throw new TypeError(`Unknown color space: ${JSON.stringify(id)}`);
  }
  return registry[id];
}
