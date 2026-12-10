import { expect, test } from "@jest/globals";
import { Color } from "./Color.js";
import { isColorValid } from "./isColorValid.js";

test("test that #336699 creates a color with hex value 336699", () => {
  const color = new Color("#336699");
  expect(color.hex).toBe("336699");
});

test("test that #369 creates a color with hex value 369", () => {
  const color = new Color("#369");
  expect(color.hex).toBe("369");
});

test("test that #369 creates a color with hex value { r: 51, g: 102, b: 153 }", () => {
  const color = new Color("#369");
  expect(color.rgb).toEqual({ r: 51, g: 102, b: 153 });
});

test("test that #369F creates a color with hex value { r: 51, g: 102, b: 153, a: 1 }", () => {
  const color = new Color("#369F");
  expect(color.rgb).toEqual({ r: 51, g: 102, b: 153, a: 1 });
});

test("test that 336699 creates a color with hex value 336699", () => {
  const color = new Color("336699");
  expect(color.hex).toBe("336699");
});

test("test that 33669991 creates a color with hex value 33669991", () => {
  const color = new Color("33669991");
  expect(color.hex).toBe("33669991");
});

test("test that rgb(51 102 153) creates a color with hex value 336699", () => {
  const color = new Color("rgb(51 102 153)");
  expect(color.hex).toBe("336699");
});

test("test that rgb(51 102 153 / 0.57) creates a color with hex value 33669991", () => {
  const color = new Color("rgb(51 102 153 / 0.57)");
  expect(color.hex).toBe("33669991");
});

test("test that rgb(51 102 153 / 57%) creates a color with hex value 33669991", () => {
  const color = new Color("rgb(51 102 153 / 57%)");
  expect(color.hex).toBe("33669991");
});

test("test that rgb(30% 20% 50%) creates a color with hex value 4d3380", () => {
  const color = new Color("rgb(30% 20% 50%)");
  expect(color.hex).toBe("4d3380");
});

test("test that hsl(210 50% 40%) creates a color with hex value 336699", () => {
  const color = new Color("hsl(210 50% 40%)");
  expect(color.hex).toBe("336699");
});

test("test that hsl(210 50%, 40% / 57%) creates a color with hex value 33669991", () => {
  const color = new Color("hsl(210 50% 40% / 57%)");
  expect(color.hex).toBe("33669991");
});

test("test that object { r: 51, g: 102, b: 153 } creates a color with hex value 336699", () => {
  const color = new Color({ r: 51, g: 102, b: 153 });
  expect(color.hex).toBe("336699");
});

test("test that object { h: 220, s: 100, l: 30 } creates a color with hex value 003399", () => {
  const color = new Color({ h: 220, s: 1, l: 0.3 });
  expect(color.hex).toBe("003399");
});

test("test that undefined creates a color with hex value 000000", () => {
  const color = new Color(undefined);
  expect(color.hex).toBe("000000");
});

test.each([
  "rgb(30% 50%)",
  "hsl(210 50%)",
  "rgb()",
  "rgb(,,,)",
  "rgb(1 2 3 4 5)",
  "hsl(210 50% 40% 1 2)",
])(
  "test that %s (wrong number of parts) produces an invalid color",
  (input) => {
    const color = new Color(input);
    expect(isColorValid(color)).toBe(false);
  },
);

test("test that hsl(200deg 50% 50%) creates a color with hex value 4095BF", () => {
  const color = new Color("hsl(200deg 50% 50%)");
  expect(color.hex).toBe("4095bf");
});

test("test that hsl(3.49rad 50% 50%) creates a color with hex value 4095bf", () => {
  const color = new Color("hsl(3.49rad 50% 50%)");
  expect(color.hex).toBe("4095bf");
});

test("test that hsl(222.2222grad 50% 50%) creates a color with hex value 4095bf", () => {
  const color = new Color("hsl(222.2222grad 50% 50%)");
  expect(color.hex).toBe("4095bf");
});

test("test that hsl(0.555turn 50% 50%) creates a color with hex value 4095bf", () => {
  const color = new Color("hsl(0.555turn 50% 50%)");
  expect(color.hex).toBe("4095bf");
});

test.each([
  ["hsl(210.0 50% 40%)", "336699"],
  ["hsl(210.4 50% 40%)", "336599"],
  ["hsl(210.4, 50%, 40%)", "336599"],
  ["hsla(210.4, 50%, 40%, 0.5)", "33659980"],
  ["hsl(210.4deg 50% 40%)", "336599"],
  ["hsl(.5turn 50% 40%)", "339999"],
  ["hsl(+210 50% 40%)", "336699"],
  ["hsl(2.1e2 50% 40%)", "336699"],
])(
  "test that %s (decimal or signed hue) creates a color with hex value %s",
  (input, hex) => {
    const color = new Color(input);
    expect(isColorValid(color)).toBe(true);
    expect(color.hex).toBe(hex);
  },
);

