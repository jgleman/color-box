import { describe, expect, expectTypeOf, test } from "vitest";
import { Color } from "./Color.js";
import { ColorParseError } from "./ColorParseError.js";
import { serialize } from "./internal/serialize.js";
import type { ColorSpaceId } from "./spaces/index.js";

describe("new Color(string)", () => {
  test("keeps the exact coords of a parsed string", () => {
    const color = new Color("oklch(70% 0.1 200)");
    expect(color.space).toBe("oklch");
    expect(color.coords).toEqual([0.7, 0.1, 200]);
    expect(color.alpha).toBe(1);
  });

  test("keeps none channels and a none alpha as null", () => {
    const color = new Color("oklch(none 0.1 200 / none)");
    expect(color.coords).toEqual([null, 0.1, 200]);
    expect(color.alpha).toBeNull();
  });

  test("throws ColorParseError carrying the input for an invalid string", () => {
    expect(() => new Color("nope")).toThrow(ColorParseError);
    try {
      new Color("nope");
    } catch (error) {
      expect(error).toBeInstanceOf(ColorParseError);
      expect(error).toBeInstanceOf(Error);
      expect((error as ColorParseError).name).toBe("ColorParseError");
      expect((error as ColorParseError).input).toBe("nope");
      expect((error as ColorParseError).message).toContain("nope");
    }
  });

  test("truncates a long input in the message but keeps it whole", () => {
    const input = `#${"f".repeat(500)}`;
    try {
      new Color(input);
      expect.unreachable();
    } catch (error) {
      const parseError = error as ColorParseError;
      expect(parseError.input).toBe(input);
      expect(parseError.message.length).toBeLessThan(200);
    }
  });

  test.each([
    ["undefined", undefined],
    ["a number", 5],
    ["null", null],
    ["an object", {}],
  ])("throws TypeError for %s", (_, input) => {
    expect(() => new (Color as new (x: unknown) => Color)(input)).toThrow(
      TypeError,
    );
  });

  test("throws TypeError when called with no argument", () => {
    expect(() => new (Color as new () => Color)()).toThrow(TypeError);
  });
});

describe("new Color(space, coords, alpha?)", () => {
  test("stores space, coords and alpha as given", () => {
    const color = new Color("display-p3", [1, 0.5, 0], 0.25);
    expect(color.space).toBe("display-p3");
    expect(color.coords).toEqual([1, 0.5, 0]);
    expect(color.alpha).toBe(0.25);
  });

  test("defaults alpha to 1", () => {
    expect(new Color("srgb", [0, 0, 0]).alpha).toBe(1);
    expect(new Color("srgb", [0, 0, 0], undefined).alpha).toBe(1);
  });

  test("accepts null channels and null alpha as none", () => {
    const color = new Color("oklch", [0.5, null, null], null);
    expect(color.coords).toEqual([0.5, null, null]);
    expect(color.alpha).toBeNull();
  });

  test("accepts out-of-range coords unchanged", () => {
    const color = new Color("oklch", [2, -0.3, 720]);
    expect(color.coords).toEqual([2, -0.3, 720]);
    const srgb = new Color("srgb", [1.5, -2, 1e6]);
    expect(srgb.coords).toEqual([1.5, -2, 1e6]);
  });

  test("throws TypeError for a sparse coords array", () => {
    const make = Color as new (space: string, coords: unknown) => Color;
    // Built by assignment: formatters rewrite a literal hole as `undefined`.
    const withHole: number[] = [1];
    withHole[2] = 0;
    expect(() => new make("srgb", withHole)).toThrow(TypeError);
    expect(() => new make("srgb", new Array(3))).toThrow(TypeError);
  });

  test("throws TypeError for an unknown space", () => {
    const make = Color as new (space: string, coords: unknown) => Color;
    expect(() => new make("nope", [0, 0, 0])).toThrow(TypeError);
    expect(() => new make("toString", [0, 0, 0])).toThrow(TypeError);
    expect(() => new make("__proto__", [0, 0, 0])).toThrow(TypeError);
  });

  test("throws TypeError for a non-string space", () => {
    const make = Color as new (space: unknown, coords: unknown) => Color;
    expect(() => new make(5, [0, 0, 0])).toThrow(TypeError);
  });

  test.each([
    ["a 2-tuple", [0, 0]],
    ["a 4-tuple", [0, 0, 0, 0]],
    ["a non-array", "abc"],
    ["undefined", undefined],
    ["a channel that is a string", [0, "1", 0]],
    ["a channel that is undefined", [0, undefined, 0]],
  ])("throws TypeError for coords that are %s", (_, coords) => {
    const make = Color as new (space: string, coords: unknown) => Color;
    expect(() => new make("srgb", coords)).toThrow(TypeError);
  });

  test.each([
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["-Infinity", Number.NEGATIVE_INFINITY],
  ])("throws RangeError for a %s channel", (_, value) => {
    expect(() => new Color("srgb", [value, 0, 0])).toThrow(RangeError);
    expect(() => new Color("srgb", [0, 0, value])).toThrow(RangeError);
  });

  test.each([1.5, -0.1, 2, Number.NaN, Number.POSITIVE_INFINITY])(
    "throws RangeError for alpha %s",
    (alpha) => {
      expect(() => new Color("srgb", [0, 0, 0], alpha)).toThrow(RangeError);
    },
  );

  test("accepts alpha at the bounds", () => {
    expect(new Color("srgb", [0, 0, 0], 0).alpha).toBe(0);
    expect(new Color("srgb", [0, 0, 0], 1).alpha).toBe(1);
  });

  test("throws TypeError for a non-number alpha", () => {
    const make = Color as new (...args: unknown[]) => Color;
    expect(() => new make("srgb", [0, 0, 0], "1")).toThrow(TypeError);
  });

  test("throws TypeError for more than three arguments", () => {
    const make = Color as new (...args: unknown[]) => Color;
    expect(() => new make("srgb", [0, 0, 0], 1, 2)).toThrow(TypeError);
  });

  test("copies coords so mutating the caller's array changes nothing", () => {
    const coords: [number, number, number] = [0.1, 0.2, 0.3];
    const color = new Color("srgb", coords);
    coords[0] = 9;
    expect(color.coords).toEqual([0.1, 0.2, 0.3]);
  });
});

