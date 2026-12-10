/*
 * Generates the reference fixtures for the CSS Color 4 spaces:
 *   src/spaces/__fixtures__/conversions.ts  expected coords in every space
 *   src/internal/__fixtures__/gamut.ts      toGamut "css" results
 *
 * Regenerate (the one command, run from the repo root; installs colorjs.io
 * outside the repo, never into package.json):
 *
 *   npm install --no-save --prefix "${TMPDIR:-/tmp}/colorjs.io-0.7.1" \
 *     colorjs.io@0.7.1 && node scripts/generate-fixtures.mjs \
 *     "${TMPDIR:-/tmp}/colorjs.io-0.7.1/node_modules/colorjs.io"
 *
 * `npx -p colorjs.io@0.7.1 node scripts/generate-fixtures.mjs` does not work:
 * npx puts the package on PATH only, and Node's ESM resolution from scripts/
 * cannot find it, hence the explicit package directory argument. The script
 * refuses any other colorjs.io version than COLORJS_VERSION.
 *
 * Needs Node 24+: it imports src/spaces/powerless.ts directly, using Node's
 * built-in type stripping (no loader, no dependency). It then formats the
 * written files with the repo's own Biome.
 *
 * Spec: CSS Color 4, W3C CRD of 7 December 2026,
 * https://www.w3.org/TR/2026/CRD-css-color-4-20261207/
 *
 * How the reference values are produced:
 * - Rectangular spaces (RGB spaces, xyz, lab, oklab): colorjs.io, converting
 *   from the input's own space, or from its rectangular base for polar
 *   inputs. colorjs ids and scales equal ours except for the ids mapped in
 *   COLORJS_ID; assertScales() fails if a colorjs version changes a scale.
 *   colorjs has display-p3-linear (as "p3-linear"), so no space is computed
 *   here from matrices.
 * - Polar spaces (hsl, hwb, lch, oklch): computed from colorjs's base-space
 *   output with the spec sample code transcribed below, then normalised by
 *   powerlessToMissing() from powerless.ts. colorjs is not used for them
 *   because colorjs 0.7.1 disagrees with the pinned spec (spec wins, see the
 *   plan's Risks):
 *   - lch/oklch: colorjs calls a color achromatic when |a| and |b| are both
 *     below 1/100000 of the a-axis range (lab 0.0025, oklab 0.000008) instead
 *     of C <= 0.0015 / 0.000004, so it drops hues the spec keeps.
 *   - lch/oklch to lab/oklab: colorjs clamps negative chroma to 0; the spec
 *     sample code (§19 LCH_to_Lab, OKLCH_to_OKLab) does not.
 *   - hsl: colorjs zeroes saturation only when L is exactly 0 or 1; §7.2 does
 *     so when L is within 1/100000 of them. colorjs applies no powerless rule
 *     (§4.4.1) to hsl or hwb.
 *   - colorjs 0.7.1 already represents `none` as null rather than NaN; the
 *     spec sample code's NaN hues are turned into null by powerlessToMissing.
 *   The script prints every place where colorjs's own polar output differs.
 * - `none` input channels convert as 0 (plan Approach, spec §9.6 "If H is
 *   missing, H = 0").
 * - toGamut: colorjs toGamutCSS() (Binary Search Gamut Mapping with Local
 *   MINDE, §14.2.2) into srgb and display-p3, then clamped to [0, 1], which
 *   is colorjs's own final step and our Approach's "final clip always".
 */

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
// The rule targets bundled TS sources. Node runs this file directly through
// type stripping, which needs the real path: there is no powerless.js.
// biome-ignore lint/correctness/useImportExtensions: Node needs the .ts path
import { powerlessToMissing } from "../src/spaces/powerless.ts";

const COLORJS_VERSION = "0.7.1";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CONVERSIONS_FILE = join(
  REPO_ROOT,
  "src/spaces/__fixtures__/conversions.ts",
);
const GAMUT_FILE = join(REPO_ROOT, "src/internal/__fixtures__/gamut.ts");

/** Our space ids, in fixture key order. */
const SPACES = [
  "srgb",
  "srgb-linear",
  "display-p3",
  "display-p3-linear",
  "a98-rgb",
  "prophoto-rgb",
  "rec2020",
  "xyz-d65",
  "xyz-d50",
  "lab",
  "lch",
  "oklab",
  "oklch",
  "hsl",
  "hwb",
];

