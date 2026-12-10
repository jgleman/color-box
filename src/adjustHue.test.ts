import { describe, expect, test } from "vitest";
import { adjustHue } from "./adjustHue.js";
import { Color } from "./Color.js";
import { getChannel } from "./getChannel.js";

const hue = (color: Color) => getChannel(color, "oklch", "h") as number;

describe("adjustHue", () => {
  test("adds degrees to the oklch hue", () => {
    const color = new Color("oklch", [0.5, 0.1, 120]);
    expect(adjustHue(color, 30).coords).toEqual([0.5, 0.1, 150]);
  });

  test("wraps into [0, 360)", () => {
    const color = new Color("oklch", [0.5, 0.1, 350]);
    expect(adjustHue(color, 20).coords[2]).toBeCloseTo(10, 9);
    expect(adjustHue(color, -400).coords[2]).toBeCloseTo(310, 9);
  });

  test("returns the input's space", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6]);
    const result = adjustHue(color, 90);
    expect(result.space).toBe("srgb");
    expect(hue(result)).toBeCloseTo((hue(color) + 90) % 360, 6);
  });

  test("keeps lightness and chroma", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6]);
    const result = adjustHue(color, 90);
    for (const channel of ["l", "c"] as const) {
      expect(getChannel(result, "oklch", channel)).toBeCloseTo(
        getChannel(color, "oklch", channel) as number,
        9,
      );
    }
  });

  test("keeps alpha, including none", () => {
    const none = new Color("srgb", [0.2, 0.4, 0.6], null);
    expect(adjustHue(none, 5).alpha).toBeNull();
    const half = new Color("srgb", [0.2, 0.4, 0.6], 0.3);
    expect(adjustHue(half, 5).alpha).toBe(0.3);
  });

  test("is a no-op on a gray", () => {
    const gray = new Color("#808080");
    expect(adjustHue(gray, 90)).toBe(gray);
    const oklchGray = new Color("oklch", [0.5, 0, null]);
    expect(adjustHue(oklchGray, 90)).toBe(oklchGray);
  });

  test("uses an explicitly written hue on a zero chroma color", () => {
    const color = new Color("oklch", [0.5, 0, 120]);
    expect(adjustHue(color, 30).coords).toEqual([0.5, 0, 150]);
  });

  test("amount 0 returns the input object", () => {
    const color = new Color("oklch", [0.5, 0.1, 720]);
    expect(adjustHue(color, 0)).toBe(color);
    expect(adjustHue(color, -0)).toBe(color);
  });

  test("-360, 0, 360 and 720 give hues equal mod 360", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6]);
    for (const degrees of [-360, 0, 360, 720]) {
      const result = adjustHue(color, degrees);
      const diff = Math.abs(hue(result) - hue(color));
      expect(Math.min(diff, 360 - diff)).toBeLessThan(1e-6);
    }
  });

  test("on an oklch input the stored hue is rotated without a round trip", () => {
    const color = new Color("oklch", [0.5, 0.1, 100]);
    expect(adjustHue(color, 360).coords[2]).toBe(100);
    expect(adjustHue(color, -360).coords[2]).toBe(100);
  });

  test("converting back to a polar space can make the hue powerless", () => {
    // Rotating a nearly gray hsl color: the result still converts back
    // to a valid hsl color, with the hue reading none when s is tiny.
    const color = new Color("hsl", [210, 50, 50]);
    const result = adjustHue(color, 30);
    expect(result.space).toBe("hsl");
    expect(result.coords[0]).not.toBeNull();
    const nearGray = new Color("hsl", [210, 0.0001, 50]);
    expect(adjustHue(nearGray, 30)).toBe(nearGray);
  });

  test("rejects a non-Color", () => {
    expect(() => adjustHue({} as unknown as Color, 1)).toThrow(TypeError);
  });

  test("rejects a non-number amount with TypeError", () => {
    const color = new Color("#336699");
    expect(() => adjustHue(color, "10" as unknown as number)).toThrow(
      TypeError,
    );
  });

  test("rejects a non-finite amount with RangeError", () => {
    const color = new Color("#336699");
    expect(() => adjustHue(color, Number.NaN)).toThrow(RangeError);
    expect(() => adjustHue(color, Number.POSITIVE_INFINITY)).toThrow(
      RangeError,
    );
  });
});
