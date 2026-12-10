import { describe, expect, test } from "vitest";
import type { ChannelTuple } from "../spaces/ColorSpace.js";
import type { ColorSpaceId } from "../spaces/index.js";
import type { ColorRecord } from "./ColorRecord.js";
import { convert } from "./convert.js";
import {
  fixHues,
  interpolate,
  isPolarSpace,
  toInterpolationSpace,
} from "./interpolate.js";

function record(
  space: ColorSpaceId,
  coords: ChannelTuple,
  alpha: number | null = 1,
): ColorRecord {
  return { space, coords, alpha };
}

function expectCoords(
  actual: ColorRecord,
  expected: readonly (number | null)[],
  digits = 9,
): void {
  expected.forEach((value, i) => {
    if (value === null) {
      expect(actual.coords[i], `channel ${i}`).toBeNull();
    } else {
      expect(actual.coords[i], `channel ${i}`).toBeCloseTo(value, digits);
    }
  });
}

describe("isPolarSpace", () => {
  test("is true for hsl, hwb, lch and oklch only", () => {
    expect(["hsl", "hwb", "lch", "oklch"].every(isPolarSpace)).toBe(true);
    expect(["srgb", "lab", "oklab", "xyz-d65"].some(isPolarSpace)).toBe(false);
  });
});

describe("toInterpolationSpace: analogous components (a)", () => {
  test("same space: coords are taken as stored, explicit hue included", () => {
    const gray = record("oklch", [0.5, 0, 120]);
    expect(toInterpolationSpace(gray, "oklch").coords).toEqual([0.5, 0, 120]);
    const partial = record("hwb", [120, null, 20]);
    expect(toInterpolationSpace(partial, "hwb").coords).toEqual([
      120,
      null,
      20,
    ]);
  });

  test("a missing analogous component survives conversion as none", () => {
    // §13.4 example: the missing lch hue is carried into oklch; the
    // converted hue would otherwise be 0.
    const lch = record("lch", [50, 0.02, null]);
    const result = toInterpolationSpace(lch, "oklch");
    expect(result.space).toBe("oklch");
    expect(result.coords[2]).toBeNull();
    expect(result.coords[0]).toBeCloseTo(0.56897, 5);
  });

  test("a missing component with no analog is converted as 0", () => {
    // §13.4 example: display-p3 blue has no oklch analog.
    const p3 = record("display-p3", [0.7, 0.5, null]);
    const result = toInterpolationSpace(p3, "oklch");
    const expected = convert(record("display-p3", [0.7, 0.5, 0]), "oklch");
    expect(result.coords).toEqual(expected.coords);
    expectCoords(result, [0.63612, 0.1522, 78.748], 3);
  });

  test("rgb and xyz components are analogous one to one", () => {
    const srgb = record("srgb", [null, 0.5, 0.5]);
    const result = toInterpolationSpace(srgb, "xyz-d65");
    const converted = convert(record("srgb", [0, 0.5, 0.5]), "xyz-d65");
    expect(result.coords).toEqual([
      null,
      converted.coords[1],
      converted.coords[2],
    ]);
  });

  test("a carried none replaces a hue the conversion produced", () => {
    // WPT color-computed-color-mix-function: hwb(none 40% none) in hsl
    // converts hwb(0 40% 0%) = hsl(0 100% 70%), then the hue is re-inserted.
    const hwb = record("hwb", [null, 40, null]);
    expectCoords(toInterpolationSpace(hwb, "hsl"), [null, 100, 70]);
  });

  test("a missing alpha is carried forward", () => {
    const oklch = record("oklch", [0.5, 0.1, 30], null);
    expect(toInterpolationSpace(oklch, "srgb").alpha).toBeNull();
  });
});

