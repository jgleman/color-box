/**
 * Marks every `Color` (it is set on `Color.prototype`), so `assertColor`
 * can recognise colors made by another physical copy of this package (nested
 * `node_modules`, a bundled dependency), where `instanceof` would fail. `Symbol.for` returns the same
 * symbol in every copy. The key carries the major version only: any 3.x copy
 * accepts any other 3.x copy's colors, and a future major with a different
 * `Color` shape will not.
 */
export const COLOR_BRAND: unique symbol = Symbol.for(
  "@jgleman/color-box/Color@3",
);
