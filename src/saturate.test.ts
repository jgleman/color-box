import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { desaturate } from "./desaturate.js";
import { equals } from "./equals.js";
import { getChannel } from "./getChannel.js";
import { saturate } from "./saturate.js";

const chroma = (color: Color) => getChannel(color, "oklch", "c") as number;

describe("saturate and desaturate", () => {
  test("saturate adds amount / 100 * 0.4 to oklch chroma", () => {
    const color = new Color("oklch", [0.5, 0.1, 120]);
    const result = saturate(color, 10);
    expect(result.coords[1]).toBeCloseTo(0.14, 12);
    expect(result.coords[0]).toBe(0.5);
    expect(result.coords[2]).toBe(120);
  });

  test("desaturate subtracts amount / 100 * 0.4 from oklch chroma", () => {
    const color = new Color("oklch", [0.5, 0.1, 120]);
    expect(desaturate(color, 10).coords[1]).toBeCloseTo(0.06, 12);
  });

  test("clamps chroma at 0", () => {
    const color = new Color("oklch", [0.5, 0.1, 120]);
    expect(desaturate(color, 100).coords).toEqual([0.5, 0, 120]);
    expect(saturate(color, -100).coords[1]).toBe(0);
  });

  test("returns the input's space", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6]);
    const result = saturate(color, 10);
    expect(result.space).toBe("srgb");
    expect(chroma(result)).toBeCloseTo(chroma(color) + 0.04, 9);
  });

  test("keeps alpha, including none", () => {
    const none = new Color("srgb", [0.2, 0.4, 0.6], null);
    expect(saturate(none, 5).alpha).toBeNull();
    const half = new Color("srgb", [0.2, 0.4, 0.6], 0.3);
    expect(desaturate(half, 5).alpha).toBe(0.3);
  });

  test("saturating a gray with hue none returns an equal color", () => {
    const gray = new Color("#808080");
    expect(equals(saturate(gray, 10), gray)).toBe(true);
    expect(saturate(gray, 10)).toBe(gray);
    const oklchGray = new Color("oklch", [0.5, 0, null]);
    expect(saturate(oklchGray, 10)).toBe(oklchGray);
    expect(desaturate(oklchGray, 10)).toBe(oklchGray);
  });

  test("an explicitly written hue is used", () => {
    const color = new Color("oklch", [0.5, 0, 120]);
    const result = saturate(color, 10);
    expect(result.coords[1]).toBeCloseTo(0.04, 12);
    expect(result.coords[2]).toBe(120);
  });

  test("returns the input when the clamped chroma is unchanged", () => {
    const color = new Color("oklch", [0.5, 0, 120]);
    expect(desaturate(color, 10)).toBe(color);
  });

  test("amount 0 returns the input object", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6]);
    expect(saturate(color, 0)).toBe(color);
    expect(desaturate(color, 0)).toBe(color);
  });

  test("a negative amount reverses the direction", () => {
    const color = new Color("oklch", [0.5, 0.2, 120]);
    expect(saturate(color, -10).coords).toEqual(desaturate(color, 10).coords);
  });

  test("a none chroma is treated as 0", () => {
    const color = new Color("oklch", [0.5, null, 120]);
    expect(saturate(color, 10).coords[1]).toBeCloseTo(0.04, 12);
  });

  test("rejects a non-Color", () => {
    expect(() => saturate({} as unknown as Color, 1)).toThrow(TypeError);
    expect(() => desaturate(1 as unknown as Color, 1)).toThrow(TypeError);
  });

  test("rejects a non-number amount with TypeError", () => {
    const color = new Color("#336699");
    expect(() => saturate(color, "10" as unknown as number)).toThrow(TypeError);
    expect(() => desaturate(color, undefined as unknown as number)).toThrow(
      TypeError,
    );
  });

  test("rejects a non-finite amount with RangeError", () => {
    const color = new Color("#336699");
    expect(() => saturate(color, Number.NaN)).toThrow(RangeError);
    expect(() => desaturate(color, Number.NEGATIVE_INFINITY)).toThrow(
      RangeError,
    );
  });
});
