import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { convert } from "./convert.js";
import { mix } from "./mix.js";
import type { ColorSpaceId } from "./spaces/index.js";

function expectClose(
  actual: Color,
  space: ColorSpaceId,
  coords: readonly (number | null)[],
  alpha: number | null = 1,
  digits = 9,
): void {
  expect(actual.space).toBe(space);
  coords.forEach((value, i) => {
    if (value === null) expect(actual.coords[i], `channel ${i}`).toBeNull();
    else expect(actual.coords[i], `channel ${i}`).toBeCloseTo(value, digits);
  });
  if (alpha === null) expect(actual.alpha).toBeNull();
  else expect(actual.alpha).toBeCloseTo(alpha, digits);
}

const red = new Color("oklch(0.6 0.24 30)");
const yellow = new Color("oklch(0.8 0.15 90)");

describe("mix", () => {
  test("defaults to an even mix in oklab", () => {
    const a = new Color("oklab", [0.1, 0.2, 0.3]);
    const b = new Color("oklab", [0.5, 0.6, 0.7]);
    const result = mix(a, b);
    expectClose(result, "oklab", [0.3, 0.4, 0.5]);
    expect(result).toBeInstanceOf(Color);
  });

  test("same-space mix interpolates the stored coords", () => {
    const a = new Color("lab(10 20 30)");
    const b = new Color("lab(50 60 70)");
    expectClose(mix(a, b, 25, { space: "lab" }), "lab", [40, 50, 60]);
  });

  test("weight is the percentage of the first color", () => {
    const a = new Color("oklab", [0, 0, 0]);
    const b = new Color("oklab", [1, 0.4, -0.4]);
    expectClose(mix(a, b, 75), "oklab", [0.25, 0.1, -0.1]);
    expectClose(mix(a, b, 25), "oklab", [0.75, 0.3, -0.3]);
  });

  test("weight 100 and 0 give the converted endpoints", () => {
    const a = new Color("#336699");
    const b = new Color("color(display-p3 0.9 0.1 0.3 / 0.4)");
    for (const space of ["oklab", "oklch", "hsl", "srgb", "lab"] as const) {
      const first = mix(a, b, 100, { space });
      const second = mix(a, b, 0, { space });
      expectClose(first, space, convert(a, space).coords, 1, 12);
      expectClose(second, space, convert(b, space).coords, 0.4, 12);
    }
  });

  test("weight 100 still fills none from the other color", () => {
    const a = new Color("oklch(0.5 0.1 none)");
    const b = new Color("oklch(0.7 0.2 200)");
    expectClose(mix(a, b, 100, { space: "oklch" }), "oklch", [0.5, 0.1, 200]);
  });

  test("longer hue in oklch (spec §13.6.2 example)", () => {
    const result = mix(red, yellow, 50, { space: "oklch", hue: "longer" });
    expectClose(result, "oklch", [0.7, 0.195, 240]);
  });

  test("shorter is the default hue method", () => {
    const shorter = mix(red, yellow, 50, { space: "oklch", hue: "shorter" });
    expect(mix(red, yellow, 50, { space: "oklch" })).toEqual(shorter);
    expectClose(shorter, "oklch", [0.7, 0.195, 60]);
  });

  test("increasing and decreasing hue (spec §13.6.3, §13.6.4)", () => {
    const brown = new Color("oklch(0.5 0.1 30)");
    const turquoise = new Color("oklch(0.7 0.1 190)");
    const options = { space: "oklch" } as const;
    expectClose(
      mix(brown, turquoise, 50, { ...options, hue: "increasing" }),
      "oklch",
      [0.6, 0.1, 110],
    );
    expectClose(
      mix(brown, turquoise, 50, { ...options, hue: "decreasing" }),
      "oklch",
      [0.6, 0.1, 290],
    );
  });

  test("hues outside [0, 360) interpolate as angles", () => {
    const a = new Color("oklch", [0.5, 0.1, -30]);
    const b = new Color("oklch", [0.5, 0.1, 390]);
    expectClose(mix(a, b, 50, { space: "oklch" }), "oklch", [0.5, 0.1, 0]);
  });

  test("transparent contributes no color, only alpha", () => {
    const b = new Color("#336699");
    const result = mix(new Color("transparent"), b);
    expectClose(result, "oklab", convert(b, "oklab").coords, 0.5, 12);
  });

  test("a color missing everything takes the other color", () => {
    // oklch L is analogous to oklab L; {C, H} is an all-missing analogous
    // set, carried into {a, b}; alpha none takes the other alpha.
    const blank = new Color("oklch(0.5 none none / none)");
    const b = new Color("oklab(0.7 0.1 -0.05 / 0.5)");
    expectClose(mix(blank, b), "oklab", [0.6, 0.1, -0.05], 0.5);
    expectClose(mix(b, blank), "oklab", [0.6, 0.1, -0.05], 0.5);
  });

  test("both alphas none give a none alpha", () => {
    const a = new Color("oklab(0.2 0 0 / none)");
    const b = new Color("oklab(0.4 0 0 / none)");
    expectClose(mix(a, b), "oklab", [0.3, 0, 0], null);
  });

  test("returns a frozen new color and leaves the inputs unchanged", () => {
    const a = new Color("oklab", [0.1, 0.2, 0.3]);
    const b = new Color("oklab", [0.5, 0.6, 0.7]);
    const result = mix(a, b, 100);
    expect(result).not.toBe(a);
    expect(Object.isFrozen(result)).toBe(true);
    expect(a.coords).toEqual([0.1, 0.2, 0.3]);
    expect(b.coords).toEqual([0.5, 0.6, 0.7]);
  });

  test("result type follows the space option", () => {
    const inOklab: Color<"oklab"> = mix(red, yellow);
    const inHwb: Color<"hwb"> = mix(red, yellow, 50, {
      space: "hwb",
      hue: "decreasing",
    });
    expect(inOklab.space).toBe("oklab");
    expect(inHwb.space).toBe("hwb");
  });
});

