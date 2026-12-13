import { defineConfig } from "vitepress";
import pkg from "../../package.json" with { type: "json" };

export default defineConfig({
  title: "color-box",
  description: "A TypeScript color library for CSS Color 4",
  // The 3.0 beta docs live beside the 2.x docs until 3.0 ships.
  base: "/color-box/next/",

  themeConfig: {
    nav: [
      { text: "Home", link: "/" },
      { text: "API Reference", link: "/api/classes/Color" },
      { text: "Website", link: "https://jgleman.com/color-box/" },
      {
        text: `v${pkg.version}`,
        items: [
          {
            text: "Changelog",
            link: "https://github.com/jgleman/color-box/blob/v3.0/CHANGELOG.md",
          },
          // The root site, built from main. A full URL, so the router loads it
          // as a separate site instead of a route here.
          { text: "2.x docs", link: "https://jgleman.github.io/color-box/" },
        ],
      },
    ],

    sidebar: [
      {
        text: "API Reference",
        items: [
          {
            text: "Creating colors",
            collapsed: false,
            items: [
              { text: "Color", link: "/api/classes/Color" },
              { text: "ColorParseError", link: "/api/classes/ColorParseError" },
              { text: "parseColor", link: "/api/functions/parseColor" },
            ],
          },
          {
            text: "Channels and alpha",
            collapsed: false,
            items: [
              { text: "getChannel", link: "/api/functions/getChannel" },
              { text: "setChannel", link: "/api/functions/setChannel" },
              { text: "getAlpha", link: "/api/functions/getAlpha" },
              { text: "setAlpha", link: "/api/functions/setAlpha" },
            ],
          },
          {
            text: "Conversion and gamut",
            collapsed: false,
            items: [
              { text: "convert", link: "/api/functions/convert" },
              { text: "toGamut", link: "/api/functions/toGamut" },
              { text: "inGamut", link: "/api/functions/inGamut" },
              { text: "convertCoords", link: "/api/functions/convertCoords" },
              {
                text: "inGamutCoords",
                link: "/api/functions/inGamutCoords",
              },
            ],
          },
          {
            text: "Comparison",
            collapsed: false,
            items: [
              { text: "deltaEOK", link: "/api/functions/deltaEOK" },
              { text: "equals", link: "/api/functions/equals" },
            ],
          },
          {
            text: "Adjustments",
            collapsed: false,
            items: [
              { text: "adjustHue", link: "/api/functions/adjustHue" },
              { text: "darken", link: "/api/functions/darken" },
              { text: "desaturate", link: "/api/functions/desaturate" },
              { text: "grayscale", link: "/api/functions/grayscale" },
              { text: "lighten", link: "/api/functions/lighten" },
              { text: "saturate", link: "/api/functions/saturate" },
            ],
          },
          {
            text: "Harmony",
            collapsed: false,
            items: [
              { text: "analogous", link: "/api/functions/analogous" },
              { text: "complement", link: "/api/functions/complement" },
              {
                text: "splitComplement",
                link: "/api/functions/splitComplement",
              },
              { text: "triadic", link: "/api/functions/triadic" },
            ],
          },
          {
            text: "Transformations",
            collapsed: false,
            items: [
              { text: "invert", link: "/api/functions/invert" },
              { text: "mix", link: "/api/functions/mix" },
            ],
          },
          {
            text: "Output",
            collapsed: false,
            items: [
              { text: "formatColor", link: "/api/functions/formatColor" },
              { text: "hexString", link: "/api/functions/hexString" },
              { text: "hslString", link: "/api/functions/hslString" },
              { text: "rgbString", link: "/api/functions/rgbString" },
            ],
          },
          {
            text: "Accessibility",
            collapsed: false,
            items: [
              { text: "contrast", link: "/api/functions/contrast" },
              { text: "readableColor", link: "/api/functions/readableColor" },
              {
                text: "relativeLuminance",
                link: "/api/functions/relativeLuminance",
              },
            ],
          },
          {
            text: "Types",
            collapsed: false,
            items: [
              { text: "Channel", link: "/api/type-aliases/Channel" },
              {
                text: "ColorSpaceChannels",
                link: "/api/type-aliases/ColorSpaceChannels",
              },
              { text: "ColorSpaceId", link: "/api/type-aliases/ColorSpaceId" },
              { text: "EqualsOptions", link: "/api/interfaces/EqualsOptions" },
              {
                text: "HueInterpolation",
                link: "/api/type-aliases/HueInterpolation",
              },
              { text: "MixOptions", link: "/api/interfaces/MixOptions" },
              {
                text: "SerializeOptions",
                link: "/api/interfaces/SerializeOptions",
              },
            ],
          },
        ],
      },
    ],

    socialLinks: [
      { icon: "github", link: "https://github.com/jgleman/color-box" },
    ],

    search: {
      provider: "local",
    },
  },
});
