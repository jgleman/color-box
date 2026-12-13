# Releasing

Publishing is manual for now. Run every step from an up-to-date `v3.0` (or
`main` once 3.0 is merged) with a clean working tree.

## Prerelease (alpha, beta, rc)

1. Set the version in a PR, e.g.
   `npm version 3.0.0-beta.1 --no-git-tag-version`, and merge it once CI
   passes.
2. `npm whoami` (log in again with `npm login` if it fails; an expired login
   makes `npm publish` report a misleading 404).
3. `npm publish --tag next`. Never leave out `--tag`: without it, `latest`
   moves to the prerelease. `prepack` builds and runs the tests first.
4. `npm view @jgleman/color-box dist-tags`: `next` is the new version and
   `latest` is unchanged.
5. `git tag -a v<version> -m "<version>" && git push origin v<version>`

## Docs

During the beta, pushing to `v3.0` publishes the 3.x docs under `/next/`, and
pushing to `main` publishes the 2.x docs at the root.

## 3.0.0

1. In one PR into `v3.0`:
   - version `3.0.0`
   - CHANGELOG heading `3.0.0 (Unreleased)` gets the release date
   - remove the README's "During the 3.0 beta" install line
   - point the README's documentation links back to the root
   - in `docs/.vitepress/config.ts`, set `base` to `/color-box/`, and point
     the Changelog link at `main` and "2.x docs" at `/v2/`
   - in `.github/workflows/docs.yml`, trigger on `main`, drop
     `destination_dir`, and build the 2.x archive (branch `docs-v2`) into
     `dist/v2` before publishing (see this file's history for those steps)
2. Merge `v3.0` into `main`. The docs workflow then publishes the 3.x docs at
   the root and the 2.x archive under `/v2/`. Delete `next/` from `gh-pages`.
3. `npm publish` (no tag, so `latest` moves to 3.0.0).
4. `npm dist-tag rm @jgleman/color-box next`
5. Tag `v3.0.0` as above.
