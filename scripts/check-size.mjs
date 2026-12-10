// Bundle-size budget for the built package, enforced in CI.
//
// Bundles two smoke files against dist/index.mjs with a pinned esbuild and
// compares the gzip size with the budgets below. Run `npm run build` first;
// this script only reads dist/.
//
// Budget rule: today's measurement rounded up to the next 100 B, plus 5%
// headroom rounded up to the next 10 B. Raise a budget only deliberately.
//
//   smoke file       task 12 baseline   measured (task 20)   budget
//   single Color     9139 B             12890 B              13550 B
//   all exports      9133 B             13154 B              13860 B
//
// The baseline was taken with `gzip -9`; this script gzips in Node
// (zlib level 9), which can differ by a few bytes, so the budgets come from
// this script's own measurement.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

// Same version as the task 12 baseline, so the numbers stay comparable.
const ESBUILD_VERSION = "0.28.2";
const GZIP_LEVEL = 9;

const ENTRY = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "dist",
  "index.mjs",
);

// Budgets in gzip bytes.
const SMOKE_FILES = [
  {
    name: "new Color(string) only",
    budget: 13550,
    source: `import { Color } from ${JSON.stringify(ENTRY)};\nconsole.log(new Color("#fff"));\n`,
  },
  {
    name: "all exports",
    budget: 13860,
    source: `import * as api from ${JSON.stringify(ENTRY)};\nconsole.log(api);\n`,
  },
];

function gzipSize(dir, smoke, index) {
  const input = join(dir, `smoke${index}.mjs`);
  writeFileSync(input, smoke.source);
  const bundle = execFileSync(
    "npx",
    [
      "--yes",
      `esbuild@${ESBUILD_VERSION}`,
      input,
      "--bundle",
      "--minify",
      "--format=esm",
      "--log-level=error",
    ],
    { encoding: "buffer", maxBuffer: 16 * 1024 * 1024 },
  );
  return gzipSync(bundle, { level: GZIP_LEVEL }).length;
}

function main() {
  try {
    readFileSync(ENTRY);
  } catch {
    console.error(`${ENTRY} not found; run "npm run build" first.`);
    return 1;
  }

  const dir = mkdtempSync(join(tmpdir(), "color-box-size-"));
  let failed = false;
  try {
    SMOKE_FILES.forEach((smoke, index) => {
      const size = gzipSize(dir, smoke, index);
      const isOver = size > smoke.budget;
      failed ||= isOver;
      console.log(
        `${isOver ? "FAIL" : "ok  "} ${smoke.name}: ${size} B gzip (budget ${smoke.budget} B)`,
      );
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  if (failed) {
    console.error("Bundle size is over budget; see scripts/check-size.mjs.");
    return 1;
  }
  return 0;
}

process.exit(main());
