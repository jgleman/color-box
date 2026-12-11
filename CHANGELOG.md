# Changelog

## 3.0.0 (Unreleased)

A clean break. `Color` now holds any CSS Color 4 color exactly, in its own color space, and color manipulation is perceptual (OKLCH / oklab). There is no 2.x compatibility layer and the Sass-matching behavior is gone; 2.x stays on npm for anyone who needs it.

### New Features

- **CSS Color 4 colors** — `Color` holds a color in `srgb`, `srgb-linear`, `display-p3`, `display-p3-linear`, `a98-rgb`, `prophoto-rgb`, `rec2020`, `xyz-d65`, `xyz-d50`, `hsl`, `hwb`, `lab`, `lch`, `oklab` or `oklch`, with `none` channels (`null`) and an alpha that may be `none`. Coordinates are stored exactly as given and are not clamped
- **Every modern CSS color syntax** — `rgb()`/`rgba()`, `hsl()`/`hsla()` (modern and legacy), `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()` and `color()`, with the spec's range clamps for strings
- **`new Color(space, coords, alpha?)`** — build a color from channel values on the CSS reference scales
- **`parseColor`** — returns a `Color`, or `null` for an invalid string
- **`ColorParseError`** — thrown by `new Color(string)`; keeps the original string on `.input`
- **`convert`** — express a color in another space
- **`toGamut`** and **`inGamut`** — CSS Color 4 gamut mapping (binary search with local MINDE) and gamut checks
- **`convertCoords`** and **`inGamutCoords`** — the same conversion and gamut check on bare coordinates, `(space, coords)` in place of a color, without creating a `Color` per value. For hot loops such as painting a gradient or a color picker pixel by pixel, where they are several times faster. `convertCoords` returns a new, unfrozen array
- **`deltaEOK`** and **`equals`** — perceptual distance, and exact or epsilon-based equality
- **`getChannel`** and **`setChannel`** — read or set any channel in any space, with per-space channel names checked by TypeScript
- **`formatColor`** — write a color in any space with a chosen precision. `color.toString()` and template literals use the defaults
- **`mix` options** — interpolation `space` and, for polar spaces, `hue` method (`shorter`, `longer`, `increasing`, `decreasing`)
- **Typed color spaces** — `Color<Space>` records the space where it is known: `new Color("srgb", coords)` is a `Color<"srgb">`, `convert(c, "oklch")` a `Color<"oklch">`, adjusters keep the input's type, and `mix` returns `Color<"oklab">` without options or the type of `options.space` (which `MixOptions` requires). `new Color(string)`, `parseColor` and `readableColor` return a plain `Color`, whose space is only known at run time
- **Size budget** — the bundle size is checked in CI

### Breaking Changes

- **Node.js 24 or later** is required (2.x: 20 or later)
- **ESM only**: the CommonJS build is removed (see Requirements below)
- Everything listed under Migration notes below

### Migration notes

#### Common calls

| 2.x | 3.0 |
| --- | --- |
| `new Color("#336699")` | unchanged |
| `new Color("336699")` | `new Color("#336699")`; bare hex now throws |
| `new Color({ r: 51, g: 102, b: 153 })` | `new Color("srgb", [0.2, 0.4, 0.6])` |
| `new Color({ h: 210, s: 0.5, l: 0.4 })` | `new Color("hsl", [210, 50, 40])` |
| `color.hex`, `color.rgb`, `color.hsl` | `color.space`, `color.coords`, `color.alpha` |
| `getRed(c)` (0-255) | `getChannel(c, "srgb", "r")` (0-1) |
| `getHue(c)`, `getSaturation(c)`, `getLightness(c)` | `getChannel(c, "hsl", "h" \| "s" \| "l")` (s and l are 0-100) |
| `setRgb(c, { r: 255 })` | `setChannel(c, "srgb", "r", 1)` |
| `setHue(c, 120)`, `setSaturation(c, 50)`, `setLightness(c, 40)` | `setChannel(c, "hsl", "h" \| "s" \| "l", value)` |
| `setHsl(c, { h, s, l })` | `new Color("hsl", [h, s, l], c.alpha)`, or chain `setChannel` |
| `setAlpha(c, 50)` or `setAlpha(c, "50%")` | `setAlpha(c, 0.5)` or `setAlpha(c, "50%")` |
| `isColorValid(c)` | `parseColor(string) !== null`; a `Color` is always valid |
| `contrast(a, b)` returns `"4.5:1"` | `contrast(a, b)` returns `4.5...`; use `.toFixed(1)` to format |
| `rgbString(c)` | unchanged call, new format (see below) |

#### Colors and parsing

