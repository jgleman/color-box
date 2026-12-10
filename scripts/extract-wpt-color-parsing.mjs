/*
 * Extracts the web-platform-tests color parsing cases into
 *   src/internal/parse/__fixtures__/wpt.ts
 *
 * Regenerate (from the repo root; needs network access to GitHub):
 *
 *   node scripts/extract-wpt-color-parsing.mjs
 *
 * The files are fetched from raw.githubusercontent.com at WPT_COMMIT and
 * must match the SHA-256 recorded in FILES. The test lists in WPT are
 * JavaScript (loops over color spaces, template literals), so the script
 * runs each inline <script> in a bare `node:vm` context whose only globals
 * are stub harness functions that record their arguments. `vm` is not a
 * security boundary: that is why the hashes are pinned. To move to a newer
 * WPT commit, read the new files first, then update WPT_COMMIT,
 * WPT_COMMIT_DATE and every hash.
 *
 * How cases are classified:
 * - `test_valid_value` / `fuzzy_test_valid_color` calls are valid cases. The
 *   expected serialisation (the input itself when WPT gives none) is turned
 *   into data here, so the tests never use our own parser to read it:
 *   `rgb(r, g, b)` / `rgba(r, g, b, a)` (WPT's legacy serialisation, 0-255
 *   rounded) become `{ kind: "rgb" }`; every other function form becomes
 *   `{ kind: "coords" }` in the matching space, `none` as null and a `%`
 *   suffix dropped (WPT prints hsl/hwb s, l, w, b on our 0-100 scale).
 *   Named-color keywords are serialised by WPT as themselves; their sRGB
 *   value comes from KEYWORD_RGB (spec §6.1, §6.3).
 * - `test_invalid_value` calls are invalid cases.
 * - Cases whose input or expected value matches an EXCLUSIONS rule are left
 *   out and only counted, per file and reason, in the fixture header.
 *
 * Spec: CSS Color 4, W3C CRD of 7 December 2026,
 * https://www.w3.org/TR/2026/CRD-css-color-4-20261207/
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const WPT_COMMIT = "83a681906b5e522a6393cfbc63c08365b328fd98";
const WPT_COMMIT_DATE = "2026-12-10T15:00:35Z";
const WPT_DIR = "css/css-color/parsing";

/** File name -> SHA-256 of its content at WPT_COMMIT (reviewed). */
const FILES = {
  "color-valid.html":
    "55f5c21fd5075067a120e3162fc68dee1e6ccc8d74c4d6b65d07479f27e7a003",
  "color-valid-rgb.html":
    "30c1f88ce10f762f0778a7756e6d86e8851d9e89a86390ac5da491d2e9e02395",
  "color-valid-hsl.html":
    "27dec50890a4dcc255658857f12e39ad6c48d0c1cbc61b947eba1342a5bef1a7",
  "color-valid-hwb.html":
    "20cd1e44275f1cc8d6a889b2a8703f0093505950b4c05f97e76877d6365c8524",
  "color-valid-lab.html":
    "439fe618e46983cf0664507b64055a031c6ec219ef2e6716d662990381c9f8ef",
  "color-valid-color-function.html":
    "6c7e2feba04fa9972691299e5fe424f083aa72f7f46eacc32244334cc48f9df5",
  "color-invalid.html":
    "1d054297913aec9c6612ffb34b39577216ed484fd01e4b37deb2634ac0707baf",
  "color-invalid-rgb.html":
    "1552dc83ca7868ca92ce852d48202b77e407d17981a6f41032db42e3c640dc74",
  "color-invalid-hsl.html":
    "226a9cf581fb22d70b2d0b7e27de9330b5e9b8886c20a07a3af19da3d7d525b9",
  "color-invalid-hwb.html":
    "9adc988df502c3ff49c134ceeedcfd3f1064ff1513b4bf446de1a6127f00ed4e",
  "color-invalid-lab.html":
    "2e9df2554b1fdadff41f02eb4a0f0a1cd638f8edf7a049d5ce7c943116a13922",
  "color-invalid-color-function.html":
    "2e8a5ef38a2f633437e19488a3f616c4d82d0ecf814a5f64340cfdad19093284",
  "color-invalid-hex-color.html":
    "21530ccc6e4348e028eb2c5109be33f1b1d86ac4a8281723bad0fb65773f3816",
  "color-invalid-named-color.html":
    "ecb7cb213890cb73b785fbe6059749a321d417a2dca7786941f90b3f47d5dadc",
};