/** Our id -> colorjs.io id, for the rectangular spaces it converts. */
const COLORJS_ID = {
  srgb: "srgb",
  "srgb-linear": "srgb-linear",
  "display-p3": "p3",
  "display-p3-linear": "p3-linear",
  "a98-rgb": "a98rgb",
  "prophoto-rgb": "prophoto",
  rec2020: "rec2020",
  "xyz-d65": "xyz-d65",
  "xyz-d50": "xyz-d50",
  lab: "lab",
  oklab: "oklab",
};

/** Polar space -> the rectangular space its sample code converts from. */
const POLAR_BASE = { hsl: "srgb", hwb: "srgb", lch: "lab", oklch: "oklab" };

const GAMUT_SPACES = ["srgb", "display-p3"];

/**
 * A space's expected coords are "lossy" when converting them back does not
 * reproduce the input's xyz-d65 within this, per channel: the same tolerance
 * the plan's task 7 uses for reversible round trips.
 */
const LOSSY_TOLERANCE = 1e-9;

/** colorjs vs our polar values: report differences above this. */
const DISAGREEMENT_TOLERANCE = 1e-9;

// -- Inputs -----------------------------------------------------------------

/** @type {{ name: string, space: string, coords: (number | null)[] }[]} */
const INPUTS = [
  { name: "srgb red", space: "srgb", coords: [1, 0, 0] },
  { name: "srgb green", space: "srgb", coords: [0, 1, 0] },
  { name: "srgb blue (spec §9 example)", space: "srgb", coords: [0, 0, 1] },
  { name: "srgb yellow (spec §9 example)", space: "srgb", coords: [1, 1, 0] },
  { name: "white", space: "srgb", coords: [1, 1, 1] },
  { name: "black", space: "srgb", coords: [0, 0, 0] },
  { name: "mid gray", space: "srgb", coords: [0.5, 0.5, 0.5] },
  {
    name: "#7654CD (spec §10.9 example)",
    space: "srgb",
    coords: [0x76 / 255, 0x54 / 255, 0xcd / 255],
  },
  {
    name: "hsl s 0.0009, just under the hsl epsilon",
    space: "hsl",
    coords: [200, 0.0009, 50],
  },
  {
    name: "hsl s 0.0011, just over the hsl epsilon",
    space: "hsl",
    coords: [200, 0.0011, 50],
  },
  {
    name: "lch C 0.0014, just under the lch epsilon",
    space: "lch",
    coords: [50, 0.0014, 40],
  },
  {
    name: "lch C 0.0016, just over the lch epsilon",
    space: "lch",
    coords: [50, 0.0016, 40],
  },
  {
    name: "oklch C 0.0000039, just under the oklch epsilon",
    space: "oklch",
    coords: [0.5, 0.0000039, 40],
  },
  {
    name: "oklch C 0.0000041, just over the oklch epsilon",
    space: "oklch",
    coords: [0.5, 0.0000041, 40],
  },
  { name: "hwb w + b = 99.998", space: "hwb", coords: [30, 50, 49.998] },
  { name: "hwb w + b = 99.999", space: "hwb", coords: [30, 50, 49.999] },
  { name: "hwb w + b = 100", space: "hwb", coords: [30, 50, 50] },
  { name: "hwb w + b = 110", space: "hwb", coords: [30, 60, 50] },
  {
    name: "hwb(45 40% 80%), w + b = 120 (spec §8 example)",
    space: "hwb",
    coords: [45, 40, 80],
  },
  {
    name: "srgb near-gray converting to hwb w + b = 99.9995",
    space: "srgb",
    coords: [0.500005, 0.5, 0.5],
  },
  {
    name: "srgb near-white, hsl L within 1/100000 of 1",
    space: "srgb",
    coords: [1, 1, 0.99999],
  },
  {
    name: "srgb near-black, hsl L within 1/100000 of 0",
    space: "srgb",
    coords: [0.00001, 0, 0],
  },
  {
    name: "srgb 1.5, out of range (negative hsl saturation path)",
    space: "srgb",
    coords: [1.5, 1.2, 1.1],
  },
  {
    name: "srgb [2, -2, 0], out of range",
    space: "srgb",
    coords: [2, -2, 0],
  },
  { name: "display-p3 red", space: "display-p3", coords: [1, 0, 0] },
  { name: "display-p3 green", space: "display-p3", coords: [0, 1, 0] },
  { name: "display-p3 blue", space: "display-p3", coords: [0, 0, 1] },
  { name: "rec2020 red", space: "rec2020", coords: [1, 0, 0] },
  { name: "rec2020 green", space: "rec2020", coords: [0, 1, 0] },
  { name: "rec2020 blue", space: "rec2020", coords: [0, 0, 1] },
  { name: "a98-rgb green", space: "a98-rgb", coords: [0, 1, 0] },
  { name: "prophoto-rgb blue", space: "prophoto-rgb", coords: [0, 0, 1] },
  {
    name: "oklch(65% 0.25 270), outside rec2020 (spec §11.1 example)",
    space: "oklch",
    coords: [0.65, 0.25, 270],
  },
  {
    name: "oklch bright green, outside srgb",
    space: "oklch",
    coords: [0.7, 0.3, 150],
  },
  { name: "oklch L 1, with chroma", space: "oklch", coords: [1, 0.1, 100] },
  { name: "oklch L 0, with chroma", space: "oklch", coords: [0, 0.1, 100] },
  {
    name: "oklch C -0.1 (numeric input, unclamped)",
    space: "oklch",
    coords: [0.6, -0.1, 30],
  },
  {
    name: "xyz-d65 [1, 1, 1], lab L > 100 (spec §11.1 example)",
    space: "xyz-d65",
    coords: [1, 1, 1],
  },
  { name: "oklch with none hue", space: "oklch", coords: [0.5, 0.15, null] },
  { name: "srgb with none red", space: "srgb", coords: [null, 0.5, 1] },
  {
    name: "oklch explicit hue with C 0",
    space: "oklch",
    coords: [0.5, 0, 120],
  },
  { name: "hsl explicit hue with s 0", space: "hsl", coords: [120, 0, 50] },
  { name: "srgb-linear", space: "srgb-linear", coords: [0.2, 0.4, 0.6] },
  {
    name: "display-p3-linear",
    space: "display-p3-linear",
    coords: [0.5, 0.2, 0.1],
  },
  { name: "xyz-d50", space: "xyz-d50", coords: [0.3, 0.4, 0.2] },
  {
    name: "lch(29.2345% 44.2 27) (spec §9.3 example)",
    space: "lch",
    coords: [29.2345, 44.2, 27],
  },
  {
    name: "oklab(40.101% 0.1147 0.0453) (spec §9.4 example)",
    space: "oklab",
    coords: [0.40101, 0.1147, 0.0453],
  },
  { name: "hsl(210 50% 40%)", space: "hsl", coords: [210, 50, 40] },
  { name: "hwb(90 20% 30%)", space: "hwb", coords: [90, 20, 30] },
];