describe("immutability", () => {
  test.each([
    ["string", () => new Color("#336699")],
    ["numeric", () => new Color("lab", [50, 10, -10], 0.5)],
  ])("freezes the instance and its coords (%s constructor)", (_, make) => {
    const color = make();
    expect(Object.isFrozen(color)).toBe(true);
    expect(Object.isFrozen(color.coords)).toBe(true);
  });

  test("rejects assignment in strict mode", () => {
    const color = new Color("#336699");
    expect(() => {
      (color as { alpha: number }).alpha = 0.5;
    }).toThrow(TypeError);
    expect(() => {
      (color.coords as unknown as number[])[0] = 0.5;
    }).toThrow(TypeError);
  });
});

describe("toString", () => {
  test("template literals give the serialised string", () => {
    const color = new Color("oklch(70% 0.1 200)");
    expect(`${color}`).toBe("oklch(0.7 0.1 200)");
    expect(String(color)).toBe(serialize(color));
  });

  test("matches the serialiser for srgb with alpha and none", () => {
    expect(new Color("#ff000080").toString()).toBe("rgb(255 0 0 / 0.50196)");
    expect(new Color("srgb", [1, null, 0], null).toString()).toBe(
      "rgb(255 none 0 / none)",
    );
  });
});

// Type tests: checked by `npm run typecheck`, which also fails on an unused
// `ts-expect-error` directive.
describe("constructor types", () => {
  test("new Color(string) is an unspecialised Color", () => {
    const parsed = new Color("red");
    expectTypeOf(parsed).toEqualTypeOf<Color>();
    expectTypeOf(parsed).toEqualTypeOf<Color<ColorSpaceId>>();
    const anyColor: Color = new Color("oklch(0.7 0.2 180)");
    expect(anyColor.space).toBe("oklch");
  });

  test("new Color(string) does not take its space from the assignment", () => {
    // @ts-expect-error the string could be any space, so not Color<"srgb">
    const claimed: Color<"srgb"> = new Color("oklch(0.7 0.2 180)");
    expect(claimed.space).toBe("oklch");
  });

  test("new Color(space, coords) is a Color of that space", () => {
    const srgb = new Color("srgb", [1, 0, 0]);
    expectTypeOf(srgb).toEqualTypeOf<Color<"srgb">>();
    expectTypeOf(srgb.space).toEqualTypeOf<"srgb">();
    expectTypeOf(new Color("oklch", [0.5, 0.1, 30], null)).toEqualTypeOf<
      Color<"oklch">
    >();
    // @ts-expect-error an srgb color is not an hsl color
    const hsl: Color<"hsl"> = new Color("srgb", [1, 0, 0]);
    expect(hsl.space).toBe("srgb");
  });

  test("a specialised Color is assignable to Color", () => {
    const srgb: Color<"srgb"> = new Color("srgb", [1, 0, 0]);
    expectTypeOf(srgb).toExtend<Color>();
    expectTypeOf<Color>().not.toExtend<Color<"srgb">>();
  });

  test("an unknown space is a compile-time error", () => {
    const build = () =>
      // @ts-expect-error "xyz" is a parse alias, not a ColorSpaceId
      new Color("xyz", [0, 0, 0]);
    expect(build).toThrow(TypeError);
  });

  test("instanceof Color narrows unknown values", () => {
    const value: unknown = new Color("red");
    if (!(value instanceof Color)) throw new Error("expected a Color");
    expectTypeOf(value).toExtend<Color>();
    expect(value.space).toBe("srgb");
  });
});
