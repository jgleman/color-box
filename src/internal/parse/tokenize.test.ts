import { describe, expect, test } from "vitest";
import { tokenize } from "./tokenize.js";

/** Tokens without positions, for tests that only care about kind and value. */
function simple(input: string): unknown[] | null {
  const tokens = tokenize(input);
  if (tokens === null) return null;
  return tokens.map((token) => {
    const { start: _start, end: _end, hasSpaceBefore: _space, ...rest } = token;
    return rest;
  });
}

describe("numbers", () => {
  test.each([
    [".5", 0.5],
    ["1e3", 1000],
    ["1e2", 100],
    ["1E2", 100],
    ["1e+2", 100],
    ["1e-2", 0.01],
    ["+1", 1],
    ["-1.5", -1.5],
    ["+.5", 0.5],
    ["-.5e-1", -0.05],
    ["0", 0],
    ["255", 255],
  ])("reads %s as %d", (input, value) => {
    expect(simple(input)).toEqual([{ kind: "number", value }]);
  });

  test("keeps the sign of negative zero", () => {
    const tokens = tokenize("-0");
    expect(tokens).toHaveLength(1);
    const token = tokens?.[0];
    expect(token?.kind).toBe("number");
    if (token?.kind !== "number") return;
    expect(Object.is(token.value, -0)).toBe(true);
  });

  test.each(["1e400", "-1e400", "1e400%", "1e400deg"])(
    "rejects %s because it is not finite",
    (input) => {
      expect(tokenize(input)).toBeNull();
    },
  );

  test.each(["1.", ".", "+", "-", "+.", "1e", "1e+", "0x10", "1_000"])(
    "rejects malformed number %s",
    (input) => {
      expect(tokenize(input)).toBeNull();
    },
  );
});

describe("percentages", () => {
  test.each([
    ["50%", 50],
    ["-10%", -10],
    [".5%", 0.5],
    ["1e2%", 100],
    ["+0%", 0],
  ])("reads %s", (input, value) => {
    expect(simple(input)).toEqual([{ kind: "percentage", value }]);
  });

  test("rejects a percent sign on its own", () => {
    expect(tokenize("%")).toBeNull();
  });
});

describe("angles", () => {
  test.each([
    ["90deg", 90, "deg"],
    ["1.5rad", 1.5, "rad"],
    ["100grad", 100, "grad"],
    ["0.5turn", 0.5, "turn"],
    ["-720deg", -720, "deg"],
    ["1e1deg", 10, "deg"],
  ])("reads %s", (input, value, unit) => {
    expect(simple(input)).toEqual([{ kind: "angle", value, unit }]);
  });

  test.each([
    ["90DEG", "deg"],
    ["90Deg", "deg"],
    ["1RAD", "rad"],
    ["1GRAD", "grad"],
    ["1TuRn", "turn"],
  ])("accepts any case: %s", (input, unit) => {
    const tokens = tokenize(input);
    expect(tokens?.[0]).toMatchObject({ kind: "angle", unit });
  });

  test.each(["90px", "90em", "90d", "90degs", "90ms", "90x", "1e", "90 deg"])(
    "rejects unknown or detached unit %s",
    (input) => {
      expect(tokenize(input)).toBeNull();
    },
  );
});

describe("none, slash and comma", () => {
  test.each(["none", "NONE", "None", "nOnE"])("reads %s as none", (input) => {
    expect(simple(input)).toEqual([{ kind: "none" }]);
  });

  test.each(["nonee", "non", "none5", "-none", "nul", "auto", "red"])(
    "rejects identifier %s",
    (input) => {
      expect(tokenize(input)).toBeNull();
    },
  );

  test("reads slash and comma", () => {
    expect(simple("/")).toEqual([{ kind: "slash" }]);
    expect(simple(",")).toEqual([{ kind: "comma" }]);
  });

  test("reads a full modern argument list", () => {
    expect(simple("0.5 0.1 200deg / 50%")).toEqual([
      { kind: "number", value: 0.5 },
      { kind: "number", value: 0.1 },
      { kind: "angle", value: 200, unit: "deg" },
      { kind: "slash" },
      { kind: "percentage", value: 50 },
    ]);
  });

  test("reads a legacy comma list", () => {
    expect(simple("255, 0%, none")).toEqual([
      { kind: "number", value: 255 },
      { kind: "comma" },
      { kind: "percentage", value: 0 },
      { kind: "comma" },
      { kind: "none" },
    ]);
  });
});

describe("whitespace", () => {
  test("returns no tokens for empty or blank input", () => {
    expect(tokenize("")).toEqual([]);
    expect(tokenize(" \t\n\r\f ")).toEqual([]);
  });

  test.each([" ", "\t", "\n", "\r", "\f", "\r\n"])(
    "accepts %j between and around tokens",
    (space) => {
      expect(simple(`${space}1${space}2${space}`)).toEqual([
        { kind: "number", value: 1 },
        { kind: "number", value: 2 },
      ]);
    },
  );

  test.each(["\v", " ", " ", "　", "﻿"])(
    "rejects non-CSS whitespace %j",
    (space) => {
      expect(tokenize(`1${space}2`)).toBeNull();
    },
  );
});

describe("offsets and separation", () => {
  test("records start, end and whether whitespace came before", () => {
    expect(tokenize(" 10  20%/none")).toEqual([
      { kind: "number", value: 10, start: 1, end: 3, hasSpaceBefore: true },
      {
        kind: "percentage",
        value: 20,
        start: 5,
        end: 8,
        hasSpaceBefore: true,
      },
      { kind: "slash", start: 8, end: 9, hasSpaceBefore: false },
      { kind: "none", start: 9, end: 13, hasSpaceBefore: false },
    ]);
  });

  test("covers the unit in an angle's span", () => {
    expect(tokenize("90DEG")).toEqual([
      {
        kind: "angle",
        value: 90,
        unit: "deg",
        start: 0,
        end: 5,
        hasSpaceBefore: false,
      },
    ]);
  });

  test("allows values next to a slash or comma without spaces", () => {
    expect(simple("1/2,3")).toEqual([
      { kind: "number", value: 1 },
      { kind: "slash" },
      { kind: "number", value: 2 },
      { kind: "comma" },
      { kind: "number", value: 3 },
    ]);
  });

  test.each([
    "1.2.3",
    "1-2",
    "1+2",
    "1 2.3.4",
    "10%20",
    "10%none",
    "none1",
    "90deg1",
    "1none",
    "1.5-.5",
  ])("rejects values with no separator: %s", (input) => {
    expect(tokenize(input)).toBeNull();
  });
});

describe("rejected input", () => {
  test.each([
    "junk",
    "1 2 3 junk",
    "1 * 2",
    "1 ; 2",
    "(1)",
    "1)",
    "#fff",
    '"1"',
    "'1'",
    "1 @ 2",
    "1 ! 2",
    "1 é",
    "١",
  ])("rejects %s", (input) => {
    expect(tokenize(input)).toBeNull();
  });

  test.each(["/**/", "1 /* c */ 2", "1/**/2", "/* 1 */", "1 /*"])(
    "rejects the comment %s",
    (input) => {
      expect(tokenize(input)).toBeNull();
    },
  );

  test.each(["\\31", "\\n", "1\\", "n\\6fne", "\\"])(
    "rejects the escape %s",
    (input) => {
      expect(tokenize(input)).toBeNull();
    },
  );
});
