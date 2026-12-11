import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import * as api from "./index.js";

const SRC_DIR = dirname(fileURLToPath(import.meta.url));

// Every public module in src/ (one function or class per file) must be
// re-exported from index.ts; a forgotten line silently drops it from the
// package.
test("index.ts re-exports every top-level module in src/", () => {
  const modules = readdirSync(SRC_DIR)
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
    .filter((file) => file !== "index.ts")
    .map((file) => file.replace(/\.ts$/, ""));
  const index = readFileSync(join(SRC_DIR, "index.ts"), "utf8");

  const missing = modules.filter(
    (name) => !index.includes(`export * from "./${name}.js";`),
  );
  expect(missing).toEqual([]);
});

// The 3.0 API grows task by task; this pins the surface so a stray export
// (or a module left out of index.ts) is a visible diff. Types are
// compile-time only and not listed.
test("index.ts exports exactly the public runtime API", () => {
  expect(Object.keys(api).sort()).toEqual([
    "Color",
    "ColorParseError",
    "adjustHue",
    "analogous",
    "complement",
    "contrast",
    "convert",
    "convertCoords",
    "darken",
    "deltaEOK",
    "desaturate",
    "equals",
    "formatColor",
    "getAlpha",
    "getChannel",
    "grayscale",
    "hexString",
    "hslString",
    "inGamut",
    "inGamutCoords",
    "invert",
    "lighten",
    "mix",
    "parseColor",
    "readableColor",
    "relativeLuminance",
    "rgbString",
    "saturate",
    "setAlpha",
    "setChannel",
    "splitComplement",
    "toGamut",
    "triadic",
  ]);
});