// -- Spec sample code, transcribed --------------------------------------------
// Each function is the pinned revision's sample code with one change: the
// powerless checks (§7.2 `if (sat <= epsilon)`, §8.2
// `if (white + black >= 1 - epsilon)`, §19 Lab_to_LCH / OKLab_to_OKLCH
// `if (chroma <= epsilon)`) are left out, because powerlessToMissing()
// applies the same rules afterwards, from one place.

/** §7.1 hslToRgb. Hue normalised to [0, 360) first, as our Approach does. */
function hslToRgb([hue, sat, light]) {
  const h = normaliseHue(hue);
  const s = sat / 100;
  const l = light / 100;
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

/** §7.2 rgbToHsl, incl. the degenerate-L rule and negative saturation. */
function rgbToHsl([red, green, blue]) {
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  let [hue, sat] = [Number.NaN, 0];
  const light = (min + max) / 2;
  const d = max - min;
  const epsilon = 1 / 100000;
  if (d !== 0) {
    sat =
      Math.abs(light) <= epsilon || Math.abs(1 - light) < epsilon
        ? 0
        : (max - light) / Math.min(light, 1 - light);
    hue = rgbToHue([red, green, blue]);
  }
  if (sat < 0) {
    hue += 180;
    sat = Math.abs(sat);
  }
  if (hue >= 360) hue -= 360;
  return [hue, sat * 100, light * 100];
}

/** §8.1 hwbToRgb. */
function hwbToRgb([hue, white, black]) {
  const w = white / 100;
  const b = black / 100;
  if (w + b >= 1) {
    const gray = w / (w + b);
    return [gray, gray, gray];
  }
  return hslToRgb([hue, 100, 50]).map((c) => c * (1 - w - b) + w);
}

/** §8.2 rgbToHue. NaN when achromatic. */
function rgbToHue([red, green, blue]) {
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const d = max - min;
  let hue = Number.NaN;
  if (d !== 0) {
    if (max === red) hue = (green - blue) / d + (green < blue ? 6 : 0);
    else if (max === green) hue = (blue - red) / d + 2;
    else hue = (red - green) / d + 4;
    hue *= 60;
  }
  if (hue >= 360) hue -= 360;
  return hue;
}

/** §8.2 rgbToHwb. */
function rgbToHwb([red, green, blue]) {
  const hue = rgbToHue([red, green, blue]);
  const white = Math.min(red, green, blue);
  const black = 1 - Math.max(red, green, blue);
  return [hue, white * 100, black * 100];
}

/** §19 Lab_to_LCH and OKLab_to_OKLCH (identical apart from epsilon). */
function rectToPolar([l, a, b]) {
  let hue = (Math.atan2(b, a) * 180) / Math.PI;
  if (hue < 0) hue += 360;
  return [l, Math.sqrt(a ** 2 + b ** 2), hue];
}

/** §19 LCH_to_Lab and OKLCH_to_OKLab; no clamping of negative chroma. */
function polarToRect([l, c, h]) {
  return [
    l,
    c * Math.cos((h * Math.PI) / 180),
    c * Math.sin((h * Math.PI) / 180),
  ];
}

const POLAR_TO_BASE = {
  hsl: hslToRgb,
  hwb: hwbToRgb,
  lch: polarToRect,
  oklch: polarToRect,
};
const POLAR_FROM_BASE = {
  hsl: rgbToHsl,
  hwb: rgbToHwb,
  lch: rectToPolar,
  oklch: rectToPolar,
};

function normaliseHue(hue) {
  const h = hue % 360;
  return h < 0 ? h + 360 : h;
}

// -- colorjs -------------------------------------------------------------------

async function loadColorjs(packageDir) {
  if (!packageDir) {
    throw new Error(
      "Usage: node scripts/generate-fixtures.mjs <path to colorjs.io package dir>",
    );
  }
  const pkg = JSON.parse(
    readFileSync(join(packageDir, "package.json"), "utf8"),
  );
  if (pkg.name !== "colorjs.io" || pkg.version !== COLORJS_VERSION) {
    throw new Error(
      `Expected colorjs.io@${COLORJS_VERSION}, found ${pkg.name}@${pkg.version}`,
    );
  }
  const url = (file) => pathToFileURL(join(packageDir, file)).href;
  const { default: Color } = await import(url("src/index.js"));
  const { toGamutCSS } = await import(url("src/toGamut.js"));
  return { Color, toGamutCSS };
}

/** Fail loudly if colorjs's channel scales stop matching ours. */
function assertScales(Color) {
  const expected = [
    ["hsl", "s", [0, 100]],
    ["hsl", "l", [0, 100]],
    ["hwb", "w", [0, 100]],
    ["hwb", "b", [0, 100]],
    ["lab", "l", [0, 100]],
    ["lch", "l", [0, 100]],
    ["oklab", "l", [0, 1]],
    ["oklch", "l", [0, 1]],
    ["srgb", "r", [0, 1]],
    ["p3", "r", [0, 1]],
  ];
  for (const [id, coord, range] of expected) {
    const meta = Color.Space.get(id).coords[coord];
    const actual = meta.range ?? meta.refRange;
    if (actual[0] !== range[0] || actual[1] !== range[1]) {
      throw new Error(
        `colorjs ${id}.${coord} range is [${actual}], expected [${range}]`,
      );
    }
  }
}

// -- Conversion ------------------------------------------------------------------

const isPolar = (space) => space in POLAR_BASE;

/** The input as a rectangular colorjs color: `none` as 0, polar via spec. */
function toRectangular(input) {
  const coords = input.coords.map((c) => c ?? 0);
  if (!isPolar(input.space)) return { space: input.space, coords };
  return {
    space: POLAR_BASE[input.space],
    coords: POLAR_TO_BASE[input.space](coords),
  };
}

function convertRect(Color, from, space) {
  if (from.space === space) return [...from.coords];
  return new Color(COLORJS_ID[from.space], from.coords).to(COLORJS_ID[space])
    .coords;
}

function polarFromRect(Color, from, space) {
  const base = convertRect(Color, from, POLAR_BASE[space]);
  return powerlessToMissing(space, POLAR_FROM_BASE[space](base));
}

/** Expected coords of `input` in every space. */
function expectedCoords(Color, input) {
  const origin = toRectangular(input);
  const expected = {};
  for (const space of SPACES) {
    if (space === input.space && !isPolar(space)) {
      expected[space] = input.coords.map((c) => c ?? 0);
    } else if (isPolar(space)) {
      expected[space] = polarFromRect(Color, origin, space);
    } else {
      expected[space] = convertRect(Color, origin, space);
    }
  }
  return expected;
}

/** Spaces whose expected coords do not convert back to the input's color. */
function lossySpaces(Color, input, expected) {
  const target = convertRect(Color, toRectangular(input), "xyz-d65");
  return SPACES.filter((space) => {
    const back = convertRect(
      Color,
      toRectangular({ space, coords: expected[space] }),
      "xyz-d65",
    );
    return back.some((c, i) => Math.abs(c - target[i]) > LOSSY_TOLERANCE);
  });
}

/** Where colorjs's own conversions disagree with ours, for the log. */
function disagreements(Color, input, expected) {
  const found = [];
  const origin = input.coords.map((c) => c ?? 0);
  const source = new Color(cjsId(input.space), origin);
  if (isPolar(input.space)) {
    const ours = toRectangular(input).coords;
    const theirs = source.to(COLORJS_ID[POLAR_BASE[input.space]]).coords;
    if (differs(ours, theirs, -1)) {
      found.push(`${POLAR_BASE[input.space]} from input: ${fmt(theirs)}`);
    }
  }
  for (const space of Object.keys(POLAR_BASE)) {
    if (space === input.space) continue;
    const theirs = source.to(space).coords;
    if (
      differs(
        expected[space],
        theirs,
        space === "hsl" || space === "hwb" ? 0 : 2,
      )
    ) {
      found.push(
        `${space}: colorjs ${fmt(theirs)}, ours ${fmt(expected[space])}`,
      );
    }
  }
  return found;
}

function cjsId(space) {
  return COLORJS_ID[space] ?? space;
}

function differs(ours, theirs, hueIndex) {
  return ours.some((c, i) => {
    const t = theirs[i];
    if (c === null || t === null || Number.isNaN(t)) {
      return !(c === null && (t === null || Number.isNaN(t)));
    }
    const delta =
      i === hueIndex ? Math.abs(((c - t + 540) % 360) - 180) : Math.abs(c - t);
    return delta > DISAGREEMENT_TOLERANCE;
  });
}

function fmt(coords) {
  return `[${coords.map((c) => (c === null ? "null" : c)).join(", ")}]`;
}

// -- Gamut -------------------------------------------------------------------------

function gamutMapped(Color, toGamutCSS, input, space) {
  const origin = toRectangular(input);
  const color = new Color(COLORJS_ID[origin.space], origin.coords);
  const mapped = toGamutCSS(color, { space: COLORJS_ID[space] });
  return mapped.coords.map((c) => Math.min(1, Math.max(0, c)));
}

// -- Output --------------------------------------------------------------------------

function literal(value) {
  if (value === null) return "null";
  if (!Number.isFinite(value)) {
    throw new Error(`Non-finite value ${value} would enter a fixture`);
  }
  // The sign of zero is not significant to any fixture consumer, and `-0`
  // would make exact `toEqual` comparisons fail for no reason.
  return Object.is(value, -0) ? "0" : String(value);
}

const tuple = (coords) => `[${coords.map(literal).join(", ")}]`;

function header(what) {
  return `/*
 * GENERATED by scripts/generate-fixtures.mjs from colorjs.io ${COLORJS_VERSION}.
 * Do not edit by hand: change the script and regenerate with the command in
 * its header. Values are full doubles; \`null\` is CSS \`none\`; never NaN.
 *
 * ${what}
 */
`;
}

function conversionsSource(fixtures) {
  const entries = fixtures.map(
    (f) => `  {
    name: ${JSON.stringify(f.name)},
    space: ${JSON.stringify(f.space)},
    coords: ${tuple(f.coords)},
    expected: {
${SPACES.map((s) => `      ${JSON.stringify(s)}: ${tuple(f.expected[s])},`).join("\n")}
    },
    lossy: [${f.lossy.map((s) => JSON.stringify(s)).join(", ")}],
  },`,
  );
  return `${header(`Conversion fixtures. Each input color (\`space\`, \`coords\`, stored as given)
 * has \`expected\` coords in every space, on our channel scales (srgb 0-1, hsl
 * s/l and hwb w/b 0-100, lab L 0-100, oklab/oklch L 0-1). \`none\` inputs
 * convert as 0. Polar results follow src/spaces/powerless.ts: a powerless hue
 * is \`null\` and its chroma/saturation 0.
 *
 * For the input's own space, \`expected\` is what conversion would produce
 * (\`none\` as 0; for polar spaces a round trip through the base space, so an
 * explicit powerless hue shows as \`null\`). A same-space convert() returns
 * the input unchanged, so test that against \`coords\` instead.
 *
 * \`lossy\` lists the spaces whose expected coords do not convert back to the
 * input's xyz-d65 within ${LOSSY_TOLERANCE} per channel (a powerless hue with its chroma
 * forced to 0, hsl's degenerate-lightness rule); test those paths separately.`)}
export const FIXTURE_SPACES = [
${SPACES.map((s) => `  ${JSON.stringify(s)},`).join("\n")}
] as const;

export type FixtureSpace = (typeof FIXTURE_SPACES)[number];

export type FixtureCoords = readonly [
  number | null,
  number | null,
  number | null,
];

export interface ConversionFixture {
  readonly name: string;
  readonly space: FixtureSpace;
  readonly coords: FixtureCoords;
  readonly expected: Readonly<Record<FixtureSpace, FixtureCoords>>;
  readonly lossy: readonly FixtureSpace[];
}

export const conversionFixtures: readonly ConversionFixture[] = [
${entries.join("\n")}
];
`;
}

function gamutSource(fixtures) {
  const entries = fixtures.map(
    (f) => `  {
    name: ${JSON.stringify(f.name)},
    space: ${JSON.stringify(f.space)},
    coords: ${tuple(f.coords)},
    toGamut: {
${GAMUT_SPACES.map((s) => `      ${JSON.stringify(s)}: ${tuple(f.toGamut[s])},`).join("\n")}
    },
  },`,
  );
  return `${header(`Gamut-mapping fixtures: the same inputs as the conversion fixtures, mapped
 * into srgb and display-p3 by colorjs.io's toGamut({ method: "css" })
 * algorithm (toGamutCSS: Binary Search Gamut Mapping with Local MINDE, spec
 * §14.2.2, deltaEOK, JND 0.02), then clamped to [0, 1]. Results are in the
 * target space. Inputs reach colorjs with \`none\` as 0 and polar inputs in
 * their rectangular base (spec sample code, so negative chroma is kept).`)}
import type {
  FixtureCoords,
  FixtureSpace,
} from "../../spaces/__fixtures__/conversions.js";

export type GamutSpace = ${GAMUT_SPACES.map((s) => JSON.stringify(s)).join(" | ")};

export interface GamutFixture {
  readonly name: string;
  readonly space: FixtureSpace;
  readonly coords: FixtureCoords;
  readonly toGamut: Readonly<Record<GamutSpace, FixtureCoords>>;
}

export const gamutFixtures: readonly GamutFixture[] = [
${entries.join("\n")}
];
`;
}

// -- Main ----------------------------------------------------------------------------

async function main() {
  const { Color, toGamutCSS } = await loadColorjs(process.argv[2]);
  assertScales(Color);

  const conversions = [];
  const gamut = [];
  for (const input of INPUTS) {
    const expected = expectedCoords(Color, input);
    const lossy = lossySpaces(Color, input, expected);
    conversions.push({ ...input, expected, lossy });

    const toGamut = {};
    for (const space of GAMUT_SPACES) {
      toGamut[space] = gamutMapped(Color, toGamutCSS, input, space);
    }
    gamut.push({ ...input, toGamut });

    for (const line of disagreements(Color, input, expected)) {
      console.log(`colorjs differs, ${input.name}: ${line}`);
    }
  }

  writeFileSync(CONVERSIONS_FILE, conversionsSource(conversions));
  writeFileSync(GAMUT_FILE, gamutSource(gamut));
  execFileSync(
    join(REPO_ROOT, "node_modules/.bin/biome"),
    ["format", "--write", CONVERSIONS_FILE, GAMUT_FILE],
    { stdio: "inherit" },
  );
  console.log(
    `Wrote ${INPUTS.length} fixtures with colorjs.io@${COLORJS_VERSION}`,
  );
}

await main();