describe("toInterpolationSpace: analogous sets (a)", () => {
  test("lab with a and b missing gives lch with C and H missing", () => {
    // §13.4 example: lab(50% none none) -> lch(50% none none).
    const lab = record("lab", [50, null, null]);
    expect(toInterpolationSpace(lab, "lch").coords).toEqual([50, null, null]);
  });

  test("all components missing stay missing across unrelated spaces", () => {
    // §13.4 example: rgb(none none none / 50%) -> oklab(none none none / 50%).
    const srgb = record("srgb", [null, null, null], 0.5);
    const result = toInterpolationSpace(srgb, "oklab");
    expect(result.coords).toEqual([null, null, null]);
    expect(result.alpha).toBe(0.5);
  });

  test("oklch C and H missing give oklab a and b missing", () => {
    const oklch = record("oklch", [0.1, null, null]);
    expect(toInterpolationSpace(oklch, "oklab").coords).toEqual([
      0.1,
      null,
      null,
    ]);
  });

  test("hwb whiteness and blackness pair with hsl saturation and lightness", () => {
    const hwb = record("hwb", [null, null, null]);
    expect(toInterpolationSpace(hwb, "hsl").coords).toEqual([null, null, null]);
    const hwbWithHue = record("hwb", [120, null, null]);
    const result = toInterpolationSpace(hwbWithHue, "oklch");
    // hwb h <-> oklch h; {w, b} <-> {L, C}. The hue converts from
    // hwb(120 0% 0%), pure green.
    const green = convert(record("srgb", [0, 1, 0]), "oklch");
    expectCoords(result, [null, null, green.coords[2]]);
  });

  test("a partly missing set is converted with none as 0", () => {
    const oklab = record("oklab", [0.1, null, 0.3]);
    const result = toInterpolationSpace(oklab, "oklch");
    expectCoords(result, [0.1, 0.3, 90]);
    const hsl = record("hsl", [null, null, 20]);
    // hsl h <-> hwb h is carried; {s, l} -> {w, b} is not all missing.
    expectCoords(toInterpolationSpace(hsl, "hwb"), [null, 20, 80]);
  });
});

describe("toInterpolationSpace: powerless components", () => {
  test("a powerless hue becomes missing before conversion", () => {
    // §13 step 2. hsl s 0.0005 is powerless (s <= 0.001): the hue goes
    // missing and s becomes 0 (§4.4.1), so the color converts as exact gray.
    const tinted = record("hsl", [120, 0.0005, 50]);
    const gray = record("hsl", [0, 0, 50]);
    const result = toInterpolationSpace(tinted, "oklab");
    expect(result.coords).toEqual(convert(gray, "oklab").coords);
    expect(result.coords).not.toEqual(convert(tinted, "oklab").coords);
  });

  test("a powerless hue made missing is not carried forward", () => {
    // Carry-forward is decided before powerless handling (§13 steps 1-2),
    // so the hue comes from the conversion, not from a carried none.
    // Negative chroma makes the hue powerless but is kept (§4.4.1), so the
    // converted color still has a hue: the one of lch(50 -5 0).
    const negative = record("lch", [50, -5, 120]);
    const result = toInterpolationSpace(negative, "oklch");
    const expected = convert(record("lch", [50, -5, 0]), "oklch");
    expect(result.coords).toEqual(expected.coords);
    expect(result.coords[2]).not.toBeNull();
  });

  test("no powerless handling without conversion", () => {
    const negative = record("lch", [50, -5, 120]);
    expect(toInterpolationSpace(negative, "lch").coords).toEqual([50, -5, 120]);
  });
});

describe("fixHues (d)", () => {
  test.each([
    // §13.6.1-13.6.4 worked examples (midpoints 60, 240, 110, 130, 290, 310)
    ["shorter", 30, 90, 60],
    ["longer", 30, 90, 240],
    ["increasing", 30, 190, 110],
    ["increasing", 30, 230, 130],
    ["decreasing", 30, 190, 290],
    ["decreasing", 30, 230, 310],
  ] as const)("%s %d -> %d has midpoint %d", (method, h1, h2, mid) => {
    const [a, b] = fixHues(h1, h2, method);
    expect(((((a + b) / 2) % 360) + 360) % 360).toBeCloseTo(mid, 9);
  });

  test("shorter crosses 0 in either direction", () => {
    expect(fixHues(330, 50, "shorter")).toEqual([330, 410]);
    expect(fixHues(50, 330, "shorter")).toEqual([410, 330]);
    expect(fixHues(0, 180, "shorter")).toEqual([0, 180]);
  });

  test("longer takes the full circle for equal hues", () => {
    expect(fixHues(60, 60, "longer")).toEqual([60, 420]);
    expect(fixHues(60, 240, "longer")).toEqual([60, 240]);
  });

  test("increasing and decreasing keep equal hues", () => {
    expect(fixHues(60, 60, "increasing")).toEqual([60, 60]);
    expect(fixHues(60, 60, "decreasing")).toEqual([60, 60]);
  });

  test("hues outside [0, 360) are normalised first", () => {
    expect(fixHues(-30, 30, "shorter")).toEqual([330, 390]);
    expect(fixHues(400, 20, "shorter")).toEqual([40, 20]);
    expect(fixHues(720, -720, "longer")).toEqual([0, 360]);
    expect(fixHues(-90, 90, "increasing")).toEqual([270, 450]);
    expect(fixHues(-90, 90, "decreasing")).toEqual([270, 90]);
  });
});