describe("mix: errors", () => {
  test.each([
    -1,
    -0.0001,
    100.0001,
    101,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ])("weight %d throws RangeError", (weight) => {
    expect(() => mix(red, yellow, weight)).toThrow(RangeError);
  });

  test("weight 0 and 100 are inside the range", () => {
    expect(() => mix(red, yellow, 0)).not.toThrow();
    expect(() => mix(red, yellow, 100)).not.toThrow();
  });

  test("hue is rejected for rectangular spaces, at compile time", () => {
    const inSrgb = () =>
      // @ts-expect-error hue needs a polar space
      mix(red, yellow, 50, { space: "srgb", hue: "longer" });
    expect(inSrgb).toThrow(TypeError);
    // @ts-expect-error the default space, oklab, is not polar
    expect(() => mix(red, yellow, 50, { hue: "longer" })).toThrow(TypeError);
  });

  test("throws TypeError for bad arguments from untyped callers", () => {
    const loose = mix as (...args: unknown[]) => unknown;
    expect(() => loose("red", yellow)).toThrow(TypeError);
    expect(() => loose(red, { space: "srgb" })).toThrow(TypeError);
    expect(() => loose(red, yellow, "50")).toThrow(TypeError);
    expect(() => loose(red, yellow, null)).toThrow(TypeError);
    expect(() => loose(red, yellow, 50, "oklch")).toThrow(TypeError);
    expect(() => loose(red, yellow, 50, null)).toThrow(TypeError);
    expect(() => loose(red, yellow, 50, { space: "nope" })).toThrow(TypeError);
    expect(() => loose(red, yellow, 50, { space: "xyz" })).toThrow(TypeError);
    expect(() => loose(red, yellow, 50, { space: 5 })).toThrow(TypeError);
    expect(() => loose(red, yellow, 50, { space: "oklch", hue: 1 })).toThrow(
      TypeError,
    );
    expect(() =>
      loose(red, yellow, 50, { space: "oklch", hue: "shortest" }),
    ).toThrow(TypeError);
  });
});
