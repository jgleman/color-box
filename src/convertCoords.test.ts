import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { convert } from "./convert.js";
import { convertCoords } from "./convertCoords.js";
import {
  conversionFixtures,
  FIXTURE_SPACES,
} from "./spaces/__fixtures__/conversions.js";
import type { ColorSpaceId } from "./spaces/index.js";

function thrown(run: () => unknown): Error | undefined {
  try {
    run();
  } catch (e) {
    return e as Error;
  }
  return undefined;
}

describe("convertCoords", () => {
  test("equals convert(color, to).coords for every pair of spaces", () => {
    for (const fixture of conversionFixtures) {
      const color = new Color(fixture.space, fixture.coords);
      for (const to of FIXTURE_SPACES) {
        expect(
          convertCoords(fixture.space, fixture.coords, to),
          `${fixture.name} to ${to}`,
        ).toEqual([...convert(color, to).coords]);
      }
    }
  });

  test("treats none as 0 and returns a powerless hue as none", () => {
    expect(convertCoords("srgb", [1, null, 0], "srgb-linear")).toEqual(
      convertCoords("srgb", [1, 0, 0], "srgb-linear"),
    );
    const [lightness, chroma, hue] = convertCoords("srgb", [1, 1, 1], "oklch");
    expect(lightness).toBeCloseTo(1, 9);
    expect(chroma).toBe(0);
    expect(hue).toBeNull();
  });

  test("returns a new, unfrozen array, also for the same space", () => {
    const coords = [0.2, 0.4, 0.6];
    const same = convertCoords("srgb", coords, "srgb");
    expect(same).toEqual(coords);
    expect(same).not.toBe(coords);
    expect(Object.isFrozen(same)).toBe(false);
    expect(Object.isFrozen(convertCoords("srgb", coords, "oklch"))).toBe(false);
  });

  test("does not change the input array", () => {
    const coords = [0.7, 0.1, 30];
    convertCoords("oklch", coords, "srgb");
    expect(coords).toEqual([0.7, 0.1, 30]);
  });

  test("rejects the input new Color(space, coords) rejects, the same way", () => {
    const invalid: [unknown, unknown][] = [
      ["nope", [0, 0, 0]],
      ["srgb", [0, 0]],
      ["srgb", "red"],
      ["srgb", [0, "1", 0]],
      ["srgb", [0, Number.NaN, 0]],
      ["srgb", [0, Number.POSITIVE_INFINITY, 0]],
    ];
    for (const [space, coords] of invalid) {
      const viaColor = thrown(
        () => new Color(space as ColorSpaceId, coords as number[]),
      );
      const viaCoords = thrown(() =>
        convertCoords(space as ColorSpaceId, coords as number[], "oklch"),
      );
      expect(viaColor).toBeInstanceOf(Error);
      expect(viaCoords?.constructor).toBe(viaColor?.constructor);
      expect(viaCoords?.message).toBe(viaColor?.message);
    }
  });

  test("throws TypeError for an unknown target space", () => {
    expect(() => convertCoords("srgb", [0, 0, 0], "nope" as "srgb")).toThrow(
      TypeError,
    );
  });

  test("throws RangeError when a conversion overflows", () => {
    expect(() => convertCoords("prophoto-rgb", [1e300, 0, 0], "srgb")).toThrow(
      RangeError,
    );
  });
});
