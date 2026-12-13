# color-box

A JavaScript/TypeScript color library for CSS Color 4, with color manipulation
in OKLCH (inspired by [date-fns](https://date-fns.org)).

[Demo Website](https://jgleman.com/color-box/) (work in progress) | [Documentation](https://jgleman.github.io/color-box/next/)

### About

color-box holds any CSS Color 4 color exactly as written, in its own color
space, including wide-gamut colors such as `display-p3` and `none` channels.
A basic `Color` object is passed to utility functions. Any function that
changes a color does so immutably, returning a new color.

- Zero dependencies.
- CSS Color 4: 15 color spaces, every modern color syntax, spec-based
  conversion and gamut mapping.
- Perceptual manipulation: lighten, saturate, rotate hue, mix and build
  palettes in OKLCH / oklab.
- Modular, only use what you need. Supports tree-shaking.
- Immutable, always returns a new color instance.
- TypeScript support, including per-space channel names.
- Requires Node.js 24 or later. The published files are plain ES2020.

> Upgrading from 2.x? 3.0 is a clean break. See the
> [migration notes](CHANGELOG.md#300-unreleased).

### Install

```
npm install --save @jgleman/color-box
```

During the 3.0 beta, install it with
`npm install --save @jgleman/color-box@next`; the default install is still 2.x.

### Quick Usage

See the [documentation](https://jgleman.github.io/color-box/next/) for all
available functions.

```JavaScript
import { Color, darken, formatColor, hexString } from "@jgleman/color-box";

const brand = new Color("#336699");

formatColor(brand, { space: "oklch" });
// "oklch(0.49931 0.09866 250.43306)"

hexString(darken(brand, 20));
// "#002e5c"
```

`new Color(string)` throws a `ColorParseError` if the string is not a
supported color. Use `parseColor` for untrusted input; it returns `null`
instead:

```JavaScript
import { Color, parseColor } from "@jgleman/color-box";

parseColor("nope");   // null
parseColor("#336699"); // a Color
new Color("336699");  // throws ColorParseError: Invalid color: "336699"
```

You can also build a color from channel values in any space. Channels use the
CSS reference scales (srgb 0-1, hsl saturation and lightness 0-100, oklch
lightness 0-1, hue in degrees) and `null` is CSS `none`:

```JavaScript
new Color("srgb", [0.2, 0.4, 0.6]);
new Color("hsl", [210, 50, 40]);
new Color("oklch", [0.7, 0.1, null], 0.5); // none hue, alpha 0.5
```

**Read and set channels in any space:**

```JavaScript
import { Color, getChannel, setChannel, setAlpha, hexString } from "@jgleman/color-box";

getChannel(brand, "oklch", "l"); // 0.49931...
hexString(setAlpha(brand, "50%")); // "#33669980"

// Converts to oklch, sets L, converts back. The result stays in srgb.
setChannel(brand, "oklch", "l", 0.8);
```

**Mix colors** (as CSS `color-mix(in oklab, ...)`; the third argument is the
percentage of the first color):

```JavaScript
import { Color, mix, hexString } from "@jgleman/color-box";

hexString(mix(new Color("red"), new Color("blue")));
// "#8c53a2"
hexString(mix(new Color("red"), new Color("blue"), 25, { space: "srgb" }));
// "#4000bf"
```

**Wide-gamut colors and gamut mapping:**

```JavaScript
import { Color, inGamut, toGamut, formatColor } from "@jgleman/color-box";

const green = new Color("color(display-p3 0 1 0)");
inGamut(green, "srgb"); // false
formatColor(toGamut(green, "srgb"));
// "rgb(0 251.36975 40.73432)"
```

**Color harmony:**

```JavaScript
import { analogous, triadic, splitComplement, hexString } from "@jgleman/color-box";

const [original, plus30, minus30] = analogous(brand);
const [, plus120, plus240] = triadic(brand);
const [, plus150, plus210] = splitComplement(brand);
```

**Contrast and readable text color:**

```JavaScript
import { Color, contrast, readableColor, hexString } from "@jgleman/color-box";

contrast(brand, new Color("white")); // 5.9977... (a number, WCAG 2)
hexString(readableColor(brand));     // "#ffffff"
```

### Supported colors

**Color spaces:** `srgb`, `srgb-linear`, `display-p3`, `display-p3-linear`,
`a98-rgb`, `prophoto-rgb`, `rec2020`, `xyz-d65`, `xyz-d50`, `hsl`, `hwb`,
`lab`, `lch`, `oklab`, `oklch`.

**String syntaxes:** hex (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`), the CSS
named colors and `transparent`, `rgb()` / `rgba()` and `hsl()` / `hsla()`
(modern and legacy comma syntax), `hwb()`, `lab()`, `lch()`, `oklab()`,
`oklch()` and `color()` for the RGB and XYZ spaces above (`color(xyz ...)` is
`xyz-d65`). Function names and units are case-insensitive, and `none` is
supported wherever CSS allows it.

Not supported: CSS Color 5 (relative colors, `color-mix()` strings,
`light-dark()`), `calc()` inside colors, `currentcolor`, system colors and CSS
comments or escapes inside a color string.

### Manipulation is in OKLCH

`lighten`, `darken`, `saturate`, `desaturate`, `adjustHue`, `grayscale`, the
harmony functions and `mix` work on perceptual OKLCH / oklab values, not HSL.
Amounts are absolute: `lighten(color, 10)` adds 0.10 to OKLCH lightness. The
result is in the same color space as the input and is **not** gamut-mapped, so
it can leave that space's gamut. Use `toGamut`, or `hexString` /
`rgbString` / `hslString`, which map to sRGB for you.

### Output and differences from browsers

`formatColor(color, { space?, precision? })` (also `color.toString()` and
template literals) writes a color using one modern, comma-free syntax, with at
most `precision` decimal places (default 5) and trailing zeros removed.
This is deliberately not browser computed-value serialisation:

- Always the modern space-separated syntax; never `rgb(r, g, b)` or `rgba()`.
- `none` is written as `none` (including `/ none` alpha), not converted to 0.
- sRGB colors are `rgb(51 102 153)`, with 0-255 channels, unless a channel is
  outside 0-1, then `color(srgb ...)`.
- `hsl` and `hwb` colors outside sRGB are written as `color(srgb ...)`
  because browsers treat `hsl()` and `hwb()` as sRGB-only and would clamp
  them. Any `none` channels are lost.
- A color with a value outside what the parser would accept unclamped (for
  example `lab` lightness above 100 or negative OKLCH chroma) is written as
  `color(xyz-d65 ...)` so the string re-parses to the same color. This only
  happens with extreme colors. The original space and any `none` channels are
  lost.
- Alpha is a plain number (`/ 0.5`), and is left out when it is 1.

String parsing is also stricter than a browser in one place: the closing `)`
is required, where browsers close an unfinished function at the end of the
input.

### Round-trip guarantees

- **Textual:** for every color, formatting, parsing and formatting again
  gives the identical string.
- **Numerical:** `parseColor(formatColor(c, { precision: Infinity }))` is the
  same color within 1e-9 per channel (compared in `xyz-d65`).
- **Representation:** the same space, coordinates and `none` channels come
  back, but only when no `color(xyz-d65 ...)` fallback was needed.

`precision: Infinity` means no intentional rounding. It is not a way to
persist exact state.

### Requirements

Node.js 24 or later. The package is ESM only, with type declarations.
CommonJS code on Node 24 can still `require("@jgleman/color-box")`, because
Node loads ES modules through `require()`. Tools with their own module loader
(for example Jest without its ESM support) need to be configured for ESM.

If more than one copy of the package is installed (for example a version
nested in another dependency's `node_modules`, or bundled into it), every
function accepts a `Color` made by any 3.x copy: colors are recognised by a
brand, not by `instanceof`. In your own code, `instanceof Color` is only true
for colors made by the same copy.