describe("interpolate: missing components (b)", () => {
  test("none is filled from the other color", () => {
    const a = record("oklch", [0.1, 0.2, null]);
    const b = record("oklch", [0.5, 0.6, 70]);
    expectCoords(interpolate(a, b, 0.5, "oklch", "shorter"), [0.3, 0.4, 70]);
    expectCoords(interpolate(b, a, 0.5, "oklch", "shorter"), [0.3, 0.4, 70]);
  });

  test("none in both colors stays none", () => {
    const a = record("lab", [null, 20, null]);
    const b = record("lab", [null, 60, null]);
    expect(interpolate(a, b, 0.5, "lab", "shorter").coords).toEqual([
      null,
      40,
      null,
    ]);
  });

  test("a hue made powerless by conversion takes the other hue", () => {
    // WPT: color-mix(in lch, lab(50 0 0), black) -> lch(25 0 none), and
    // gray with a colored hue takes the colored hue.
    const gray = record("lab", [50, 0, 0]);
    const black = record("srgb", [0, 0, 0]);
    expectCoords(interpolate(gray, black, 0.5, "lch", "shorter"), [
      25,
      0,
      null,
    ]);
    const red = record("lch", [50, 60, 30]);
    expectCoords(interpolate(gray, red, 0.5, "lch", "shorter"), [50, 30, 30]);
  });

  test("the result is in the interpolation space", () => {
    const a = record("srgb", [1, 0, 0]);
    const b = record("srgb", [0, 0, 1]);
    expect(interpolate(a, b, 0.5, "oklch", "shorter").space).toBe("oklch");
  });
});

