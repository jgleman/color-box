import { expect, test } from "vitest";
import * as api from "./index.js";

// The 3.0 API grows task by task; this pins the surface so a stray export
// (or a module left out of index.ts) is a visible diff. Types are
// compile-time only and not listed.
test("index.ts exports exactly the public runtime API", () => {
  expect(Object.keys(api).sort()).toEqual([
    "Color",
    "ColorParseError",
    "adjustHue",
    "analogous",
    "complement",
    "contrast",
    "convert",
    "darken",
    "deltaEOK",
    "desaturate",
    "equals",
    "formatColor",
    "getAlpha",
    "getChannel",
    "grayscale",
    "hexString",
    "hslString",
    "inGamut",
    "invert",
    "lighten",
    "mix",
    "parseColor",
    "readableColor",
    "relativeLuminance",
    "rgbString",
    "saturate",
    "setAlpha",
    "setChannel",
    "splitComplement",
    "toGamut",
    "triadic",
  ]);
});
