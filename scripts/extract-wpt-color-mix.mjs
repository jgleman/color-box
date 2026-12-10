/*
 * Extracts the web-platform-tests color-mix() cases into
 *   src/internal/__fixtures__/wptMix.ts
 *
 * Regenerate (from the repo root; needs network access to GitHub):
 *
 *   node scripts/extract-wpt-color-mix.mjs
 *
 * Same approach as scripts/extract-wpt-color-parsing.mjs (read its header):
 * files are fetched at WPT_COMMIT, must match the reviewed SHA-256 in FILES,
 * and their inline <script>s run in a bare `node:vm` context whose only
 * global is a stub `fuzzy_test_computed_color` that records its arguments.
 * The helpers below are copied from that script rather than shared, so
 * neither generator changes when the other does.
 *
 * `color-mix()` string parsing is a Non-goal of the library, so this script
 * (not the library) turns each `color-mix(in <space> [<hue> hue], <c1> [p1],
 * <c2> [p2])` into `mix()` arguments: the two inner color strings (the test
 * parses them with our own parser), the interpolation space, the hue
 * method, and `weight`, the percentage of the first color. Percentages are
 * normalised as CSS Color 5 color-mix() does (and as WPT's own comments on
 * these cases say: "Scale down > 100% sum", "Scale up < 100% sum, causes
 * alpha multiplication"):
 * - neither given: 50; one given: the other is 100% minus it;
 * - both given and summing to 100% or more: scaled to sum to 100%
 *   (weight = 100 * p1 / (p1 + p2)); this needs nothing `mix()` lacks;
 * - both given and summing to less than 100%: excluded, because CSS then
 *   multiplies the result's alpha by the sum, which `mix()` does not model.
 * A missing `in <space>` means oklab, as WPT's own comment says.
 *
 * Expected values become data exactly as in the parsing script: `none` as
 * null, a `%` suffix dropped (hsl/hwb percentages are on our 0-100 scale),
 * `color(xyz ...)` never appears (WPT prints xyz-d65). WPT serialises hsl
 * and hwb results as `color(srgb ...)`; the test converts our result to the
 * expected space before comparing.
 *
 * WPT's own fuzz (`epsilon`, default 0.01 in css/support/color-testcommon.js)
 * is ignored: cases are compared within 1e-4, except ROUNDED_EXPECTATIONS,
 * whose expected values WPT prints with fewer decimals than that resolves.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const WPT_COMMIT = "83a681906b5e522a6393cfbc63c08365b328fd98";
const WPT_COMMIT_DATE = "2026-12-10T15:00:35Z";
const WPT_DIR = "css/css-color";

/** Path below WPT_DIR -> SHA-256 of its content at WPT_COMMIT (reviewed). */
const FILES = {
  "parsing/color-computed-color-mix-function.html":
    "6fc11656d98ebe282f3f2f64c74551a2662719e38fd2cff9d3e37af40cf8c098",
  "color-mix-missing-components.html":
    "0980d297284ed2ed7181e5ac571ea013fe6997f511bb1782d544eb52a68714e8",
};

/**
 * Cases outside what `mix()` models. First matching rule wins; tested
 * against the input and the expected value.
 */
