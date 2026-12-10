// Packaging check, enforced in CI.
//
// `dist/` is gitignored, so a clean checkout packs without it and the
// resulting tarball fails to import with ERR_MODULE_NOT_FOUND. This script
// packs the package (the `prepack` script builds it first), asserts the
// tarball contains the built entry points, installs the tarball into a
// throwaway project, and smoke-tests it from both ESM and CommonJS.
//
// CommonJS works because Node >= 24 supports require(esm), so a CommonJS
// consumer can load this ESM-only package.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE_NAME = "@jgleman/color-box";
const REQUIRED_FILES = ["dist/index.mjs", "dist/index.d.ts"];
const COLOR_HEX = "#336699";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const ESM_SMOKE = `import { Color, hexString } from ${JSON.stringify(PACKAGE_NAME)};
if (hexString(new Color(${JSON.stringify(COLOR_HEX)})) !== ${JSON.stringify(COLOR_HEX)}) {
  throw new Error("ESM smoke: unexpected hexString result");
}
`;

const CJS_SMOKE = `const { Color, hexString } = require(${JSON.stringify(PACKAGE_NAME)});
if (hexString(new Color(${JSON.stringify(COLOR_HEX)})) !== ${JSON.stringify(COLOR_HEX)}) {
  throw new Error("CJS smoke: unexpected hexString result");
}
`;

// Argument arrays only, never shell strings. stderr is inherited so the
// prepack build output and any npm error stay visible in CI logs.
function run(command, args, cwd) {
  return execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
}

function packTarball(dir) {
  const output = run(
    "npm",
    ["pack", "--json", "--pack-destination", dir],
    ROOT,
  );
  // Lifecycle scripts (prepack) can print to stdout ahead of the JSON array,
  // so parse from the last line that opens a top-level array.
  const jsonStart = output.lastIndexOf("\n[");
  const [info] = JSON.parse(
    jsonStart === -1 ? output : output.slice(jsonStart),
  );
  const packed = info.files.map((file) => file.path);
  const missing = REQUIRED_FILES.filter((file) => !packed.includes(file));
  if (missing.length > 0) {
    throw new Error(`tarball is missing: ${missing.join(", ")}`);
  }
  return join(dir, info.filename);
}

function smokeTest(dir, tarball) {
  const project = join(dir, "project");
  mkdirSync(project);
  writeFileSync(
    join(project, "package.json"),
    JSON.stringify({ name: "pack-check", private: true }),
  );
  run("npm", ["install", "--no-audit", "--no-fund", tarball], project);

  writeFileSync(join(project, "smoke.mjs"), ESM_SMOKE);
  run("node", ["smoke.mjs"], project);

  writeFileSync(join(project, "smoke.cjs"), CJS_SMOKE);
  run("node", ["smoke.cjs"], project);
}

function main() {
  const dir = mkdtempSync(join(tmpdir(), "color-box-pack-"));
  try {
    smokeTest(dir, packTarball(dir));
    console.log("ok   tarball contains dist/ and imports from ESM and CJS");
    return 0;
  } catch (error) {
    console.error(`FAIL pack check: ${error.message}`);
    return 1;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

process.exit(main());
