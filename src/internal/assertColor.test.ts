import { describe, expect, test } from "vitest";
import { Color } from "../Color.js";
import { assertColor } from "./assertColor.js";

const BRAND_KEY = "@jgleman/color-box/Color@3";

describe("assertColor", () => {
  test("accepts every Color", () => {
    expect(() => assertColor(new Color("red"))).not.toThrow();
    expect(() =>
      assertColor(new Color("oklch", [0.5, null, 30], null)),
    ).not.toThrow();
  });

  test.each([
    ["undefined", undefined],
    ["null", null],
    ["a string", "red"],
    ["a number", 0],
    ["a boolean", true],
    ["a function", () => new Color("red")],
    ["an array", [1, 0, 0]],
  ])("rejects %s", (_, value) => {
    expect(() => assertColor(value)).toThrow(TypeError);
  });

  test("rejects a plain object with the Color fields", () => {
    const plain = { space: "srgb", coords: [1, 0, 0], alpha: 1 };
    expect(() => assertColor(plain)).toThrow(TypeError);
  });

  test("rejects copies of a Color: spread, JSON, structuredClone", () => {
    const color = new Color("red");
    expect(() => assertColor({ ...color })).toThrow(TypeError);
    expect(() => assertColor(JSON.parse(JSON.stringify(color)))).toThrow(
      TypeError,
    );
    expect(() => assertColor(structuredClone(color))).toThrow(TypeError);
  });

  // The brand lives on Color.prototype (see Color.ts), so an object that
  // inherits from it passes without running the constructor. Accepted on
  // 2026-12-11: the guard catches mistakes, not forgery; the brand is a public
  // Symbol.for key, and Object.create(aColor) passed before the move too.
  test("accepts an object that inherits from Color.prototype", () => {
    expect(() => assertColor(Object.create(Color.prototype))).not.toThrow();
    expect(() => assertColor(Object.create(new Color("red")))).not.toThrow();
  });

  test("rejects a brand that is not exactly true", () => {
    for (const brand of [1, "true", {}, false]) {
      const fake = { [Symbol.for(BRAND_KEY)]: brand };
      expect(() => assertColor(fake)).toThrow(TypeError);
    }
  });

  test("rejects a 4.x brand", () => {
    const fake = { [Symbol.for("@jgleman/color-box/Color@4")]: true };
    expect(() => assertColor(fake)).toThrow(TypeError);
  });

  test("names the argument in the message", () => {
    expect(() => assertColor({}, "a")).toThrow("a must be a Color");
  });
});

describe("the Color brand", () => {
  const color = new Color("srgb", [1, 0.5, 0], 0.5);
  const brand = Symbol.for(BRAND_KEY);

  test("is a non-enumerable, read-only property of Color.prototype", () => {
    expect(Object.getOwnPropertyDescriptor(Color.prototype, brand)).toEqual({
      value: true,
      writable: false,
      enumerable: false,
      configurable: false,
    });
    expect(Object.getOwnPropertySymbols(color)).toEqual([]);
    expect((color as unknown as Record<symbol, unknown>)[brand]).toBe(true);
  });

  test("cannot be removed or changed on the prototype", () => {
    const prototype = Color.prototype as unknown as Record<symbol, unknown>;
    expect(() => {
      delete prototype[brand];
    }).toThrow(TypeError);
    expect(() => {
      prototype[brand] = false;
    }).toThrow(TypeError);
    expect(prototype[brand]).toBe(true);
  });

  test("stays out of keys, JSON and spread", () => {
    expect(Object.keys(color)).toEqual(["space", "coords", "alpha"]);
    expect(JSON.stringify(color)).toBe(
      '{"space":"srgb","coords":[1,0.5,0],"alpha":0.5}',
    );
    expect(Object.getOwnPropertySymbols({ ...color })).toEqual([]);
  });

  test("the color is still frozen", () => {
    expect(Object.isFrozen(color)).toBe(true);
  });
});
