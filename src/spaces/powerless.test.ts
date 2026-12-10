import { describe, expect, test } from "vitest";
import { POWERLESS_EPSILON, powerlessToMissing } from "./powerless.js";

describe("POWERLESS_EPSILON", () => {
  test("matches the pinned CSS Color 4 CRD (2026-12-07) on our channel scales", () => {
    expect(POWERLESS_EPSILON).toEqual({
      hsl: 0.001,
      hwb: 99.999,
      lch: 0.0015,
      oklch: 0.000004,
    });
  });
});

describe("hsl: hue powerless when s <= 0.001", () => {
  test("s just under epsilon: hue none, s forced to 0", () => {
    expect(powerlessToMissing("hsl", [200, 0.0009, 50])).toEqual([null, 0, 50]);
  });

  test("s exactly at epsilon is powerless (inclusive)", () => {
    expect(powerlessToMissing("hsl", [200, 0.001, 50])).toEqual([null, 0, 50]);
  });

  test("s just over epsilon keeps hue and s", () => {
    expect(powerlessToMissing("hsl", [200, 0.0011, 50])).toEqual([
      200, 0.0011, 50,
    ]);
  });

  test("s 0 gives hue none", () => {
    expect(powerlessToMissing("hsl", [120, 0, 40])).toEqual([null, 0, 40]);
  });

  test("negative s: hue none, s not clamped", () => {
    expect(powerlessToMissing("hsl", [120, -5, 40])).toEqual([null, -5, 40]);
  });

  test("none s counts as 0: hue none, s stays none", () => {
    expect(powerlessToMissing("hsl", [120, null, 40])).toEqual([
      null,
      null,
      40,
    ]);
  });

  test("lightness is never changed", () => {
    expect(powerlessToMissing("hsl", [10, 0.0001, null])).toEqual([
      null,
      0,
      null,
    ]);
  });
});

describe("hwb: hue powerless when w + b >= 99.999", () => {
  test("w + b = 99.998 keeps hue, w and b", () => {
    expect(powerlessToMissing("hwb", [30, 50, 49.998])).toEqual([
      30, 50, 49.998,
    ]);
  });

  test("w + b = 99.999 (inclusive): hue none, b set to 100 - w", () => {
    expect(powerlessToMissing("hwb", [30, 50, 49.999])).toEqual([null, 50, 50]);
  });

  test("99.999 < w + b < 100: hue none, b set to 100 - w", () => {
    expect(powerlessToMissing("hwb", [30, 40, 59.9995])).toEqual([
      null,
      40,
      60,
    ]);
  });

  test("w + b = 100: hue none, w and b unchanged", () => {
    expect(powerlessToMissing("hwb", [30, 50, 50])).toEqual([null, 50, 50]);
  });

  test("w + b = 110: hue none, w and b unchanged", () => {
    expect(powerlessToMissing("hwb", [30, 60, 50])).toEqual([null, 60, 50]);
  });

  test("w none, b near 100: hue none, b set to 100, w stays none", () => {
    expect(powerlessToMissing("hwb", [30, null, 99.9995])).toEqual([
      null,
      null,
      100,
    ]);
  });

  test("b none, w near 100: hue none, w set to 100, b stays none", () => {
    expect(powerlessToMissing("hwb", [30, 99.9995, null])).toEqual([
      null,
      100,
      null,
    ]);
  });

  test("w and b both none count as 0: not powerless", () => {
    expect(powerlessToMissing("hwb", [30, null, null])).toEqual([
      30,
      null,
      null,
    ]);
  });
});

describe("lch: hue powerless when C <= 0.0015", () => {
  test("C just under epsilon: hue none, C forced to 0", () => {
    expect(powerlessToMissing("lch", [50, 0.0014, 40])).toEqual([50, 0, null]);
  });

  test("C exactly at epsilon is powerless (inclusive)", () => {
    expect(powerlessToMissing("lch", [50, 0.0015, 40])).toEqual([50, 0, null]);
  });

  test("C just over epsilon keeps hue and C", () => {
    expect(powerlessToMissing("lch", [50, 0.0016, 40])).toEqual([
      50, 0.0016, 40,
    ]);
  });

  test("negative C: hue none, C not clamped", () => {
    expect(powerlessToMissing("lch", [50, -1, 40])).toEqual([50, -1, null]);
  });

  test("none C counts as 0: hue none, C stays none", () => {
    expect(powerlessToMissing("lch", [50, null, 40])).toEqual([50, null, null]);
  });
});

describe("oklch: hue powerless when C <= 0.000004", () => {
  test("C just under epsilon: hue none, C forced to 0", () => {
    expect(powerlessToMissing("oklch", [0.5, 0.0000039, 40])).toEqual([
      0.5,
      0,
      null,
    ]);
  });

  test("C exactly at epsilon is powerless (inclusive)", () => {
    expect(powerlessToMissing("oklch", [0.5, 0.000004, 40])).toEqual([
      0.5,
      0,
      null,
    ]);
  });

  test("C just over epsilon keeps hue and C", () => {
    expect(powerlessToMissing("oklch", [0.5, 0.0000041, 40])).toEqual([
      0.5, 0.0000041, 40,
    ]);
  });

  test("lch's larger epsilon does not apply to oklch", () => {
    expect(powerlessToMissing("oklch", [0.5, 0.001, 40])).toEqual([
      0.5, 0.001, 40,
    ]);
  });

  test("negative C: hue none, C not clamped", () => {
    expect(powerlessToMissing("oklch", [0.5, -0.1, 30])).toEqual([
      0.5,
      -0.1,
      null,
    ]);
  });
});

describe("contract", () => {
  test("returns a new array and leaves the input unchanged", () => {
    const input = [50, 0.001, 40] as const;
    const output = powerlessToMissing("lch", input);
    expect(output).not.toBe(input);
    expect(input).toEqual([50, 0.001, 40]);
  });

  test("an already-missing hue stays missing when not powerless", () => {
    expect(powerlessToMissing("oklch", [0.5, 0.2, null])).toEqual([
      0.5,
      0.2,
      null,
    ]);
  });
});
