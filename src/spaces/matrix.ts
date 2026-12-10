import type { NumericTuple } from "./ColorSpace.js";

/** A 3x3 matrix, row-major. */
export type Matrix3 = readonly [
  readonly [number, number, number],
  readonly [number, number, number],
  readonly [number, number, number],
];

/**
 * Multiply a 3x3 matrix by a column vector. Returns a new array.
 * Shared by every linear-light RGB and XYZ conversion.
 */
export function multiplyMatrix(
  matrix: Matrix3,
  vector: NumericTuple,
): [number, number, number] {
  const [x, y, z] = vector;
  return [
    matrix[0][0] * x + matrix[0][1] * y + matrix[0][2] * z,
    matrix[1][0] * x + matrix[1][1] * y + matrix[1][2] * z,
    matrix[2][0] * x + matrix[2][1] * y + matrix[2][2] * z,
  ];
}
