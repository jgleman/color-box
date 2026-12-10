import { hexToRGB } from "./internal/hexToRGB.js";
import { hslToRGB } from "./internal/hslToRGB.js";
import { isValidHex } from "./internal/isValidHex.js";
import { namedColors } from "./internal/namedColors.js";
import { parseHSL } from "./internal/parseHSL.js";
import { parseRGB } from "./internal/parseRGB.js";
import { rgbToHex } from "./internal/rgbToHex.js";
import { rgbToHSL } from "./internal/rgbToHSL.js";
import {
  type ColorType,
  type HSLColor,
  isHSLColor,
  isRGBColor,
  type RGBColor,
} from "./types.js";

// CSS function names are case-insensitive. Anchored at both ends so text after the closing
// parenthesis makes the color invalid rather than being silently ignored.
const HSL_FUNCTION = /^hsla?\(.*\)$/i;
const RGB_FUNCTION = /^rgba?\(.*\)$/i;

export class Color implements ColorType {
  hex!: string;
  rgb!: RGBColor;
  hsl!: HSLColor;

  private _setInvalid(): void {
    this.hex = "";
    this.rgb = { r: 0, g: 0, b: 0 };
    this.hsl = { h: 0, s: 0, l: 0 };
  }

  constructor(input?: string | RGBColor | HSLColor) {
    // CSS ignores surrounding whitespace, so " #336699" and "rgb(...) " are accepted.
    const color = typeof input === "string" ? input.trim() : input;
    if (typeof color === "string") {
      const namedHex = namedColors[color.toLowerCase()];
      if (namedHex) {
        this.hex = namedHex;
        this.rgb = hexToRGB(namedHex);
        this.hsl = rgbToHSL(this.rgb);
      } else if (color.charAt(0) === "#") {
        const hexColor = color.slice(1);
        if (isValidHex(hexColor)) {
          this.hex = hexColor;
          this.rgb = hexToRGB(hexColor);
          this.hsl = rgbToHSL(this.rgb);
        } else {
          this._setInvalid();
        }
      } else if (isValidHex(color)) {
        this.hex = color;
        this.rgb = hexToRGB(color);
        this.hsl = rgbToHSL(this.rgb);
      } else if (HSL_FUNCTION.test(color)) {
        const hsl = parseHSL(color);
        if (hsl) {
          this.hsl = hsl;
          this.rgb = hslToRGB(hsl);
          this.hex = rgbToHex(this.rgb);
        } else {
          this._setInvalid();
        }
      } else if (RGB_FUNCTION.test(color)) {
        const rgb = parseRGB(color);
        if (rgb) {
          this.rgb = rgb;
          this.hsl = rgbToHSL(rgb);
          this.hex = rgbToHex(rgb);
        } else {
          this._setInvalid();
        }
      } else {
        this._setInvalid();
      }
    } else if (isHSLColor(color)) {
      this.hsl = color;
      this.rgb = hslToRGB(color);
      this.hex = rgbToHex(this.rgb);
    } else if (isRGBColor(color)) {
      this.rgb = color;
      this.hsl = rgbToHSL(this.rgb);
      this.hex = rgbToHex(this.rgb);
    } else {
      this.hex = "000000";
      this.rgb = hexToRGB(this.hex);
      this.hsl = rgbToHSL(this.rgb);
    }
  }
}

export default Color;