test.each([
  ["hsl(-150 50% 40%)", 210],
  ["hsl(-150deg 50% 40%)", 210],
  ["hsl(-0.5turn 50% 40%)", 180],
  ["hsl(570 50% 40%)", 210],
  ["hsl(720 50% 40%)", 0],
  ["hsl(360 50% 40%)", 0],
])("test that %s wraps the hue into 0-360 (hue %d)", (input, hue) => {
  const color = new Color(input);
  expect(color.hsl.h).toBeCloseTo(hue, 10);
});

test.each([
  "hsl(foo 50% 40%)",
  "hsl(210px 50% 40%)",
  "hsl(1.2.3 50% 40%)",
  "hsl(deg 50% 40%)",
])("test that %s (unrecognized hue) produces an invalid color", (input) => {
  const color = new Color(input);
  expect(isColorValid(color)).toBe(false);
});

test("test that rgb(51.4 102.6 153) keeps decimal channels", () => {
  const color = new Color("rgb(51.4 102.6 153)");
  expect(color.rgb).toEqual({ r: 51.4, g: 102.6, b: 153, a: undefined });
  expect(color.hex).toBe("336799");
});

test("test that rgb(51.4, 102.6, 153) (legacy syntax) keeps decimal channels", () => {
  const color = new Color("rgb(51.4, 102.6, 153)");
  expect(color.rgb).toEqual({ r: 51.4, g: 102.6, b: 153, a: undefined });
});

test("test that rgb(5.1e1 102 153) reads the exponent", () => {
  const color = new Color("rgb(5.1e1 102 153)");
  expect(color.hex).toBe("336699");
});

test("test that empty string produces an invalid color", () => {
  const color = new Color("");
  expect(color.hex).toBe("");
  expect(isColorValid(color)).toBe(false);
});

test("test that an invalid hex string produces an invalid color", () => {
  const color = new Color("#gggggg");
  expect(color.hex).toBe("");
  expect(isColorValid(color)).toBe(false);
});

test("test that an unrecognized string produces an invalid color", () => {
  const color = new Color("notacolor");
  expect(color.hex).toBe("");
  expect(isColorValid(color)).toBe(false);
});

test.each([
  "hsl(210 50px 40%)",
  "hsl(210 foo 40%)",
  "hsl(210 50% 40px)",
  "hsl(210 50% 40% / foo)",
  "hsl(210 50% 40% / 50px)",
  "hsl(210 50% 40%)junk",
  "rgb(51 102 153))",
  "rgb(51 102 153",
  "#336699#ff",
  "#369#",
  "#33#66",
  "##369",
])("test that %s (malformed) produces an invalid color", (input) => {
  const color = new Color(input);
  expect(isColorValid(color)).toBe(false);
});

test.each([
  ["rgb(300 0 0)", "ff0000"],
  ["rgb(-10 0 0)", "000000"],
  ["rgb(150% 0 0)", "ff0000"],
  ["rgb(0 0 0 / 1.5)", "000000ff"],
  ["rgb(0 0 0 / -1)", "00000000"],
  ["rgb(0 0 0 / 150%)", "000000ff"],
  ["hsl(210 150% 40%)", "0066cc"],
  ["hsl(210 -10% 40%)", "666666"],
  ["hsl(210 50% 140%)", "ffffff"],
  ["hsl(210 50% -5%)", "000000"],
  ["hsl(210 50% 40% / 150%)", "336699ff"],
])("test that %s clamps out-of-range values (hex %s)", (input, hex) => {
  const color = new Color(input);
  expect(isColorValid(color)).toBe(true);
  expect(color.hex).toBe(hex);
});

test("test that hsl(210 50 40) treats unitless saturation and lightness as percentages", () => {
  const color = new Color("hsl(210 50 40)");
  expect(color.hex).toBe("336699");
});

test.each([
  ["RGB(51 102 153)", "336699"],
  ["Rgba(51, 102, 153, 0.5)", "33669980"],
  ["HSL(210 50% 40%)", "336699"],
  ["hsla(210DEG 50% 40%)", "336699"],
  [" #336699", "336699"],
  ["rgb(51 102 153)  ", "336699"],
  [" coral ", "ff7f50"],
])(
  "test that %s (case or surrounding whitespace) parses (hex %s)",
  (input, hex) => {
    const color = new Color(input);
    expect(isColorValid(color)).toBe(true);
    expect(color.hex).toBe(hex);
  },
);
