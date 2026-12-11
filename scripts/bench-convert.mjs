// Conversion benchmark for hot loops such as painting a color picker.
//
// Times one 120 x 80 OKLCH plane converted to display-p3 (9,600 conversions,
// what the color-box demo's picker paints per hue change), and the picker's
// gamut outlines (a binary search for the largest in-gamut chroma at 51
// lightness steps, for srgb and display-p3). Each runs through the Color API
// and, where the build has them, through convertCoords / inGamutCoords.
//
// Reads dist/, so run `npm run build` first. Runs in Node and in
// JavaScriptCore, Safari's engine, which is what matters on iPhones:
//
//   node scripts/bench-convert.mjs
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m scripts/bench-convert.mjs
//
// Not run in CI: timings depend on the machine and its load.
// biome-ignore lint/correctness/useImportExtensions: the build emits .mjs, not .js
import * as colorBox from "../dist/index.mjs";

const { Color, convert, inGamut } = colorBox;

// The JSC shell has `print` and `preciseTime()` (seconds) instead of
// `console` and `performance`.
const log = globalThis.console ? (line) => console.log(line) : globalThis.print;
const now = globalThis.performance
  ? () => performance.now()
  : () => globalThis.preciseTime() * 1000;

const PLANE_WIDTH = 120;
const PLANE_HEIGHT = 80;
const PLANE_MAX_CHROMA = 0.4;
const EDGE_STEPS = 50;
const CHROMA_CEILING = 0.5;
const CHROMA_PRECISION = 0.0001;
const WARMUP_RUNS = 5;
const TIMED_RUNS = 30;

function plane(toP3, hue) {
  let sum = 0;
  for (let y = 0; y < PLANE_HEIGHT; y++) {
    const lightness = 1 - (y + 0.5) / PLANE_HEIGHT;
    for (let x = 0; x < PLANE_WIDTH; x++) {
      const chroma = ((x + 0.5) / PLANE_WIDTH) * PLANE_MAX_CHROMA;
      sum += toP3([lightness, chroma, hue])[0] ?? 0;
    }
  }
  return sum;
}

function outlines(fits, hue) {
  let sum = 0;
  for (const space of ["srgb", "display-p3"]) {
    for (let step = 0; step <= EDGE_STEPS; step++) {
      const lightness = step / EDGE_STEPS;
      let inside = 0;
      let outside = CHROMA_CEILING;
      while (outside - inside > CHROMA_PRECISION) {
        const chroma = (inside + outside) / 2;
        if (fits([lightness, chroma, hue], space)) inside = chroma;
        else outside = chroma;
      }
      sum += inside;
    }
  }
  return sum;
}

// Varies the hue per run, as a hue drag does, so no result can be reused.
function time(label, run) {
  for (let i = 0; i < WARMUP_RUNS; i++) run(i);
  const start = now();
  for (let i = 0; i < TIMED_RUNS; i++) run(i * 7);
  const ms = (now() - start) / TIMED_RUNS;
  log(`${label.padEnd(40)} ${ms.toFixed(2)} ms`);
}

const engine = globalThis.process
  ? `Node ${process.version}`
  : "JavaScriptCore";
log(`${engine}, mean of ${TIMED_RUNS} runs`);

time("plane: convert(new Color())", (hue) =>
  plane(
    (coords) => convert(new Color("oklch", coords), "display-p3").coords,
    hue,
  ),
);
if (colorBox.convertCoords) {
  time("plane: convertCoords", (hue) =>
    plane(
      (coords) => colorBox.convertCoords("oklch", coords, "display-p3"),
      hue,
    ),
  );
}

time("outlines: inGamut(new Color())", (hue) =>
  outlines((coords, space) => inGamut(new Color("oklch", coords), space), hue),
);
if (colorBox.inGamutCoords) {
  time("outlines: inGamutCoords", (hue) =>
    outlines(
      (coords, space) => colorBox.inGamutCoords("oklch", coords, space),
      hue,
    ),
  );
}
