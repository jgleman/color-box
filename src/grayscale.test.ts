import { describe, expect, test } from "vitest";
import { Color } from "./Color.js";
import { getChannel } from "./getChannel.js";
import { grayscale } from "./grayscale.js";

describe("grayscale", () => {
  test("sets oklch chroma to 0 and hue to none", () => {
    const result = grayscale(new Color("oklch", [0.5, 0.1, 120]));
    expect(result.coords).toEqual([0.5, 0, null]);
  });

  test("an explicitly written hue is not preserved", () => {
    expect(grayscale(new Color("oklch", [0.5, 0, 120])).coords).toEqual([
      0.5,
      0,
      null,
    ]);
  });

  test("returns a gray in the input's space", () => {
    const color = new Color("srgb", [0.2, 0.4, 0.6]);
    const result = grayscale(color);
    expect(result.space).toBe("srgb");
    const [r, g, b] = result.coords as unknown as number[];
    expect(Math.abs(r - g)).toBeLessThan(1e-9);
    expect(Math.abs(g - b)).toBeLessThan(1e-9);
    expect(getChannel(result, "oklch", "l")).toBeCloseTo(
      getChannel(color, "oklch", "l") as number,
      9,
    );
  });

  test("keeps alpha, including none", () => {
    const none = new Color("srgb", [0.2, 0.4, 0.6], null);
    expect(grayscale(none).alpha).toBeNull();
    expect(grayscale(new Color("srgb", [0.2, 0.4, 0.6], 0.3)).alpha).toBe(0.3);
  });

  test("returns the input when it is already gray with hue none", () => {
    const oklchGray = new Color("oklch", [0.5, 0, null]);
    expect(grayscale(oklchGray)).toBe(oklchGray);
    const srgbGray = new Color("#808080");
    expect(grayscale(srgbGray)).toBe(srgbGray);
  });

  test("works from a polar space", () => {
    const result = grayscale(new Color("hsl", [210, 50, 40]));
    expect(result.space).toBe("hsl");
    expect(result.coords[1]).toBeCloseTo(0, 6);
  });

  test("rejects a non-Color", () => {
    expect(() => grayscale({} as unknown as Color)).toThrow(TypeError);
  });
});
