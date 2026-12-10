import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { darken } from "./darken.js";
import { getChannel } from "./getChannel.js";
import { lighten } from "./lighten.js";

const lightness = (color: Color) => getChannel(color, "oklch", "l") as number;

describe("lighten and darken", () => {
  test("lighten adds amount / 100 to oklch lightness", () => {
    const color = new Color("oklch", [0.5, 0.1, 120]);
    expect(lighten(color, 10).coords).toEqual([0.6, 0.1, 120]);
  });

  test("darken subtracts amount / 100 from oklch lightness", () => {
    const color = new Color("oklch", [0.5, 0.1, 120]);
    expect(darken(color, 10).coords).toEqual([0.4, 0.1, 120]);
  });

  test("returns the input's space", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6]);
    expect(lighten(color, 10).space).toBe("srgb");
    expect(darken(color, 10).space).toBe("srgb");
    expect(lightness(lighten(color, 10))).toBeCloseTo(
      lightness(color) + 0.1,
      9,
    );
  });

  test("keeps alpha, including none", () => {
    expect(lighten(new Color("srgb", [0.2, 0.4, 0.6], 0.3), 5).alpha).toBe(0.3);
    const none = new Color("srgb", [0.2, 0.4, 0.6], null);
    expect(darken(none, 5).alpha).toBeNull();
  });

  test("clamps lightness to 0 and 1", () => {
    const color = new Color("oklch", [0.95, 0.1, 120]);
    expect(lighten(color, 50).coords[0]).toBe(1);
    expect(darken(color, 150).coords[0]).toBe(0);
  });

  test("returns the input when the clamped value is unchanged", () => {
    const white = new Color("oklch", [1, 0.1, 120]);
    expect(lighten(white, 10)).toBe(white);
    const black = new Color("oklch", [0, 0.1, 120]);
    expect(darken(black, 10)).toBe(black);
  });

  test("amount 0 returns the input object", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6]);
    expect(lighten(color, 0)).toBe(color);
    expect(darken(color, 0)).toBe(color);
    expect(darken(color, -0)).toBe(color);
  });

  test("a negative amount reverses the direction", () => {
    const color = new Color("oklch", [0.5, 0.1, 120]);
    expect(lighten(color, -10).coords).toEqual(darken(color, 10).coords);
    expect(darken(color, -10).coords).toEqual(lighten(color, 10).coords);
  });

  test("on a gray only lightness changes and hue stays none", () => {
    const gray = new Color("#808080");
    const result = lighten(gray, 10);
    const [r, g, b] = result.coords as unknown as number[];
    expect(r).toBeCloseTo(g, 9);
    expect(g).toBeCloseTo(b, 9);
    expect(lightness(result)).toBeCloseTo(lightness(gray) + 0.1, 9);
    const oklchGray = new Color("oklch", [0.5, 0, null]);
    expect(lighten(oklchGray, 10).coords).toEqual([0.6, 0, null]);
  });

  test("a lightened srgb color may leave the gamut and is not clipped", () => {
    const result = lighten(new Color("srgb", [0.9, 0.2, 0.2]), 30);
    expect(result.space).toBe("srgb");
    expect(Math.max(...(result.coords as unknown as number[]))).toBeGreaterThan(
      1,
    );
  });

  test("a none lightness is treated as 0", () => {
    const color = new Color("oklch", [null, 0.1, 120]);
    expect(lighten(color, 10).coords).toEqual([0.1, 0.1, 120]);
  });

  test("rejects a non-Color", () => {
    expect(() => lighten({} as unknown as Color, 1)).toThrow(TypeError);
    expect(() => darken("#fff" as unknown as Color, 1)).toThrow(TypeError);
  });

  test("rejects a non-number amount with TypeError", () => {
    const color = new Color("#336699");
    expect(() => lighten(color, "10" as unknown as number)).toThrow(TypeError);
    expect(() => darken(color, null as unknown as number)).toThrow(TypeError);
  });

  test("rejects a non-finite amount with RangeError", () => {
    const color = new Color("#336699");
    expect(() => lighten(color, Number.NaN)).toThrow(RangeError);
    expect(() => darken(color, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