const EXCLUSIONS = [
  {
    pattern: /\b(?:calc|sign)\(/i,
    reason: "calc() or another math function (Non-goals)",
  },
  { pattern: /\bcurrentcolor\b/i, reason: "currentcolor (Non-goals)" },
  {
    pattern: /\(\s*from\b/i,
    reason: "relative color syntax is CSS Color 5 (Non-goals)",
  },
  {
    pattern: /color-mix\([\s\S]*color-mix\(/i,
    reason: "nested color-mix() (color-mix() parsing is a Non-goal)",
  },
];

// Kept short: they are printed in the fixture header.
const VARIADIC_REASON = "one or more than two colors (mix() takes exactly two)";
const ALPHA_MULTIPLIER_REASON =
  "sum of percentages under 100% (alpha multiplier, not modelled)";

/**
 * Inputs whose expected value WPT prints with fewer decimals than the
 * default 1e-4 resolves (e.g. `lch(64.78 65.6 301.36)` for 64.78415...),
 * found by running every case at 1e-4 and checking each failure was only
 * rounding. Their channels get `tolerances`: half a unit in the last
 * printed digit of that channel (`65.6` -> 0.05), never below 1e-4. Every
 * entry must match a case.
 */
const ROUNDED_EXPECTATIONS = new Set([
  "color-mix(in lch, white, blue)",
  "color-mix(in lch, white 10%, blue)",
  "color-mix(in lch shorter hue, red, white)",
  "color-mix(in lch shorter hue, red, black)",
  "color-mix(in lch shorter hue, red, transparent)",
  "color-mix(in lch longer hue, red, white)",
  "color-mix(in lch longer hue, red, black)",
  "color-mix(in lch longer hue, red, transparent)",
  "color-mix(in lch increasing hue, red, white)",
  "color-mix(in lch increasing hue, red, black)",
  "color-mix(in lch increasing hue, red, transparent)",
  "color-mix(in lch decreasing hue, red, white)",
  "color-mix(in lch decreasing hue, red, black)",
  "color-mix(in lch decreasing hue, red, transparent)",
  "color-mix(in oklch, white, blue)",
  "color-mix(in oklch, white 10%, blue)",
  "color-mix(in oklch longer hue, red, white)",
  "color-mix(in lab, white, blue)",
  "color-mix(in lab, white 10%, blue)",
  "color-mix(white, blue)",
  "color-mix(white 10%, blue)",
  "color-mix(in oklab, white, blue)",
  "color-mix(in oklab, white 10%, blue)",
  "color-mix(in lch, hsl(0 100% 100%), blue)",
  "color-mix(in lch, hwb(0 50.0 50.0), blue)",
  "color-mix(in lch, lch(100% 0 0), blue)",
  "color-mix(in lch, oklch(100% 0 0), blue)",
]);
const DEFAULT_TOLERANCE = 1e-4;
const HALF_UNIT = 0.5;
const DECIMAL_BASE = 10;

/** Per-channel tolerance from how many decimals WPT printed. */
function printedTolerances(expectedText) {
  const channels = expectedText
    .replace(/^[a-z-]+\(|(?: \/ [^)]*)?\)$/g, "")
    .split(" ")
    .filter((word) => /^-?[\d.]+%?$/.test(word) || word === "none");
  if (channels.length !== 3) {
    throw new Error(`Unreadable channels in ${JSON.stringify(expectedText)}`);
  }
  return channels.map((word) => {
    const decimals = word.match(/\.(\d+)/)?.[1].length ?? 0;
    const tolerance = HALF_UNIT * DECIMAL_BASE ** -decimals;
    return Math.max(DEFAULT_TOLERANCE, tolerance);
  });
}

const DEFAULT_SPACE = "oklab";
const SPACE_ALIASES = { xyz: "xyz-d65" };
const HUE_METHODS = new Set(["shorter", "longer", "increasing", "decreasing"]);
const MIX_SPACES = new Set([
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
]);
const FULL_PERCENT = 100;

const FUNCTION_SPACES = {
  hsl: "hsl",
  hwb: "hwb",
  lab: "lab",
  lch: "lch",
  oklab: "oklab",
  oklch: "oklch",
};

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT_FILE = join(REPO_ROOT, "src/internal/__fixtures__/wptMix.ts");

async function fetchFile(name) {
  const url =
    "https://raw.githubusercontent.com/web-platform-tests/wpt/" +
    `${WPT_COMMIT}/${WPT_DIR}/${name}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url}: HTTP ${response.status}`);
  }
  const text = await response.text();
  const hash = createHash("sha256").update(text, "utf8").digest("hex");
  if (hash !== FILES[name]) {
    throw new Error(
      `${name}: SHA-256 ${hash} does not match the reviewed ${FILES[name]}`,
    );
  }
  return text;
}

/** Inline scripts only; `<script src=...>` loads the harness. */
function inlineScripts(html) {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    (match) => match[1],
  );
}

/** Runs the file's test lists with a recording stub for the harness. */
function collectCalls(html) {
  const calls = [];
  const context = vm.createContext(
    {
      fuzzy_test_computed_color: (input, expected) =>
        calls.push({ input, expected }),
    },
    { codeGeneration: { strings: false, wasm: false } },
  );
  for (const script of inlineScripts(html)) {
    vm.runInContext(script, context, { timeout: 1000 });
  }
  return calls;
}

function exclusionFor(...texts) {
  const rule = EXCLUSIONS.find(({ pattern }) =>
    texts.some((text) => pattern.test(text)),
  );
  return rule?.reason ?? null;
}