- **The string constructor throws.** `new Color("nope")` throws a `ColorParseError`. 2.x returned an invalid color you had to test with `isColorValid`. Use `parseColor(string)`, which returns `null`, for input you do not trust.
- **Bare hex is invalid.** `"336699"` no longer parses; write `"#336699"`, as in CSS.
- **Colors are a space plus coordinates.** `color.hex`, `color.rgb` and `color.hsl` are gone. Read channels with `getChannel(color, space, channel)`, which converts if needed and returns `null` for a `none` channel. `new Color({ r, g, b })` and `new Color({ h, s, l })` are gone; use `new Color(space, coords, alpha?)`.
- **Channel scales follow CSS**, not 2.x: srgb channels are 0-1 (2.x: 0-255), hsl saturation and lightness are 0-100 (2.x: 0-1), hwb whiteness and blackness 0-100, lab lightness 0-100, oklab and oklch lightness 0-1, hues in degrees. `new Color("hsl", [210, 0.5, 0.4])` is a near-black, not `hsl(210 50% 40%)`.
- **Alpha is always present.** `color.alpha` is a number from 0 to 1 (default 1), or `null` for `none`. `getAlpha` no longer returns `undefined`.
- **`setAlpha` takes 0-1, a `"NN%"` string, or `null`.** The 2.x rule that numbers of 1 or more are percentages is gone: `setAlpha(c, 50)` throws a `RangeError`. Write `0.5` or `"50%"`.
- **Removed:** `getRed`, `getGreen`, `getBlue`, `getRgb` (and their `"decimal"`/`"percentage"`/`"raw"` modes), `getHue`, `getSaturation`, `getLightness`, `setRgb`, `setHsl`, `setHue`, `setSaturation`, `setLightness`, `isColorValid`, `isRGBColor`, `isHSLColor` and the `RGBColor`, `HSLColor` and `ColorType` types. See the table for replacements.
- **The parser is strict in places browsers are lenient.** The closing `)` is required (browsers close an unfinished function at the end of the input), and CSS comments and escapes inside a color string are not supported. Function names are case-insensitive and surrounding whitespace is ignored. The legacy comma syntax does not allow `none`.

#### Manipulation

- **Adjusters and harmony work in OKLCH.** `lighten`, `darken`, `saturate`, `desaturate`, `adjustHue`, `grayscale`, `complement`, `analogous`, `triadic` and `splitComplement` keep their signatures and angles, but they now change OKLCH lightness, chroma and hue instead of HSL values, so the same call gives a different color. For example `hexString(darken(new Color("#336699"), 20))` was `#1a334d` and is now `#002e5c`.
- **Amounts are absolute.** `lighten(c, 10)` adds 0.10 to OKLCH lightness (clamped to 0-1). `saturate(c, 10)` adds 0.04 to OKLCH chroma (10% of the 0.4 chroma reference). `adjustHue` is in degrees.
- **The result is in the input's space and is no longer gamut-clamped.** 2.x kept results inside sRGB. 3.0 returns the input's space (an `srgb` color stays `srgb`) and a result can lie outside that space's gamut. Call `toGamut(color, "srgb")`, or use `hexString`, `rgbString` or `hslString`, which map to sRGB for you.
- **Grays have no hue.** Hue operations (`saturate`, `adjustHue`, harmony) leave a color whose OKLCH hue is `none` unchanged; `lighten` and `darken` still apply. An explicitly written hue is used.
- **`grayscale`** sets OKLCH chroma to 0 (2.x set HSL saturation to 0), so the gray has the same OKLCH lightness.
- **`invert`** gamut-maps to sRGB first, inverts, and returns an `srgb` color. A `none` color channel inverts to 1, because it is read as 0.
- **`mix` defaults to oklab, not sRGB.** The weight is still the percentage (0-100) of the first color, as in CSS `color-mix(in oklab, a 25%, b)` and 2.x. The result is in the interpolation space (oklab by default), not srgb; pass `{ space: "srgb" }` for sRGB interpolation, which matches 2.x for opaque colors. Alpha follows CSS (premultiplied) instead of Sass's opacity weighting. `mix` models one weight, not CSS percentage sums below 100% (which scale the alpha). A weight outside 0-100 throws a `RangeError`.

#### Output

