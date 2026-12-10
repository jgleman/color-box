import { expect, test } from "@jest/globals";
import { Color } from "./Color.js";
import { isColorValid } from "./isColorValid.js";

test("isColorValid #DDA0DD to be true", () => {
  const color = new Color("#DDA0DD");
  expect(isColorValid(color)).toBe(true);
});

test("isColorValid empty string to be false", () => {
  const color = new Color("");
  expect(isColorValid(color)).toBe(false);
});

test("isColorValid 3-digit hex #369 to be true", () => {
  const color = new Color("#369");
  expect(isColorValid(color)).toBe(true);
});

test("isColorValid 4-digit hex with alpha #3699 to be true", () => {
  const color = new Color("#3699");
  expect(isColorValid(color)).toBe(true);
});

test("isColorValid 8-digit hex with alpha #336699ff to be true", () => {
  const color = new Color("#336699ff");
  expect(isColorValid(color)).toBe(true);
});

test("isColorValid named color 'coral' to be true", () => {
  const color = new Color("coral");
  expect(isColorValid(color)).toBe(true);
});

test("isColorValid invalid string 'notacolor' to be false", () => {
  const color = new Color("notacolor");
  expect(isColorValid(color)).toBe(false);
});

test.each([
  "rgb(foo 0 0)",
  "rgb(12px 0 0)",
  "rgb(0 0 1.2.3)",
  "rgb(0 0 0 / foo)",
  "rgb(0 0 0 / 50px)",
  "rgba(10, 20, abc, 0.5)",
])("isColorValid %s (unparseable channel) to be false", (input) => {
  const color = new Color(input);
  expect(isColorValid(color)).toBe(false);
});

test.each([
  "rgb(+51 .5e2 153)",
  "rgb(51 102 153 / .5)",
  "rgb(20% 40% 60% / 50%)",
])("isColorValid %s (valid CSS numbers) to be true", (input) => {
  const color = new Color(input);
  expect(isColorValid(color)).toBe(true);
});

test("isColorValid rejects a hex value that only ends in valid hex digits", () => {
  const color = new Color("#336699");
  color.hex = "NaN0000";
  expect(isColorValid(color)).toBe(false);
});

test("isColorValid called twice on the same valid color returns true both times", () => {
  const color = new Color("#DDA0DD");
  expect(isColorValid(color)).toBe(true);
  expect(isColorValid(color)).toBe(true);
});
