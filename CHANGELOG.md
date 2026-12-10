# Changelog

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
