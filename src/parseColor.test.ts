import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { parseColor } from "./parseColor.js";

describe("parseColor", () => {
  test("returns a Color for a valid string", () => {
    const color = parseColor("oklch(70% 0.1 200)");
    expect(color).toBeInstanceOf(Color);
    expect(color?.space).toBe("oklch");
    expect(color?.coords).toEqual([0.7, 0.1, 200]);
  });

  test("returns a frozen Color", () => {
    const color = parseColor("#336699");
    expect(Object.isFrozen(color)).toBe(true);
    expect(Object.isFrozen(color?.coords)).toBe(true);
  });

  test("returns null for an invalid string instead of throwing", () => {
    expect(parseColor("nope")).toBeNull();
    expect(parseColor("")).toBeNull();
    expect(parseColor("rgb(1 2")).toBeNull();
  });

  test("agrees with the string constructor", () => {
    expect(parseColor("hsl(210 50% 40% / 0.5)")).toEqual(
      new Color("hsl(210 50% 40% / 0.5)"),
    );
  });

  test.each([
    ["undefined", undefined],
    ["null", null],
    ["a number", 5],
    ["an object", {}],
  ])("throws TypeError for %s", (_, input) => {
    expect(() => parseColor(input as unknown as string)).toThrow(TypeError);
  });
});
