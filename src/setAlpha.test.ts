import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { setAlpha } from "./setAlpha.js";

const color = new Color("srgb", [0.2, 0.4, 0.6]);

describe("setAlpha", () => {
  test("sets a number alpha and keeps the space and coords", () => {
    const result = setAlpha(color, 0.5);
    expect(result.alpha).toBe(0.5);
    expect(result.space).toBe("srgb");
    expect(result.coords).toEqual([0.2, 0.4, 0.6]);
  });

  test("accepts the bounds 0 and 1", () => {
    expect(setAlpha(color, 0).alpha).toBe(0);
    expect(setAlpha(color, 1).alpha).toBe(1);
  });

  test("sets none with null", () => {
    expect(setAlpha(color, null).alpha).toBeNull();
  });

  test("accepts a percentage string", () => {
    expect(setAlpha(color, "50%").alpha).toBe(0.5);
    expect(setAlpha(color, "12.5%").alpha).toBe(0.125);
    expect(setAlpha(color, "0%").alpha).toBe(0);
    expect(setAlpha(color, "100%").alpha).toBe(1);
  });

  test("returns the input when unchanged", () => {
    expect(setAlpha(color, 1)).toBe(color);
    expect(setAlpha(color, "100%")).toBe(color);
    const none = new Color("srgb", [0, 0, 0], null);
    expect(setAlpha(none, null)).toBe(none);
  });

  test("throws RangeError for a number outside 0-1", () => {
    expect(() => setAlpha(color, 50)).toThrow(RangeError);
    expect(() => setAlpha(color, -0.1)).toThrow(RangeError);
    expect(() => setAlpha(color, Number.NaN)).toThrow(RangeError);
    expect(() => setAlpha(color, Infinity)).toThrow(RangeError);
  });

  test("throws RangeError for a percentage outside 0-100", () => {
    expect(() => setAlpha(color, "101%")).toThrow(RangeError);
    expect(() => setAlpha(color, "-1%")).toThrow(RangeError);
  });

  test("throws TypeError for a malformed string", () => {
    for (const text of ["50", "%", "abc%", "50 %", " 50%", "5e1%", ""]) {
      expect(() => setAlpha(color, text as `${number}%`)).toThrow(TypeError);
    }
  });

  test("throws TypeError for other types and non-Colors", () => {
    const loose = setAlpha as (...args: unknown[]) => unknown;
    expect(() => loose(color, undefined)).toThrow(TypeError);
    expect(() => loose(color, true)).toThrow(TypeError);
    expect(() => loose("#fff", 0.5)).toThrow(TypeError);
  });

  test("does not modify the input", () => {
    setAlpha(color, 0.1);
    expect(color.alpha).toBe(1);
  });
});
