import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { hslString } from "./hslString.js";

describe("hslString", () => {
  test("writes a gray with a none hue", () => {
    expect(hslString(new Color("#808080"))).toMatch(/^hsl\(none 0% /);
  });

  test("writes an hsl color unchanged", () => {
    expect(hslString(new Color("hsl(210 50% 40%)"))).toBe("hsl(210 50% 40%)");
  });

  test.each([
    ["undefined", undefined],
    ["a string", "#336699"],
    ["an object", {}],
  ])("throws TypeError for %s", (_, input) => {
    expect(() => hslString(input as unknown as Color)).toThrow(TypeError);
  });
});
