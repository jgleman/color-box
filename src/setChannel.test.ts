import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { getChannel } from "./getChannel.js";
import { setChannel } from "./setChannel.js";

describe("setChannel", () => {
  test("returns a color in the input's space", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6]);
    const result = setChannel(color, "oklch", "l", 0.5);
    expect(result.space).toBe("srgb");
    expect(getChannel(result, "oklch", "l")).toBeCloseTo(0.5, 9);
  });

  test("keeps the other channels of the working space", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6]);
    const result = setChannel(color, "oklch", "l", 0.5);
    expect(getChannel(result, "oklch", "c")).toBeCloseTo(
      getChannel(color, "oklch", "c") as number,
      9,
    );
    expect(getChannel(result, "oklch", "h")).toBeCloseTo(
      getChannel(color, "oklch", "h") as number,
      9,
    );
  });

  test("sets a channel in the color's own space exactly", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6], 0.5);
    const result = setChannel(color, "srgb", "g", 0.123456789012345);
    expect(result.coords).toEqual([0.2, 0.123456789012345, 0.6]);
    expect(result.alpha).toBe(0.5);
  });

  test("sets a channel to none", () => {
    const color = new Color("oklch", [0.7, 0.1, 200]);
    expect(setChannel(color, "oklch", "h", null).coords).toEqual([
      0.7,
      0.1,
      null,
    ]);
  });

  test("preserves alpha, including none", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6], null);
    expect(setChannel(color, "lab", "l", 50).alpha).toBeNull();
  });

  test("returns the input when the value is unchanged", () => {
    const color = new Color("oklch", [0.7, 0.1, null]);
    expect(setChannel(color, "oklch", "l", 0.7)).toBe(color);
    expect(setChannel(color, "oklch", "h", null)).toBe(color);
  });

  test("returns a new color when null replaces a number", () => {
    const color = new Color("oklch", [0.7, 0.1, 0]);
    expect(setChannel(color, "oklch", "h", null)).not.toBe(color);
  });

  test("allows out-of-range values (the model is unclamped)", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6]);
    expect(setChannel(color, "srgb", "r", 3).coords[0]).toBe(3);
    expect(setChannel(color, "srgb", "r", -1).coords[0]).toBe(-1);
  });

  test("does not modify the input", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6]);
    setChannel(color, "oklch", "l", 0.9);
    expect(color.coords).toEqual([0.2, 0.4, 0.6]);
  });

  test("loses a hue that is powerless in the input's space", () => {
    // Documented behaviour: a gray has no hue once converted back to srgb,
    // so the hue set in oklch cannot survive the round trip.
    const gray = new Color("srgb", [0.5, 0.5, 0.5]);
    const result = setChannel(gray, "oklch", "h", 120);
    expect(result.space).toBe("srgb");
    expect(getChannel(result, "oklch", "h")).toBeNull();
  });

  test("throws RangeError for a non-finite value", () => {
    const color = new Color("#336699");
    expect(() => setChannel(color, "oklch", "l", Number.NaN)).toThrow(
      RangeError,
    );
    expect(() => setChannel(color, "oklch", "l", Infinity)).toThrow(RangeError);
  });

  test("rejects names that are not channels, at compile time", () => {
    const color = new Color("#336699");
    // @ts-expect-error "x" is not an oklch channel
    expect(() => setChannel(color, "oklch", "x", 1)).toThrow(TypeError);
    // @ts-expect-error "c" is a channel of lch, not hsl
    expect(() => setChannel(color, "hsl", "c", 1)).toThrow(TypeError);
  });

  test("throws TypeError for bad arguments from untyped callers", () => {
    const color = new Color("#336699");
    const loose = setChannel as (...args: unknown[]) => unknown;
    expect(() => loose(color, "oklch", "toString", 1)).toThrow(TypeError);
    expect(() => loose(color, "nope", "l", 1)).toThrow(TypeError);
    expect(() => loose(color, "oklch", "l", "1")).toThrow(TypeError);
    expect(() => loose(color, "oklch", "l", undefined)).toThrow(TypeError);
    expect(() => loose("#336699", "oklch", "l", 1)).toThrow(TypeError);
  });
});
