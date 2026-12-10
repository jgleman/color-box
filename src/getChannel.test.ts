import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { getChannel } from "./getChannel.js";

describe("getChannel", () => {
  test("reads a channel in the color's own space exactly", () => {
    const color = new Color("oklch", [0.7, 0.1, 200]);
    expect(getChannel(color, "oklch", "l")).toBe(0.7);
    expect(getChannel(color, "oklch", "c")).toBe(0.1);
    expect(getChannel(color, "oklch", "h")).toBe(200);
  });

  test("converts to the requested space", () => {
    const red = new Color("srgb", [1, 0, 0]);
    expect(getChannel(red, "hsl", "h")).toBe(0);
    expect(getChannel(red, "hsl", "s")).toBeCloseTo(100, 9);
    expect(getChannel(red, "hsl", "l")).toBeCloseTo(50, 9);
  });

  test("returns null for a none channel", () => {
    const color = new Color("oklch", [0.7, 0.1, null]);
    expect(getChannel(color, "oklch", "h")).toBeNull();
  });

  test("returns null for a hue made powerless by conversion", () => {
    const gray = new Color("srgb", [0.5, 0.5, 0.5]);
    expect(getChannel(gray, "oklch", "h")).toBeNull();
    expect(getChannel(gray, "hsl", "h")).toBeNull();
  });

  test("does not modify the input", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6]);
    getChannel(color, "lab", "l");
    expect(color.coords).toEqual([0.2, 0.4, 0.6]);
    expect(color.space).toBe("srgb");
  });

  test("rejects names that are not channels, at compile time", () => {
    const color = new Color("#336699");
    // @ts-expect-error "x" is not an oklch channel
    expect(() => getChannel(color, "oklch", "x")).toThrow(TypeError);
    // @ts-expect-error "c" is a channel of lch, not hsl
    expect(() => getChannel(color, "hsl", "c")).toThrow(TypeError);
  });

  test("throws TypeError for bad arguments from untyped callers", () => {
    const color = new Color("#336699");
    const loose = getChannel as (...args: unknown[]) => unknown;
    expect(() => loose(color, "oklch", "toString")).toThrow(TypeError);
    expect(() => loose(color, "oklch", 0)).toThrow(TypeError);
    expect(() => loose(color, "nope", "l")).toThrow(TypeError);
    expect(() => loose(color, 5, "l")).toThrow(TypeError);
    expect(() => loose("#336699", "oklch", "l")).toThrow(TypeError);
  });
});