describe("interpolate: premultiplied alpha (c)", () => {
  test("rectangular: spec §13.5 srgb example", () => {
    const a = record("srgb", [0.24, 0.12, 0.98], 0.4);
    const b = record("srgb", [0.62, 0.26, 0.64], 0.6);
    const result = interpolate(a, b, 0.5, "srgb", "shorter");
    expectCoords(result, [0.468, 0.204, 0.776]);
    expect(result.alpha).toBeCloseTo(0.5, 12);
  });

  test("rectangular: spec §13.5 lab example", () => {
    const a = record("lab", [66.927, 4.873, 68.622], 0.4);
    const b = record("lab", [53.503, 82.672, -33.901], 0.6);
    const result = interpolate(a, b, 0.5, "lab", "shorter");
    expectCoords(result, [58.873, 51.552, 7.108], 2);
  });

  test("polar: hue is not premultiplied (spec §13.5 lch example)", () => {
    const a = record("lch", [66.93, 68.79, 85.94], 0.4);
    const b = record("lch", [53.5, 89.35, 337.7], 0.6);
    const result = interpolate(a, b, 0.5, "lch", "shorter");
    expectCoords(result, [58.873, 81.126, 31.82], 2);
  });

  test("a none alpha takes the other alpha before premultiplying", () => {
    // §13.4 example: oklch(0.783 0.108 326.5 / 0.5) and
    // oklch(0.392 0.4 0 / none) are interpolated as both alpha 0.5.
    const a = record("oklch", [0.783, 0.108, 326.5], 0.5);
    const b = record("oklch", [0.392, 0.4, 0], null);
    const result = interpolate(a, b, 0.5, "oklch", "shorter");
    expectCoords(result, [0.5875, 0.254, 343.25]);
    expect(result.alpha).toBe(0.5);
  });

  test("both alphas none: no premultiplication, alpha stays none", () => {
    const a = record("oklab", [0.2, 0.1, 0], null);
    const b = record("oklab", [0.4, 0.3, 0.2], null);
    const result = interpolate(a, b, 0.5, "oklab", "shorter");
    expectCoords(result, [0.3, 0.2, 0.1]);
    expect(result.alpha).toBeNull();
  });

  test("alpha 0 on one side contributes no color", () => {
    const clear = record("oklab", [0.1, 0.2, 0.3], 0);
    const solid = record("oklab", [0.3, 0.4, 0.5], 1);
    const result = interpolate(clear, solid, 0.5, "oklab", "shorter");
    expectCoords(result, [0.3, 0.4, 0.5]);
    expect(result.alpha).toBe(0.5);
  });

  test("alpha 0 on both sides gives premultiplied zeros", () => {
    // WPT: color(srgb -2 -3 -4 / -5) mixed with color(srgb -4 -6 -8 / -10)
    // (alphas clamped to 0) -> color(srgb 0 0 0 / 0).
    const a = record("srgb", [-2, -3, -4], 0);
    const b = record("srgb", [-4, -6, -8], 0);
    const result = interpolate(a, b, 0.5, "srgb", "shorter");
    expect(result.coords.map((c) => Math.abs(c ?? Number.NaN))).toEqual([
      0, 0, 0,
    ]);
    expect(result.alpha).toBe(0);
  });

  test("alpha 0 on both sides keeps the interpolated hue", () => {
    const a = record("oklch", [0.1, 0.2, 120], 0);
    const b = record("oklch", [0.3, 0.4, 30], 0);
    const result = interpolate(a, b, 0.5, "oklch", "shorter");
    expectCoords(result, [0, 0, 75]);
  });

  test("interpolated alpha never leaves [0, 1] through float noise", () => {
    for (let i = 0; i <= 1000; i++) {
      const progress = i / 1000;
      const a = record("srgb", [0.1, 0.2, 0.3], 1);
      const b = record("srgb", [0.4, 0.5, 0.6], 1);
      expect(interpolate(a, b, progress, "srgb", "shorter").alpha).toBe(1);
    }
  });
});

describe("interpolate: hues (d)", () => {
  test("result hue is normalised to [0, 360)", () => {
    const a = record("oklch", [0.5, 0.1, 50]);
    const b = record("oklch", [0.5, 0.1, 330]);
    expectCoords(interpolate(a, b, 0.5, "oklch", "shorter"), [0.5, 0.1, 10]);
    const c = record("oklch", [0.5, 0.1, -30]);
    const d = record("oklch", [0.5, 0.1, 30]);
    expectCoords(interpolate(c, d, 0.5, "oklch", "shorter"), [0.5, 0.1, 0]);
  });

  test("an explicit hue is interpolated even when powerless", () => {
    // WPT: color-mix(in oklch, oklch(1 0 40deg), oklch(1 0 60deg)) -> 50.
    const a = record("oklch", [1, 0, 40]);
    const b = record("oklch", [1, 0, 60]);
    expectCoords(interpolate(a, b, 0.5, "oklch", "shorter"), [1, 0, 50]);
  });

  test("the hue method is ignored in rectangular spaces", () => {
    const a = record("oklab", [0.1, 0.2, 0.3]);
    const b = record("oklab", [0.5, 0.6, 0.7]);
    expect(interpolate(a, b, 0.5, "oklab", "longer").coords).toEqual(
      interpolate(a, b, 0.5, "oklab", "shorter").coords,
    );
  });
});

describe("interpolate: progress endpoints", () => {
  test("progress 0 and 1 give the converted endpoints", () => {
    const a = record("srgb", [0.2, 0.4, 0.6], 0.7);
    const b = record("display-p3", [0.9, 0.1, 0.3], 0.3);
    for (const space of ["oklab", "oklch", "hsl", "srgb"] as const) {
      const start = interpolate(a, b, 0, space, "shorter");
      const end = interpolate(a, b, 1, space, "shorter");
      expectCoords(start, convert(a, space).coords, 12);
      expectCoords(end, convert(b, space).coords, 12);
      expect(start.alpha).toBe(0.7);
      expect(end.alpha).toBe(0.3);
    }
  });
});