- **`rgbString` and `hslString` formats changed.** Both gamut-map to sRGB and no longer round to integers: values print with up to 5 decimals, trailing zeros removed (`rgb(51.4 102.6 153)`). Alpha is a plain number (`/ 0.5`), where `hslString` used a percentage (`/ 50%`) in 2.x. The hue of a gray is `none`, so `hslString(new Color("#808080"))` is `hsl(none 0% 50.19608%)`. `hexString` writes `#rrggbbaa` when alpha is below 1 and treats a `none` alpha as 1.
- **`formatColor(color, options)` is the new general writer** (`color.toString()` and template literals use its defaults). `options.space` converts first; `options.precision` is the maximum number of decimal places (0-100, or `Infinity`; default 5). An invalid precision throws a `RangeError`.
- **Serialisation differs from browsers.** Output is always the modern space-separated syntax (never `rgb(r, g, b)` or `rgba()`), `none` is written as `none` (including `/ none` alpha) rather than 0, and alpha is a plain number, omitted when 1. Do not compare our strings with `getComputedStyle` output.
- **`hsl` and `hwb` colors outside sRGB are written as `color(srgb ...)`.** Browsers treat `hsl()` and `hwb()` as sRGB-only and clamp anything outside it, so `display-p3` red converted to `hsl` would render as a different color. The test is on the values as printed, so an in-gamut color keeps `hsl()` / `hwb()` and its `none` channels; a color that falls back loses its space and `none` channels (numerically the same color).
- **Round-trip guarantees.**
  - Textual: formatting, parsing and formatting again gives the identical string, for every color.
  - Numerical: with `precision: Infinity`, parsing the output gives the same color within 1e-9 per channel (compared in `xyz-d65`).
  - Representation (same space, coordinates and `none` channels): only when no xyz fallback occurs. A value outside what the parser would accept unclamped (for example `lab` lightness above 100, negative OKLCH chroma, or `oklch` lightness above 1) is written as `color(xyz-d65 ...)`. That string is numerically the same color, but the original space and any `none` channels are lost. This only happens with extreme colors.

#### Accessibility

- `relativeLuminance`, `contrast` and `readableColor` gamut-map to sRGB first, so wide-gamut colors give the contrast of what a browser shows. They ignore alpha: the result describes the opaque underlying color, not a composite over a backdrop.
- `readableColor` returns whichever of black and white has the higher contrast (black on an exact tie). 2.x compared luminance with a rounded cut-off of 0.1791, so backgrounds just below the true tie point (0.1791288), such as `#008909`, got black when white had slightly more contrast.
- `contrast` returns a number (`4.5`), not a string (`"4.5:1"`).

#### Errors

- **`ColorParseError`** (extends `Error`) for a string that is not a supported color.
- **`TypeError`** for an argument of the wrong type, including a value that is not a `Color` (2.x threw `Error("Invalid Color")`), an unknown space or channel name, and a coordinate tuple that is not three numbers or `null`s.
- **`RangeError`** for a number that is not finite or is out of range: an alpha outside 0-1 (including `setAlpha(c, 50)`), a `mix` weight outside 0-100, an invalid `precision`, and a conversion that overflows.
- Failures never become `null` or `NaN`; `null` in a `Color` always means `none`. (`parseColor` returns `null` for an unparseable string.)

#### Requirements

- Node.js 24 or later (`engines.node` is `>=24`).
- **ESM only.** The CommonJS build (`dist/index.cjs`) is gone. On Node 24, `require("@jgleman/color-box")` still works because Node loads ES modules through `require()`; bundlers consume ESM directly. Tools with their own module loader (for example Jest without its ESM support) need ESM enabled.
- **Colors from another copy are accepted.** With more than one copy of the package installed (a nested `node_modules`, a bundled dependency), every function accepts a `Color` made by any 3.x copy: colors carry a brand that the functions check, instead of `instanceof Color`. `instanceof Color` in your own code is still only true for colors from the same copy.

## 2.0.4

### Bug Fix

- Fixed `setHsl` not being exported from the package. It existed and was documented, but `import { setHsl } from "@jgleman/color-box"` failed and its API docs page returned a 404. Added a test that every public module is exported.

## 2.0.3

### Bug Fixes

