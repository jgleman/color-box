import { describe, expect, test } from "vitest";
import { normalizeHue } from "./hue.js";

describe("normalizeHue", () => {
  test("leaves hues inside [0, 360) untouched", () => {
    expect(normalizeHue(0)).toBe(0);
    expect(normalizeHue(123.456)).toBe(123.456);
    expect(normalizeHue(359.999)).toBe(359.999);
  });

  test("wraps hues outside the range", () => {
    expect(normalizeHue(360)).toBe(0);
    expect(normalizeHue(450)).toBe(90);
    expect(normalizeHue(-90)).toBe(270);
    expect(normalizeHue(-720)).toBe(0);
  });

  test("maps a float round-up to exactly 360 back to 0", () => {
    // -1e-20 + 360 rounds to 360 in double precision.
    expect(normalizeHue(-1e-20)).toBe(0);
  });

  test("never returns -0", () => {
    expect(Object.is(normalizeHue(-0), 0)).toBe(true);
  });
});
