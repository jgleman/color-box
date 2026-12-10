import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { convert } from "./convert.js";
import { wptMixCases } from "./internal/__fixtures__/wptMix.js";
import { isPolarSpace } from "./internal/interpolate.js";
import { mix } from "./mix.js";
import type { Channel } from "./spaces/ColorSpace.js";
import { getColorSpace } from "./spaces/index.js";

/**
 * Plan task 18: coords and alpha within 1e-4, unless the fixture gives a
 * channel a looser tolerance because WPT printed it rounded.
 */
const DEFAULT_TOLERANCE = 1e-4;
const DEGREES_PER_TURN = 360;

/** Smallest difference between two angles, in degrees. */
function angleDifference(a: number, b: number): number {
  const delta = Math.abs(a - b) % DEGREES_PER_TURN;
  return Math.min(delta, DEGREES_PER_TURN - delta);
}

function difference(actual: Channel, expected: Channel, isHue: boolean) {
  if (actual === null || expected === null) {
    // none must match none exactly.
    return actual === expected ? 0 : Number.POSITIVE_INFINITY;
  }
  return isHue
    ? angleDifference(actual, expected)
    : Math.abs(actual - expected);
}

describe("mix against WPT color-mix() cases", () => {
  test("the fixture has cases from both files", () => {
    const files = new Set(wptMixCases.map((entry) => entry.file));
    expect(files).toEqual(
      new Set([
        "parsing/color-computed-color-mix-function.html",
        "color-mix-missing-components.html",
      ]),
    );
  });

  test.each(wptMixCases.map((entry) => [entry.input, entry] as const))(
    "%s",
    (_input, entry) => {
      const options =
        entry.hue === undefined
          ? { space: entry.space }
          : { space: entry.space, hue: entry.hue };
      const result = mix(
        new Color(entry.a),
        new Color(entry.b),
        entry.weight,
        options as { space: typeof entry.space },
      );
      expect(result.space).toBe(entry.space);

      const { expected } = entry;
      const actual = convert(result, expected.space);
      const hueIndex = isPolarSpace(expected.space)
        ? getColorSpace(expected.space).channels.indexOf("h")
        : -1;
      expected.coords.forEach((value, i) => {
        const gap = difference(actual.coords[i], value, i === hueIndex);
        expect(
          gap,
          `channel ${i}: got ${actual.coords[i]}, expected ${value}`,
        ).toBeLessThanOrEqual(entry.tolerances?.[i] ?? DEFAULT_TOLERANCE);
      });
      const alphaGap = difference(actual.alpha, expected.alpha, false);
      expect(
        alphaGap,
        `alpha: got ${actual.alpha}, expected ${expected.alpha}`,
      ).toBeLessThanOrEqual(DEFAULT_TOLERANCE);
    },
  );
});
