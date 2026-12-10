import { beforeAll, describe, expect, test, vi } from "vitest";
import * as first from "./index.js";

// Two installed copies of the package (nested node_modules, a bundled
// dependency) each load their own Color class. vi.resetModules() empties
// Vitest's module registry, so the dynamic import below evaluates every
// module again and gives a second, independent copy of the library.
let second: typeof first;

beforeAll(async () => {
  vi.resetModules();
  second = await import("./index.js");
});

describe("colors from a second copy of the package", () => {
  test("the second copy really is a separate class", () => {
    expect(second.Color).not.toBe(first.Color);
    expect(new second.Color("red") instanceof first.Color).toBe(false);
  });

  test("are accepted by this copy's functions", () => {
    const other = new second.Color("#336699");
    expect(first.hexString(other)).toBe("#336699");
    expect(first.getAlpha(other)).toBe(1);
    const lighter = first.lighten(other, 10);
    expect(lighter.space).toBe("srgb");
    expect(lighter).toBeInstanceOf(first.Color);
  });

  test("compare equal to this copy's colors", () => {
    const other = new second.Color("oklch(0.5 0.1 30 / 0.5)");
    const own = new first.Color("oklch(0.5 0.1 30 / 0.5)");
    expect(first.equals(other, own)).toBe(true);
    expect(first.equals(own, other, { epsilon: 1e-9 })).toBe(true);
    expect(second.equals(own, other)).toBe(true);
  });

  test("mix and convert with this copy's colors", () => {
    const other = new second.Color("srgb", [1, 0, 0]);
    const own = new first.Color("srgb", [0, 0, 1]);
    const mixed = first.mix(other, own, 50, { space: "srgb" });
    expect(mixed.coords).toEqual([0.5, 0, 0.5]);
    const converted = first.convert(other, "oklab");
    expect(converted).toBeInstanceOf(first.Color);
    expect(
      first.equals(converted, second.convert(other, "oklab"), {
        epsilon: 1e-12,
      }),
    ).toBe(true);
    expect(first.convert(other, "srgb")).toBe(other);
  });
});
