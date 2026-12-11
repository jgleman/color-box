# color-box 3.0: fast conversions and coordinate-level functions

Driven by the demo's OKLCH picker (color-box-demo
`docs/plans/2026-12-11-two-page-site.md`, task 2a). On an iPhone, painting one 120 x 80 plane
with `convert(new Color(...))` takes 82 ms and its gamut outlines take 9 ms, against a 16.7 ms
frame. Design agreed with the maintainer on 2026-12-11; plan red-teamed and approved the
same day. Run inline, no per-task commits.

## Goal

`3.0.0-alpha.2` makes existing calls faster with no API change, and adds
`convertCoords(from, coords, to)` and `inGamutCoords(from, coords, space, epsilon?)`. They
give exactly the answers `convert` and `inGamut` give, at close to the cost of the
conversion maths alone. The demo's picker paints with them and a hue drag fits in a frame
on the maintainer's iPhone.

## Non-goals

- A factory such as `converter(from, to)`. Every export is a plain function; the factory was
  only ~10% faster.
- Batch or typed-array APIs (`convertMany`, `Float64Array` buffers). Can come later on the
  same cached routes if a real need shows up.
- Unfrozen or lazily validated `Color` objects. Colors stay immutable and validated.
- Any change to results: every existing output stays bit-for-bit the same.
- Custom color spaces.

## Approach