- Fixed HSL strings with a decimal, signed or exponent unitless hue (e.g. `hsl(210.4 50% 40%)`, `hsl(-150 50% 40%)`) being parsed as hue `0`. The `deg` unit no longer drops the decimal part either. ([#33](https://github.com/jgleman/color-box/issues/33))
- Hues in any unit now wrap into the 0–360 range, so negative hues work. As a result, `hsl(360 …)` now has a hue of `0` instead of `360`; the color itself is unchanged.
- HSL strings with an unrecognized hue (e.g. `hsl(foo 50% 40%)`, `hsl(210px 50% 40%)`) now produce an invalid color, detectable with `isColorValid`, instead of silently using hue `0`.
- Fixed RGB strings dropping the decimal part of channel values (e.g. `rgb(51.4 102.6 153)`), and reading exponents like `5.1e1` incorrectly.
- RGB and HSL strings with a channel or alpha that isn't a number or percentage (e.g. `rgb(foo 0 0)`, `rgb(12px 0 0)`, `hsl(210 50px 40%)`) now produce an invalid color instead of being accepted.
- RGB and HSL strings with the wrong number of values (e.g. `rgb()`, `rgb(30% 50%)`, `rgb(1 2 3 4 5)`) now produce an invalid color. Previously they silently became black.
- Out-of-range values are now clamped as CSS does instead of producing an invalid or wrong color: `rgb(300 0 0)` is red, `hsl(210 -10% 40%)` is gray, and alpha is clamped to 0–1.
- HSL saturation and lightness without a `%` (CSS Color 4 syntax, e.g. `hsl(210 50 40)`) are now read as percentages.
- `rgb()`/`hsl()` function names are now case-insensitive (`RGB(…)`, `HSL(…)`), and surrounding whitespace is ignored (`" #336699"`), as in CSS.
- Text after the closing parenthesis (e.g. `hsl(210 50% 40%)junk`) now makes the color invalid.
- Hex strings with text after a second `#` (e.g. `#336699#ff`, `#369#`) now produce an invalid color. Previously everything from the second `#` on was silently ignored.
- Fixed `isColorValid` accepting any hex value that merely ended in 3 or more hex digits (e.g. `"NaN0000"`); it now uses the same strict check as hex input.
- Declared `@eslint/js` as a devDependency; the ESLint config imported it but relied on it being installed transitively. ([#34](https://github.com/jgleman/color-box/issues/34))

## 2.0.2

### Bug Fix

- Fixed `relativeLuminance` checking the red channel instead of the blue channel when converting blue, which gave wrong luminance for colors with little or no red (red ≤ 10) but some blue (e.g. `#0000ff`). This also caused wrong results in `contrast` and `readableColor`. ([#30](https://github.com/jgleman/color-box/issues/30), reported by [trackoor](https://github.com/trackoor) / [UCSB PLSE](https://ucsbplse.github.io/))

## 2.0.1

### Bug Fixes

- Fixed stale JSDoc on `setAlpha`, `setLightness`, `setHsl`, `setSaturation` — descriptions referenced the removed `"1.0"` string behavior and incorrectly said "lightness" in `setAlpha`
- Fixed `getBlue` and `getGreen` JSDoc saying "returns the red value"
- Fixed `complement` JSDoc saying "RGB complement" — it operates on HSL (hue + 180°)
- Fixed `getAlpha` JSDoc grammar ("undefined color has no alpha" → "if the color has no alpha")
- Updated error messages in `setAlpha`, `setLightness`, `setHsl`, `setSaturation` to remove stale "0.0 and 1.0" phrasing

## 2.0.0

### New Features

- **CSS named colors** — `new Color("red")`, `new Color("coral")` etc. All 148 standard CSS named colors supported, case-insensitive
- **`setRgb`** — set individual RGB channels on a color, mirrors the existing `setHsl`
- **`analogous`** — returns the analogous color palette (original + ±30°) as a 3-color tuple
- **`triadic`** — returns the triadic color palette (original + 120° + 240°) as a 3-color tuple
- **`splitComplement`** — returns the split-complementary palette (original + 150° + 210°) as a 3-color tuple
- **`readableColor`** — returns black or white depending on which has better contrast against the given color (WCAG luminance threshold)

### Bug Fixes

- Fixed `relativeLuminance` using the wrong variable (`r` instead of `b`) for the blue channel linearization check — contrast ratios were incorrect for some colors
- Fixed `isColorValid` regex using the `/g` flag, which caused stateful matching and would alternate true/false on repeated calls
- Fixed `Color` constructor silently leaving `hex`/`rgb`/`hsl` undefined for unrecognized input — invalid colors now produce a consistent empty state detectable via `isColorValid`
- Fixed `hslToRGB` producing floating-point RGB byte values — values are now rounded at the source
- Fixed `contrast` ratio calculation containing a no-op `* 100 / 100`

### Breaking Changes

- `relativeLuminence` renamed to `relativeLuminance` (spelling fix)
- String input `"1.0"` no longer means 100% in setter functions (`setSaturation`, `setLightness`, `setAlpha`, `setHsl`). Use `100` or `"100%"` instead
- Node.js 20 or higher is now required

### Improvements

- Modernized build pipeline: removed Babel, switched `moduleResolution` to `bundler`, simplified percent/ratio handling
- Added CI workflow (lint + tests on every PR and push to main)
- Docs migrated from TypeDoc HTML to VitePress with auto-deploy to GitHub Pages
- Type guards `isHSLColor` and `isRGBColor` now validate value types, not just key existence
- `mode` parameter in `getRgb`, `getRed`, `getGreen`, `getBlue` now typed as a union instead of plain `string`
