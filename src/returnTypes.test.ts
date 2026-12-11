import { describe, expect, expectTypeOf, test } from "vitest";
import type { Color } from "./index.js";
import * as api from "./index.js";

// Every exported function that returns a Color must take the result's space
// from its arguments, never from the variable it is assigned to (TypeScript
// infers a type parameter that no argument fixes from the return context).
// Type tests: checked by `npm run typecheck`, which also fails on an unused
// `ts-expect-error` directive. Each call also runs, to pin the runtime space.

const parsed = new api.Color("oklch(0.7 0.2 180)");
const srgb = new api.Color("srgb", [0.2, 0.4, 0.6]);

describe("functions returning the input's space", () => {
  test("adjusters keep the input's space type", () => {
    expectTypeOf(api.lighten(srgb, 10)).toEqualTypeOf<Color<"srgb">>();
    expectTypeOf(api.darken(srgb, 10)).toEqualTypeOf<Color<"srgb">>();
    expectTypeOf(api.saturate(srgb, 10)).toEqualTypeOf<Color<"srgb">>();
    expectTypeOf(api.desaturate(srgb, 10)).toEqualTypeOf<Color<"srgb">>();
    expectTypeOf(api.adjustHue(srgb, 10)).toEqualTypeOf<Color<"srgb">>();
    expectTypeOf(api.grayscale(srgb)).toEqualTypeOf<Color<"srgb">>();
    expectTypeOf(api.complement(srgb)).toEqualTypeOf<Color<"srgb">>();
    expectTypeOf(api.setAlpha(srgb, 0.5)).toEqualTypeOf<Color<"srgb">>();
    expectTypeOf(api.setChannel(srgb, "oklch", "l", 0.5)).toEqualTypeOf<
      Color<"srgb">
    >();
    expectTypeOf(api.analogous(srgb)).toEqualTypeOf<
      [Color<"srgb">, Color<"srgb">, Color<"srgb">]
    >();
    expectTypeOf(api.triadic(srgb)).toEqualTypeOf<
      [Color<"srgb">, Color<"srgb">, Color<"srgb">]
    >();
    expectTypeOf(api.splitComplement(srgb)).toEqualTypeOf<
      [Color<"srgb">, Color<"srgb">, Color<"srgb">]
    >();
  });

  test("an unspecialised input gives an unspecialised result", () => {
    expectTypeOf(api.lighten(parsed, 10)).toEqualTypeOf<Color>();
    expectTypeOf(api.setChannel(parsed, "hsl", "h", 10)).toEqualTypeOf<Color>();
    expectTypeOf(api.analogous(parsed)).toEqualTypeOf<[Color, Color, Color]>();
  });

  test("the assignment target cannot specialise the result", () => {
    // @ts-expect-error lighten keeps the input's (unknown) space
    const lighter: Color<"hsl"> = api.lighten(parsed, 10);
    // @ts-expect-error darken keeps the input's (unknown) space
    const darker: Color<"hsl"> = api.darken(parsed, 10);
    // @ts-expect-error saturate keeps the input's (unknown) space
    const saturated: Color<"hsl"> = api.saturate(parsed, 10);
    // @ts-expect-error desaturate keeps the input's (unknown) space
    const desaturated: Color<"hsl"> = api.desaturate(parsed, 10);
    // @ts-expect-error adjustHue keeps the input's (unknown) space
    const rotated: Color<"hsl"> = api.adjustHue(parsed, 10);
    // @ts-expect-error grayscale keeps the input's (unknown) space
    const gray: Color<"hsl"> = api.grayscale(parsed);
    // @ts-expect-error complement keeps the input's (unknown) space
    const opposite: Color<"hsl"> = api.complement(parsed);
    // @ts-expect-error setAlpha keeps the input's (unknown) space
    const faded: Color<"hsl"> = api.setAlpha(parsed, 0.5);
    // @ts-expect-error setChannel keeps the input's space, not the channel's
    const edited: Color<"hsl"> = api.setChannel(parsed, "hsl", "h", 10);
    // @ts-expect-error analogous keeps the input's (unknown) space
    const neighbours: [Color<"hsl">, Color<"hsl">, Color<"hsl">] =
      api.analogous(parsed);
    // @ts-expect-error triadic keeps the input's (unknown) space
    const triad: [Color<"hsl">, Color<"hsl">, Color<"hsl">] =
      api.triadic(parsed);
    // @ts-expect-error splitComplement keeps the input's (unknown) space
    const split: [Color<"hsl">, Color<"hsl">, Color<"hsl">] =
      api.splitComplement(parsed);
    for (const color of [
      lighter,
      darker,
      saturated,
      desaturated,
      rotated,
      gray,
      opposite,
      faded,
      edited,
      ...neighbours,
      ...triad,
      ...split,
    ]) {
      expect(color.space).toBe("oklch");
    }
  });
});

describe("functions returning the requested space", () => {
  test("convert and toGamut return the space argument", () => {
    expectTypeOf(api.convert(parsed, "hsl")).toEqualTypeOf<Color<"hsl">>();
    expectTypeOf(api.toGamut(parsed, "srgb")).toEqualTypeOf<Color<"srgb">>();
    // @ts-expect-error convert returns the space argument's type
    const converted: Color<"hsl"> = api.convert(parsed, "srgb");
    // @ts-expect-error toGamut returns the space argument's type
    const mapped: Color<"hsl"> = api.toGamut(parsed, "srgb");
    expect(converted.space).toBe("srgb");
    expect(mapped.space).toBe("srgb");
  });
});

describe("functions with a fixed result type", () => {
  test("invert is srgb, readableColor and parseColor are unspecialised", () => {
    expectTypeOf(api.invert(parsed)).toEqualTypeOf<Color<"srgb">>();
    expectTypeOf(api.readableColor(parsed)).toEqualTypeOf<Color>();
    expectTypeOf(api.parseColor("red")).toEqualTypeOf<Color | null>();
    // @ts-expect-error invert always returns srgb
    const inverted: Color<"hsl"> = api.invert(parsed);
    // @ts-expect-error readableColor's result space is not known statically
    const readable: Color<"srgb"> = api.readableColor(parsed);
    // @ts-expect-error parseColor's result space is not known statically
    const fromString: Color<"srgb"> | null =
      api.parseColor("oklch(0.5 0.1 30)");
    expect(inverted.space).toBe("srgb");
    expect(readable.space).toBe("srgb");
    expect(fromString?.space).toBe("oklch");
  });

  test("convertCoords returns a mutable channel tuple for any target", () => {
    const coords = api.convertCoords("oklch", [0.7, 0.1, 30], "srgb");
    expectTypeOf(coords).toEqualTypeOf<
      [api.Channel, api.Channel, api.Channel]
    >();
    coords[0] = 0;
    expect(coords[0]).toBe(0);
  });

  test("inGamutCoords returns a boolean", () => {
    expectTypeOf(
      api.inGamutCoords("display-p3", [1, 0, 0], "srgb"),
    ).toEqualTypeOf<boolean>();
  });
});
