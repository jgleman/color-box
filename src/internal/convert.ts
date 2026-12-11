import type { ChannelTuple, NumericTuple } from "../spaces/ColorSpace.js";
import {
  type ColorSpaceId,
  getColorSpace,
  type RegisteredColorSpace,
} from "../spaces/index.js";
import type { ColorRecord } from "./ColorRecord.js";

/** One conversion step and the space its result is in. */
interface Step {
  readonly run: (coords: NumericTuple) => ChannelTuple;
  readonly resultSpace: ColorSpaceId;
}

/** `space` followed by each of its bases, ending at the hub `xyz-d65`. */
function baseChain(space: RegisteredColorSpace): RegisteredColorSpace[] {
  const chain = [space];
  let current = space;
  while (current.base !== null) {
    current = getColorSpace(current.base);
    chain.push(current);
  }
  return chain;
}

/**
 * The steps from `source` to `target`: `toBase` up from the source to the
 * nearest space both chains share, then `fromBase` down to the target. Going
 * through the shared ancestor rather than always through `xyz-d65` keeps
 * short paths short (lab -> lch is one step) and avoids needless float noise.
 */
function buildRoute(
  source: RegisteredColorSpace,
  target: RegisteredColorSpace,
): Step[] {
  const sourceChain = baseChain(source);
  const targetChain = baseChain(target);
  // Both chains end at xyz-d65, so a shared space always exists.
  const ancestorIndex = targetChain.findIndex((space) =>
    sourceChain.includes(space),
  );
  const ancestor = targetChain[ancestorIndex];

  const steps: Step[] = [];
  for (const space of sourceChain) {
    // `base === null` (the hub) never gets here before `ancestor` does; the
    // check narrows the type for `resultSpace`.
    if (space === ancestor || space.base === null) break;
    steps.push({ run: space.toBase, resultSpace: space.base });
  }
  for (let i = ancestorIndex - 1; i >= 0; i--) {
    const space = targetChain[i];
    steps.push({ run: space.fromBase, resultSpace: space.id });
  }
  return steps;
}

/**
 * Routes already worked out, by source then target. Working one out walks
 * both base chains and allocates its steps, which cost more than the
 * conversion itself in hot loops (a color picker converts thousands of colors
 * per frame). The registry is fixed at load time, so a cached route never goes
 * stale; this would need revisiting if spaces could be added at run time.
 */
const routes = new Map<
  RegisteredColorSpace,
  Map<RegisteredColorSpace, Step[]>
>();

/** The steps from `source` to `target`, worked out once per pair. */
export function route(
  source: RegisteredColorSpace,
  target: RegisteredColorSpace,
): readonly Step[] {
  let fromSource = routes.get(source);
  if (fromSource === undefined) {
    fromSource = new Map();
    routes.set(source, fromSource);
  }
  let steps = fromSource.get(target);
  if (steps === undefined) {
    steps = buildRoute(source, target);
    fromSource.set(target, steps);
  }
  return steps;
}

/** CSS `none` converts as 0 (§4.4 "missing color components"). */
export function noneAsZero(coords: ChannelTuple): NumericTuple {
  return [coords[0] ?? 0, coords[1] ?? 0, coords[2] ?? 0];
}

/**
 * Convert a color record to another space.
 *
 * Walks the space graph through the nearest common base. `none` channels
 * convert as 0; the result has `null` only where a polar space's `fromBase`
 * found the hue powerless. Alpha (including `none`) is copied unchanged.
 * Returns `record` itself when it is already in `target`; otherwise a new
 * record. The input is never modified.
 *
 * Every intermediate and final channel is checked, so a value that overflows
 * on the way (even one a later step would hide) or a non-finite input coord
 * fails loudly instead of leaking `NaN` or `Infinity`.
 *
 * @throws TypeError when `target` or `record.space` is not a registered space
 * @throws RangeError when a converted channel is not finite
 */
export function convert(
  record: ColorRecord,
  target: ColorSpaceId,
): ColorRecord {
  const targetSpace = getColorSpace(target);
  if (record.space === target) return record;

  let coords: ChannelTuple = record.coords;
  for (const step of route(getColorSpace(record.space), targetSpace)) {
    coords = step.run(noneAsZero(coords));
    if (coords.every((c) => c === null || Number.isFinite(c))) continue;
    throw new RangeError(
      `Converting ${record.space} to ${target} gave a non-finite value ` +
        `in ${step.resultSpace}: [${coords.join(", ")}]`,
    );
  }
  return { space: target, coords, alpha: record.alpha };
}