Measured in JavaScriptCore (Safari's engine) on the laptop, one 120 x 80 plane, oklch to
display-p3: 10.7 ms today; 7.8 ms with the internal fixes below; 2.6 ms with
`convertCoords`; 1.7 ms for the bare step functions. About 85% of today's cost is building,
checking and freezing `Color` objects, and recomputing the route on every call.

- **Internal fixes, no API change.**
  - `route()` caches its steps per (source, target) pair. The registry is fixed, so the
    cache cannot go stale.
  - `checkCoords` checks three channels directly, not with `Array.from(value, checkChannel)`.
    Holes in a sparse array still read as `undefined` and throw.
  - `convert` builds its result through an internal constructor path that skips
    re-validation: internal `convert` has just checked every channel is finite. Only
    `convert`: other builders (`mix`, `setChannel`, `toGamut`, `adjustOklch`, `parseColor`...)
    keep full validation, since none is hot and each would need its own finiteness argument.
  - The `Color` brand moves from a per-instance `defineProperty` to `Color.prototype`
    (non-writable, non-configurable, so it can't be deleted or overwritten).
- **New exports**, one file each, like every other export:
  `convertCoords(from, coords, to): [Channel, Channel, Channel]` (no type parameter: the
  result type is the same for every target) and
  `inGamutCoords(from, coords, space, epsilon?): boolean`. The rule "(space, coords) stands in
  for a color" keeps them mirroring `convert(color, to)` and `inGamut(color, space, epsilon?)`.
  Each validates `from` and `coords` exactly as `new Color(space, coords)` does (same errors),
  wraps them in a plain internal record and calls the same internal `convert` / `inGamut`, so
  results are identical by construction. `none` behaves as in `convert`: `null` in, treated as
  0; a powerless polar hue comes back `null`. The result is a fresh, unfrozen array the caller
  owns (freezing cost ~25% in JSC and protects nothing here); `color.coords` stays frozen.
  Alpha is not involved; the docs say so. Validation is shared with `Color`: `checkSpace` and
  `checkCoords` move from `src/Color.ts` to an internal module.
- **Demo:** to prove the phone budget before docs and release, the local `dist/` is copied
  over the demo's installed copy and the dev server started with `--force` (not `npm link`:
  Vite refuses to serve linked files outside the demo's root, and a link would leave the deps
  cache stale). `npm ci` restores it. Repinned once `3.0.0-alpha.2` is published.
- **Release:** as alpha.1: PR into `v3.0`, merged by the maintainer, tag on the merge commit,
  `npm publish --tag next`. Without `--tag next`, npm would move `latest` (today 2.0.4) to an
  alpha.

## Tasks

Work on branch `coords-speed` from `v3.0`. Per task, `npm run check` (biome, tsc, vitest) must
pass; CI's extra steps (build, size, pack:check, docs:build) run in task 10. Every "bench
recorded" means: run task 1's script and write the numbers under the task.

- [x] 1. Benchmark script: one oklch -> display-p3 plane (120 x 80) through
      `convert(new Color())`, plus `convertCoords` / `inGamutCoords` once they exist; runs in
      Node and in JSC (`/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/
      Helpers/jsc -m`; JSC has `print`, not `console`) — `scripts/bench-convert.mjs` (simple)
      Verify: prints ms per plane in both engines; passes `npx biome ci .`; baseline recorded.
      Baseline (laptop, idle): JSC plane 10.77 ms, outlines 1.10 ms; Node 12.40 / 1.24 ms.
      The import needs a biome-ignore: the import-extension rule rewrites `.mjs` to `.js`.
- [x] 2. Route cache — `src/internal/convert.ts` (+ test) (standard)
      Verify: a test shows a repeated pair returns the same steps array; all existing tests
      pass unchanged; bench recorded.
      Bench: JSC plane 10.06 ms, outlines 0.99 ms; Node 11.26 / 1.08 ms.
- [x] 3. Move `checkSpace` / `checkCoords` / `checkChannel` to `src/internal/checkColor.ts`
      and check the three channels directly instead of `Array.from` — `src/Color.ts` (simple)
      Verify: existing tests for sparse arrays, wrong lengths, non-numbers and non-finite values
      throw the same errors; bench recorded.
      Bench: JSC plane 9.59 ms, outlines 1.02 ms; Node 6.21 / 0.75 ms.
- [x] 4. `convertCoords` — `src/convertCoords.ts` (+ test), `src/index.ts`, the export list in
      `src/index.test.ts`, a case in `src/returnTypes.test.ts` (standard)
      Verify: `convertCoords(c.space, c.coords, to)` deep-equals `convert(c, to).coords` for
      every pair of the 15 spaces over the conversion fixtures, including `none` channels and
      powerless hues; the result is a new, unfrozen array, also for the same space; errors
      match `new Color(space, coords)`; a non-finite conversion throws `RangeError`.
      Bench: JSC plane 3.39 ms with `convertCoords` (9.49 via `convert(new Color())`);
      Node 2.99 / 6.20 ms. Slower than the 2.6 ms prototype; replacing the per-step
      `coords.every` check made no difference in JSC, so it was reverted.
- [x] 5. `inGamutCoords` — `src/inGamutCoords.ts` (+ test), index, export list, return types
      (standard)
      Verify: agrees with `inGamut(new Color(from, coords), space, epsilon)` for every target
      (bounded, via-srgb and unbounded) over the fixtures, at default, 0 and a custom epsilon;
      epsilon errors as `inGamut`.
      Bench: JSC outlines 0.57 ms with `inGamutCoords` (0.98 via `inGamut(new Color())`).
- [x] 6. Prove the phone budget: `npm run build`; copy `dist/` over the demo's
      `node_modules/@jgleman/color-box/dist`; in the demo, paint with `convertCoords` and search
      the outlines with `inGamutCoords`; start the dev server with `--host --force` —
      color-box-demo `src/ts/Components/ColorPicker/paintPlane.ts`, `src/ts/Util/gamutEdge.ts`
      (standard)
      Verify: demo tests, tsc and eslint (`src`) green (the existing tests compare against
      `convert(new Color())`, so they prove equality); the maintainer reads paint plus
      outlines under 16.7 ms on the iPhone readout. If not, set the canvas to 96 x 64 and read
      again; if still over, stop and re-plan.
      Done 2026-12-11: maintainer reports the hue drag smooth on the iPhone ("major
      improvement"); readout numbers not recorded. Headless Chrome at 390 touch: paint median
      4.9 ms (was 12.9), worst 6 ms, 0 dropped frames; outlines still match `inGamut`. Canvas
      stays 120 x 80.
- [x] 7. ~~Internal constructor path, used by `convert` only, not exported — `src/Color.ts`,
      `src/convert.ts` (standard)~~ Dropped 2026-12-11.
      Verify: export list unchanged; a test shows `convert` still returns a frozen, branded
      `Color`; bench recorded.
      Dropped: built and measured, a net loss. Best of 5, one plane through `convert`:
      JSC 9.33 -> 8.55 ms (9% faster) but Node 6.15 -> 7.08 ms (15% slower). A variant that
      kept one object shape (a private marker argument to the constructor instead of
      `Object.create`) measured the same, so the cost is in skipping the copy, not the shape.
      Reverted; the new test that `convert` returns a full `Color` (brand, frozen coords,
      `toString`) is kept.
- [x] 8. Brand on `Color.prototype`; update `assertColor`'s and `Color`'s doc comments —
      `src/Color.ts`, `src/internal/assertColor.ts` (standard)
      Verify: `secondCopy.test.ts` passes; the brand is not in `Object.keys`, JSON or
      `Object.getOwnPropertySymbols(color)`; it can't be deleted from the prototype; bench
      recorded.
      Two existing tests in `src/internal/assertColor.test.ts` pinned the old design
      (`Object.create(Color.prototype)` rejected; brand an own property). Maintainer chose
      to keep the change (2026-12-11): both rewritten to pin the new rule, with the reason.
      Best of 5, one plane through `convert`: Node 6.31 -> 4.29 ms, JSC 9.45 -> 9.05 ms.
- [x] 9. Docs and changelog: doc comments (with the `convert` equality example and the
      unfrozen-result note), new lines under "New Features" in the existing
      `3.0.0 (Unreleased)` section, a line on faster conversions, sidebar links —
      `CHANGELOG.md`, `docs/.vitepress/config.ts` (simple)
      Verify: `npm run docs:build` (includes the sidebar check).
      Changelog: one New Features line for the two functions. No separate "faster
      conversions" line: the 3.0.0 section is written against 2.x, where "faster than
      alpha.1" means nothing. Typedoc pages are generated (`docs/api` is git-ignored).
- [x] 10. CI parity: `npm run build`, `npm run size`, `npm run pack:check`,
      `npm run docs:build` (simple)
      Verify: all pass. Size over budget: stop and ask; no quiet budget raise.
      All pass (biome ci, typecheck, 6,091 tests, build, size, pack:check, docs:build).
      Size: `new Color(string)` only 8,425 -> 8,711 B (budget 8,930); all exports
      11,856 -> 12,161 B (budget 12,500).
- [x] 11. Review the branch with the `reviewer` agent against this plan (standard)
      Verify: findings fixed or accepted by the maintainer.
      Reviewer: no blocking findings. Bit-for-bit comparison against `v3.0` over 300,000
      conversions, 1.2M gamut checks and 45,000 toGamut/formatColor/hexString calls: no
      change, errors included. Fixed: an over-long comment in `colorBrand.ts`; the
      `inGamutCoords` error test now compares class and message with `new Color` like
      `convertCoords`'s. Documented in `assertColor`: an object inheriting from
      `Color.prototype` makes `getAlpha` return `undefined` and `equals` return false instead
      of throwing. Noted, no fix: `checkCoords` now reads indices rather than iterating, so an
      array with its own `Symbol.iterator`, or a getter that shrinks the array mid-read,
      behaves differently (better) than with `Array.from`; no normal input is affected.
- [ ] 12. Release `3.0.0-alpha.2`. **Ask before each outward step: commit, push and PR;
      after the maintainer merges, tag `v3.0.0-alpha.2` and `npm publish --tag next`.** —
      `package.json` (simple)
      Verify: `npm view @jgleman/color-box dist-tags` shows `next: 3.0.0-alpha.2` and
      `latest: 2.0.4`.
- [ ] 13. Demo: `npm install @jgleman/color-box@3.0.0-alpha.2 --save-exact` (replacing the
      copied dist), rerun checks, tick task 2a in the demo plan — color-box-demo
      `package.json`, `package-lock.json` (simple)
      Verify: demo `npm ci`, then tests, tsc, eslint (`src`) and build green; the version
      badge shows alpha.2.

## Risks

- **The phone is still over budget.** Laptop numbers scaled by the measured ~7.7x predict
  about 20 ms at 120 x 80. Warning sign: task 6's readout over 16.7 ms. Response: 96 x 64
  canvas (~13 ms); then the vector fade so the canvas can go coarser.
- **The prototype brand loosens `assertColor` in theory.** `Object.create(Color.prototype)`
  would pass without the constructor. Accepted (2026-12-11): the brand is a public
  `Symbol.for` key, so the guard catches mistakes, not forgery, and `Object.create(aColor)`
  already passes today. The doc comment says so.
- **A speed-up changes a result.** Warning sign: any existing test or fixture fails. Response:
  revert that change; identical results are a non-goal to break.
- **Shared module state.** The route cache would be wrong if spaces could be added at run
  time. Response: a comment at the cache; revisit if custom spaces are ever in scope.
- **Size budget.** "All exports" is 11,856 B of 12,500 B. Warning sign: task 10's size check
  fails. Response: ask the maintainer; don't raise the budget quietly.
- **The copied dist is forgotten.** Until task 13 the demo runs a build that is not on npm.
  Warning sign: `node_modules/@jgleman/color-box/dist` differs from the published tarball.
  Response: task 13 reinstalls; nothing in the demo is committed in between.
- **Phone timings are noisy.** The ~7.7x laptop-to-phone factor comes from one dev-server
  reading while `mediaanalysisd` was loading the laptop. Response: decide on the phone
  readout (worst of 30), not on laptop numbers.

## Open questions

- None. Signature, `none` handling, argument order and the prototype brand were decided on
  2026-12-11.
