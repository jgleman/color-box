/** Longest slice of the input quoted in the error message. */
const MAX_QUOTED_INPUT = 50;

/**
 * Thrown by `new Color(string)` when the string is not a supported CSS Color 4
 * color. Use `parseColor` to get `null` instead of an exception.
 */
export class ColorParseError extends Error {
  /** The string that failed to parse, in full. */
  readonly input: string;

  constructor(input: string) {
    // A pasted document must not turn into a megabyte message; the full
    // input stays available on `input`.
    const quoted =
      input.length > MAX_QUOTED_INPUT
        ? `${input.slice(0, MAX_QUOTED_INPUT)}...`
        : input;
    super(`Invalid color: ${JSON.stringify(quoted)}`);
    this.name = "ColorParseError";
    this.input = input;
  }
}
