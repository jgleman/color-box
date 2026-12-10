import { describe, expect, expectTypeOf, test } from "vitest";
import { FIXTURE_SPACES } from "./__fixtures__/conversions.js";
import {
  type ColorSpaceChannels,
  type ColorSpaceId,
  colorSpaces,
  getColorSpace,
  isColorSpaceId,
} from "./index.js";

const ids = Object.keys(colorSpaces) as ColorSpaceId[];

describe("colorSpaces", () => {
  test("registers exactly the 15 CSS Color 4 spaces", () => {
    expect([...ids].sort()).toEqual([...FIXTURE_SPACES].sort());
  });

  test.each(ids)("%s is keyed by its own id", (id) => {
    expect(colorSpaces[id].id).toBe(id);
  });

  test.each(ids)("%s has a registered base that reaches xyz-d65", (id) => {
    const visited = new Set<string>();
    let current: string | null = id;
    while (current !== null) {
      expect(visited.has(current)).toBe(false);
      visited.add(current);
      expect(isColorSpaceId(current)).toBe(true);
      current = getColorSpace(current).base;
    }
    expect(visited.has("xyz-d65")).toBe(true);
  });

  test("only xyz-d65 has no base", () => {
    expect(ids.filter((id) => colorSpaces[id].base === null)).toEqual([
      "xyz-d65",
    ]);
  });
});

describe("getColorSpace", () => {
  test.each(ids)("returns the registered %s", (id) => {
    expect(getColorSpace(id)).toBe(colorSpaces[id]);
  });

  // Inherited Object.prototype keys must not count as spaces.
  test.each([
    "",
    "nope",
    "SRGB",
    " srgb",
    "xyz",
    "toString",
    "constructor",
    "__proto__",
    "hasOwnProperty",
  ])("throws TypeError for unknown id %j", (id) => {
    expect(() => getColorSpace(id)).toThrow(TypeError);
    expect(isColorSpaceId(id)).toBe(false);
  });
});

describe("types", () => {
  test("ColorSpaceChannels maps each id to its channel tuple", () => {
    expectTypeOf<ColorSpaceChannels["oklch"]>().toEqualTypeOf<
      readonly ["l", "c", "h"]
    >();
    expectTypeOf<ColorSpaceChannels["hwb"]>().toEqualTypeOf<
      readonly ["h", "w", "b"]
    >();
    expectTypeOf<ColorSpaceChannels["xyz-d50"]>().toEqualTypeOf<
      readonly ["x", "y", "z"]
    >();
  });

  test("ColorSpaceId is the union of registered ids", () => {
    expectTypeOf<"srgb">().toExtend<ColorSpaceId>();
    expectTypeOf<"display-p3-linear">().toExtend<ColorSpaceId>();
    // `xyz` is a parser alias of xyz-d65, not a space of its own.
    expectTypeOf<"xyz">().not.toExtend<ColorSpaceId>();
  });
});
