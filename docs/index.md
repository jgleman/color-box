---
layout: home

hero:
  name: color-box
  text: A TypeScript color library for CSS Color 4
  tagline: Immutable, tree-shakeable, zero-dependency color operations in OKLCH for browser and Node
  actions:
    - theme: brand
      text: API Reference
      link: /api/classes/Color
    - theme: alt
      text: Website
      link: https://jgleman.com/color-box/
    - theme: alt
      text: View on GitHub
      link: https://github.com/jgleman/color-box

features:
  - title: CSS Color 4
    details: 15 color spaces including display-p3, rec2020, lab and oklch, every modern color syntax, and none channels, held exactly as written.
  - title: Perceptual manipulation
    details: Lighten, saturate, rotate hue, mix and build palettes in OKLCH and oklab, with spec-based conversion and gamut mapping.
  - title: Stable output
    details: formatColor writes one modern syntax with a documented textual, numerical and representation round trip.
  - title: TypeScript first
    details: Channel names are checked per color space, and every function takes and returns immutable Color objects.
  - title: Tree-shakeable
    details: Import only the functions you need. Zero dependencies.
---