/** Splits on commas outside parentheses. */
function splitTopLevel(text) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (char === "," && depth === 0) {
      parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts;
}

function fail(input, message) {
  throw new Error(`${JSON.stringify(input)}: ${message}`);
}

/** `in <space> [<method> hue]` -> { space, hue }. */
function parseMethod(input, text) {
  const words = text.split(/\s+/);
  if (words[0] !== "in" || ![2, 4].includes(words.length)) {
    fail(input, "unreadable interpolation method");
  }
  const space = SPACE_ALIASES[words[1]] ?? words[1];
  if (!MIX_SPACES.has(space)) fail(input, `unexpected space ${words[1]}`);
  if (words.length === 2) return { space, hue: null };
  if (!HUE_METHODS.has(words[2]) || words[3] !== "hue") {
    fail(input, "unreadable hue method");
  }
  return { space, hue: words[2] };
}

/** `<color> [<p>%]` or `<p>% <color>` -> { color, percent | null }. */
function parseColorPart(input, text) {
  const before = text.match(/^(\d*\.?\d+)%\s+(\S[\s\S]*)$/);
  if (before !== null) return { color: before[2], percent: Number(before[1]) };
  const after = text.match(/^([\s\S]*\S)\s+(\d*\.?\d+)%$/);
  if (after !== null) return { color: after[1], percent: Number(after[2]) };
  if (/%$/.test(text) && !/\)$/.test(text)) {
    fail(input, `unreadable color part ${JSON.stringify(text)}`);
  }
  return { color: text, percent: null };
}

/** The percentage of the first color, or a reason to exclude the case. */
function weightOf(input, p1, p2) {
  for (const p of [p1, p2]) {
    if (p !== null && !(p >= 0 && p <= FULL_PERCENT)) {
      fail(input, `percentage ${p} outside 0-100`);
    }
  }
  if (p1 === null && p2 === null) return { weight: FULL_PERCENT / 2 };
  if (p2 === null) return { weight: p1 };
  if (p1 === null) return { weight: FULL_PERCENT - p2 };
  const sum = p1 + p2;
  if (sum < FULL_PERCENT) return { reason: ALPHA_MULTIPLIER_REASON };
  if (sum === FULL_PERCENT) return { weight: p1 };
  return { weight: (FULL_PERCENT * p1) / sum };
}

/** A `color-mix()` string -> mix() arguments, or a reason to exclude. */
function parseMix(input) {
  const outer = input.match(/^color-mix\(([\s\S]*)\)$/);
  if (outer === null) fail(input, "not a color-mix()");
  const parts = splitTopLevel(outer[1]);
  let method = { space: DEFAULT_SPACE, hue: null };
  if (/^in\s/.test(parts[0])) method = parseMethod(input, parts.shift());
  if (parts.length !== 2) return { reason: VARIADIC_REASON };

  const first = parseColorPart(input, parts[0]);
  const second = parseColorPart(input, parts[1]);
  const { weight, reason } = weightOf(input, first.percent, second.percent);
  if (reason !== undefined) return { reason };
  return {
    a: first.color,
    b: second.color,
    weight,
    space: method.space,
    ...(method.hue === null ? {} : { hue: method.hue }),
  };
}

function parseChannel(text) {
  if (text === "none") return null;
  const value = Number(text.replace(/%$/, ""));
  if (!Number.isFinite(value)) {
    throw new Error(`Unreadable expected channel ${JSON.stringify(text)}`);
  }
  return value;
}

/** Turns WPT's expected serialisation into data (see header). */
function parseExpected(text) {
  const modern = text.match(/^([a-z]+)\(([^/]+?)(?: \/ ([^/]+))?\)$/);
  if (modern === null) {
    throw new Error(`Unreadable expected value ${JSON.stringify(text)}`);
  }
  const [, name, channelText, alphaText] = modern;
  let space = FUNCTION_SPACES[name];
  let channels = channelText.split(" ");
  if (name === "color") {
    space = channels[0];
    channels = channels.slice(1);
    if (!MIX_SPACES.has(space) || FUNCTION_SPACES[space] !== undefined) {
      throw new Error(`Unexpected color() space in ${JSON.stringify(text)}`);
    }
  }
  if (space === undefined || channels.length !== 3) {
    throw new Error(`Unreadable expected value ${JSON.stringify(text)}`);
  }
  return {
    space,
    coords: channels.map(parseChannel),
    alpha: alphaText === undefined ? 1 : parseChannel(alphaText),
  };
}

