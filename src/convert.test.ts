import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { convert } from "./convert.js";
import { formatColor } from "./formatColor.js";
import { hexString } from "./hexString.js";
import { conversionFixtures } from "./spaces/__fixtures__/conversions.js";

describe("convert", () => {
  test("returns the input object for its own space", () => {
    const color = new Color("oklch(0.5 none 120 / none)");
    expect(convert(color, "oklch")).toBe(color);
  });

  test("returns a frozen Color in the target space", () => {
    const result = convert(new Color("#ff0000"), "display-p3");
    expect(result).toBeInstanceOf(Color);
    expect(result.space).toBe("display-p3");
    expect(Object.isFrozen(result)).toBe(true);
    expect(result.coords[0]).toBeCloseTo(0.9174875573, 9);
  });

  test("returns a full Color: branded, frozen coords, usable everywhere", () => {
    const result = convert(new Color("oklch(0.7 0.1 30 / 0.5)"), "srgb");
    expect(Object.isFrozen(result.coords)).toBe(true);
    expect(Object.keys(result)).toEqual(["space", "coords", "alpha"]);
    expect(hexString(result)).toBe(hexString(new Color(result.toString())));
    expect(`${result}`).toBe(formatColor(result));
  });

  test("keeps alpha, including none", () => {
    const half = convert(new Color("srgb", [1, 0, 0], 0.5), "oklab");
    expect(half.alpha).toBe(0.5);
    const none = convert(new Color("oklch(0.5 0.1 20 / none)"), "lab");
    expect(none.alpha).toBeNull();
  });

  test("leaves the input unchanged", () => {
    const color = new Color("color(display-p3 1.2 -0.1 none / 0.4)");
    const coords = color.coords;
    convert(color, "lch");
    expect(color.coords).toBe(coords);
    expect(color.space).toBe("display-p3");
    expect([...color.coords]).toEqual([1.2, -0.1, null]);
    expect(color.alpha).toBe(0.4);
  });

  test("matches the fixtures for every space", () => {
    for (const fixture of conversionFixtures) {
      const color = new Color(fixture.space, fixture.coords);
      for (const [space, expected] of Object.entries(fixture.expected)) {
        if (space === fixture.space) continue;
        const result = convert(color, space as Color["space"]);
        result.coords.forEach((channel, i) => {
          const want = expected[i];
          if (want === null) {
            expect(channel).toBeNull();
            return;
          }
          expect(channel).toBeCloseTo(want, 6);
        });
      }
    }
  });

  test("throws TypeError for an unknown space", () => {
    expect(() => convert(new Color("#fff"), "nope" as "srgb")).toThrow(
      TypeError,
    );
  });

  test("throws TypeError for a plain object", () => {
    const record = { space: "srgb", coords: [1, 0, 0], alpha: 1 };
    expect(() => convert(record as unknown as Color, "lab")).toThrow(TypeError);
  });

  test("throws RangeError when the result is not finite", () => {
    const huge = new Color("xyz-d65", [1e300, 0, 0]);
    expect(() => convert(huge, "lch")).toThrow(RangeError);
  });
});