/**
 * Syntax outside the plan's scope (Non-goals). First matching rule wins;
 * tested against both the input and the expected serialisation.
 */
const EXCLUSIONS = [
  {
    pattern: /\b(?:calc|sign)\(/i,
    reason: "calc() or another math function (Non-goals)",
  },
  { pattern: /\bcurrentcolor\b/i, reason: "currentcolor (Non-goals)" },
  {
    pattern: /\blight-dark\(/i,
    reason: "light-dark() is CSS Color 5 (Non-goals)",
  },
  {
    pattern: /\bcolor-mix\(/i,
    reason: "color-mix() is CSS Color 5 (Non-goals)",
  },
  {
    pattern: /\(\s*from\b/i,
    reason: "relative color syntax is CSS Color 5 (Non-goals)",
  },
];

/**
 * WPT serialises named colors as the keyword. sRGB values from the spec's
 * named-color table (§6.1) and `transparent` (§6.3, transparent black).
 */
const KEYWORD_RGB = {
  red: { rgb: [255, 0, 0], alpha: 1 },
  magenta: { rgb: [255, 0, 255], alpha: 1 },
  transparent: { rgb: [0, 0, 0], alpha: 0 },
};

/**
 * Valid cases whose expected value WPT prints rounded: `1.28rad` is
 * 73.33859777... degrees, printed as 73.3386 (4 decimals). Their tolerance
 * is half a unit in that last printed digit instead of the default 1e-6.
 */
const ROUNDED_EXPECTATIONS = {
  "lch(10 20 1.28rad)": 5e-5,
  "oklch(0.1 0.2 1.28rad)": 5e-5,
};

const FUNCTION_SPACES = {
  hsl: "hsl",
  hwb: "hwb",
  lab: "lab",
  lch: "lch",
  oklab: "oklab",
  oklch: "oklch",
};

const COLOR_FUNCTION_SPACES = new Set([
  "srgb",
  "srgb-linear",
  "display-p3",
  "display-p3-linear",
  "a98-rgb",
  "prophoto-rgb",
  "rec2020",
  "xyz-d50",
  "xyz-d65",
]);

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT_FILE = join(REPO_ROOT, "src/internal/parse/__fixtures__/wpt.ts");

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

/** Runs the file's test lists with recording stubs for the harness. */
function collectCalls(html) {
  const valid = [];
  const invalid = [];
  const recordValid = (input, expected) => {
    valid.push({ input, expected: expected ?? input });
  };
  const context = vm.createContext(
    {
      test_valid_value: (_property, input, expected) =>
        recordValid(input, expected),
      fuzzy_test_valid_color: recordValid,
      test_invalid_value: (_property, input) => invalid.push({ input }),
    },
    { codeGeneration: { strings: false, wasm: false } },
  );
  for (const script of inlineScripts(html)) {
    vm.runInContext(script, context, { timeout: 1000 });
  }
  return { valid, invalid };
}

function exclusionFor(...texts) {
  const rule = EXCLUSIONS.find(({ pattern }) =>
    texts.some((text) => pattern.test(text)),
  );
  return rule?.reason ?? null;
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
  const keyword = KEYWORD_RGB[text];
  if (keyword !== undefined) return { kind: "rgb", ...keyword };

  const legacy = text.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/);
  if (legacy !== null) {
    const [, r, g, b, alpha] = legacy;
    return {
      kind: "rgb",
      rgb: [Number(r), Number(g), Number(b)],
      alpha: alpha === undefined ? 1 : Number(alpha),
    };
  }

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
    if (!COLOR_FUNCTION_SPACES.has(space)) {
      throw new Error(`Unexpected color() space in ${JSON.stringify(text)}`);
    }
  }
  if (space === undefined || channels.length !== 3) {
    throw new Error(`Unreadable expected value ${JSON.stringify(text)}`);
  }
  return {
    kind: "coords",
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
  for (const { file, valid, invalid, excluded } of summaries) {
    lines.push(` * ${file}: ${valid} valid, ${invalid} invalid included`);
    for (const [reason, count] of Object.entries(excluded)) {
      lines.push(` *   excluded ${count}: ${reason}`);
    }
  }
  return lines;
}

function fixtureSource(validCases, invalidCases, summaries) {
  const valid = validCases.map((entry) => `  ${literal(entry)},`);
  const invalid = invalidCases.map((entry) => `  ${literal(entry)},`);
  return `/*
 * GENERATED by scripts/extract-wpt-color-parsing.mjs. Do not edit by hand:
 * change the script and rerun it (command in its header).
 *
 * web-platform-tests ${WPT_DIR}/, commit
 * ${WPT_COMMIT} (${WPT_COMMIT_DATE}).
 * Each file's inline test lists were run with recording stubs for
 * test_valid_value, fuzzy_test_valid_color and test_invalid_value.
 *
 * Valid cases: \`expected\` is WPT's expected serialisation as data.
 * \`kind: "rgb"\` is WPT's legacy rgb()/rgba() output (0-255, rounded);
 * \`kind: "coords"\` is the color in \`space\` on our channel scales, \`null\`
 * for none, hues as WPT prints them (normalised to [0, 360)).
 * \`tolerance\`, when present, replaces the default coords tolerance because
 * WPT rounded the expected value (see ROUNDED_EXPECTATIONS in the script).
 *
 * Per file (cases using syntax outside the plan's scope are excluded):
${summaryLines(summaries).join("\n")}
 */

import type { Channel, ChannelTuple } from "../../../spaces/ColorSpace.js";
import type { ColorSpaceId } from "../../../spaces/index.js";

export const WPT_COMMIT = ${literal(WPT_COMMIT)};

export type WptExpected =
  | {
      readonly kind: "rgb";
      readonly rgb: readonly [number, number, number];
      readonly alpha: number;
    }
  | {
      readonly kind: "coords";
      readonly space: ColorSpaceId;
      readonly coords: ChannelTuple;
      readonly alpha: Channel;
    };

export interface WptValidCase {
  readonly file: string;
  readonly input: string;
  readonly expected: WptExpected;
  readonly tolerance?: number;
}

export interface WptInvalidCase {
  readonly file: string;
  readonly input: string;
}

export const wptValidCases: readonly WptValidCase[] = [
${valid.join("\n")}
];

export const wptInvalidCases: readonly WptInvalidCase[] = [
${invalid.join("\n")}
];
`;
}

async function main() {
  const validCases = [];
  const invalidCases = [];
  const summaries = [];
  const roundedSeen = new Set();

  for (const file of Object.keys(FILES)) {
    const { valid, invalid } = collectCalls(await fetchFile(file));
    const summary = { file, valid: 0, invalid: 0, excluded: {} };
    const exclude = (reason) => {
      summary.excluded[reason] = (summary.excluded[reason] ?? 0) + 1;
    };

    for (const { input, expected } of valid) {
      const reason = exclusionFor(input, expected);
      if (reason !== null) {
        exclude(reason);
        continue;
      }
      const entry = { file, input, expected: parseExpected(expected) };
      const tolerance = ROUNDED_EXPECTATIONS[input];
      if (tolerance !== undefined) {
        entry.tolerance = tolerance;
        roundedSeen.add(input);
      }
      validCases.push(entry);
      summary.valid += 1;
    }

    for (const { input } of invalid) {
      const reason = exclusionFor(input);
      if (reason !== null) {
        exclude(reason);
        continue;
      }
      invalidCases.push({ file, input });
      summary.invalid += 1;
    }
    summaries.push(summary);
  }

  const unused = Object.keys(ROUNDED_EXPECTATIONS).filter(
    (input) => !roundedSeen.has(input),
  );
  if (unused.length > 0) {
    throw new Error(`ROUNDED_EXPECTATIONS not found: ${unused.join(", ")}`);
  }

  writeFileSync(
    OUTPUT_FILE,
    fixtureSource(validCases, invalidCases, summaries),
  );
  execFileSync(
    join(REPO_ROOT, "node_modules/.bin/biome"),
    ["format", "--write", OUTPUT_FILE],
    { stdio: "inherit" },
  );
  console.log(
    `Wrote ${validCases.length} valid and ${invalidCases.length} invalid ` +
      `cases from WPT ${WPT_COMMIT}`,
  );
}

await main();
