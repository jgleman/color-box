import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { inGamut } from "./inGamut.js";
import { inGamutCoords } from "./inGamutCoords.js";
import {
  conversionFixtures,
  FIXTURE_SPACES,
} from "./spaces/__fixtures__/conversions.js";
import type { ColorSpaceId } from "./spaces/index.js";

const EPSILONS = [undefined, 0, 0.01];

function thrown(run: () => unknown): Error | undefined {
  try {
    run();
  } catch (e) {
    return e as Error;
  }
  return undefined;
}

describe("inGamutCoords", () => {
  test("agrees with inGamut for every target space and epsilon", () => {
    for (const fixture of conversionFixtures) {
      const color = new Color(fixture.space, fixture.coords);
      for (const space of FIXTURE_SPACES) {
        for (const epsilon of EPSILONS) {
          expect(
            inGamutCoords(fixture.space, fixture.coords, space, epsilon),
            `${fixture.name} in ${space}, epsilon ${epsilon}`,
          ).toBe(inGamut(color, space, epsilon));
        }
      }
    }
  });

  // The fixtures sit mostly well inside or outside each gamut; this sweep
  // crosses the srgb and display-p3 edges, where a tolerance slip would show.
  test("agrees with inGamut across the gamut edges", () => {
    const targets: ColorSpaceId[] = ["srgb", "display-p3", "hsl", "rec2020"];
    for (let lightness = 0; lightness <= 1; lightness += 0.05) {
      for (let chroma = 0; chroma <= 0.4; chroma += 0.01) {
        for (let hue = 0; hue < 360; hue += 30) {
          const coords = [lightness, chroma, hue];
          const color = new Color("oklch", coords);
          for (const space of targets) {
            expect(inGamutCoords("oklch", coords, space)).toBe(
              inGamut(color, space),
            );
          }
        }
      }
    }
  });

  test("treats none as 0", () => {
    expect(inGamutCoords("srgb", [1, null, 0], "srgb")).toBe(true);
    expect(inGamutCoords("oklch", [0.5, null, null], "srgb")).toBe(true);
  });

  test("does not change the input array", () => {
    const coords = [0.9, 0.3, 145];
    inGamutCoords("oklch", coords, "srgb");
    expect(coords).toEqual([0.9, 0.3, 145]);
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
        inGamutCoords(space as ColorSpaceId, coords as number[], "srgb"),
      );
      expect(viaColor).toBeInstanceOf(Error);
      expect(viaCoords?.constructor).toBe(viaColor?.constructor);
      expect(viaCoords?.message).toBe(viaColor?.message);
    }
  });

  test("throws TypeError for an unknown target space", () => {
    expect(() => inGamutCoords("srgb", [0, 0, 0], "nope" as "srgb")).toThrow(
      TypeError,
    );
  });

  test.each([-1, Number.NaN, Number.POSITIVE_INFINITY])(
    "throws RangeError for epsilon %s, as inGamut does",
    (epsilon) => {
      expect(() => inGamutCoords("srgb", [1, 1, 1], "srgb", epsilon)).toThrow(
        RangeError,
      );
    },
  );
});
