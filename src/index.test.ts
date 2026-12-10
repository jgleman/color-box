import { expect, test } from "@jest/globals";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cwd } from "node:process";

// Jest runs from the project root (jest.config.ts sits there).
const SRC_DIR = join(cwd(), "src");

// Every public module in src/ (one function or class per file) must be re-exported from
// index.ts; a missing line silently drops the function from the package and its docs page.
test("index.ts re-exports every public module in src/", () => {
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