/** JSON with non-ASCII characters escaped, so look-alikes stay visible. */
function literal(value) {
  return JSON.stringify(value).replace(
    /[^\x20-\x7e]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

function summaryLines(summaries) {
  const lines = [];
  for (const { file, included, excluded } of summaries) {
    const total =
      included + Object.values(excluded).reduce((sum, n) => sum + n, 0);
    lines.push(` * ${file}: ${included} of ${total} cases included`);
    for (const [reason, count] of Object.entries(excluded)) {
      lines.push(` *   excluded ${count}: ${reason}`);
    }
  }
  return lines;
}

function fixtureSource(cases, summaries) {
  const entries = cases.map((entry) => `  ${literal(entry)},`);
  return `/*
 * GENERATED by scripts/extract-wpt-color-mix.mjs. Do not edit by hand:
 * change the script and rerun it (command in its header).
 *
 * web-platform-tests ${WPT_DIR}/, commit
 * ${WPT_COMMIT} (${WPT_COMMIT_DATE}).
 * Each file's inline test list was run with a recording stub for
 * fuzzy_test_computed_color, and each color-mix() turned into mix()
 * arguments by the script: \`a\` and \`b\` (color strings), \`weight\` (the
 * percentage of \`a\`, normalised as in the script header), \`space\` and
 * \`hue\` (absent: shorter). \`expected\` is WPT's expected value in
 * \`space\` on our channel scales, \`null\` for none; hsl and hwb results are
 * expected as srgb. \`tolerances\`, when present, replace the default 1e-4
 * per channel because WPT printed the expected value rounded
 * (ROUNDED_EXPECTATIONS in the script).
 *
 * Per file:
${summaryLines(summaries).join("\n")}
 */

import type { Channel, ChannelTuple } from "../../spaces/ColorSpace.js";
import type { ColorSpaceId } from "../../spaces/index.js";
import type { HueInterpolation } from "../interpolate.js";

export const WPT_COMMIT = ${literal(WPT_COMMIT)};

export interface WptMixCase {
  readonly file: string;
  readonly input: string;
  readonly a: string;
  readonly b: string;
  readonly weight: number;
  readonly space: ColorSpaceId;
  readonly hue?: HueInterpolation;
  readonly expected: {
    readonly space: ColorSpaceId;
    readonly coords: ChannelTuple;
    readonly alpha: Channel;
  };
  readonly tolerances?: readonly [number, number, number];
}

export const wptMixCases: readonly WptMixCase[] = [
${entries.join("\n")}
];
`;
}

async function main() {
  const cases = [];
  const summaries = [];
  const roundedSeen = new Set();

  for (const file of Object.keys(FILES)) {
    const summary = { file, included: 0, excluded: {} };
    const exclude = (reason) => {
      summary.excluded[reason] = (summary.excluded[reason] ?? 0) + 1;
    };

    for (const { input, expected } of collectCalls(await fetchFile(file))) {
      const reason = exclusionFor(input, expected);
      if (reason !== null) {
        exclude(reason);
        continue;
      }
      const parsed = parseMix(input);
      if (parsed.reason !== undefined) {
        exclude(parsed.reason);
        continue;
      }
      const entry = {
        file,
        input,
        ...parsed,
        expected: parseExpected(expected),
      };
      if (ROUNDED_EXPECTATIONS.has(input)) {
        entry.tolerances = printedTolerances(expected);
        roundedSeen.add(input);
      }
      cases.push(entry);
      summary.included += 1;
    }
    summaries.push(summary);
  }

  const unused = [...ROUNDED_EXPECTATIONS].filter(
    (input) => !roundedSeen.has(input),
  );
  if (unused.length > 0) {
    throw new Error(`ROUNDED_EXPECTATIONS not found: ${unused.join(", ")}`);
  }

  writeFileSync(OUTPUT_FILE, fixtureSource(cases, summaries));
  execFileSync(
    join(REPO_ROOT, "node_modules/.bin/biome"),
    ["format", "--write", OUTPUT_FILE],
    { stdio: "inherit" },
  );
  console.log(`Wrote ${cases.length} cases from WPT ${WPT_COMMIT}`);
}

await main();
