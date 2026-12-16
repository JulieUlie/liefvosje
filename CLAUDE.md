# Liefvosje — CLAUDE.md

Generative artwork: a red fox curled asleep in falling snow, fur grown strand by strand from a flow field. Seeded (`?seed=N`).

**Current version: v4** (30 Nov 2026, mobile polish). Bump this line and add a README "What's new" section on each release.

Live: https://liefvosje.julietous.workers.dev

## Layout

```
site/index.html          The whole app: page, CSS, controls and the p5.js sketch (one file, ~74 KB)
site/favicon.svg
tests/smoke.test.mjs     10 smoke + 13 screen-format tests (node:test + Playwright Chromium; formats.mjs = JS copy of the apps' tests/formats/formats.ts)
wrangler.jsonc           Cloudflare Workers static assets, publishes ./site only
README.md                Public README (also pushed to GitHub); has a changelog per version
liefvosje-philosophy.md  Artistic intent; read before changing the look or motion
```

No package.json, no node_modules, no build step. p5.js 1.7.0 comes from cdnjs, fonts (Poppins, Lora) from Google Fonts.

## Commands (run from apps/liefvosje)

```powershell
python -m http.server --directory site          # local preview
node --test tests/                               # smoke tests, serves ./site on a free port
$env:BASE_URL='https://liefvosje.julietous.workers.dev'; node --test tests/   # against live
npx wrangler deploy                              # deploy (only when asked)
```

- Tests borrow Playwright from `apps/applytrack` (`createRequire` on `../../applytrack/package.json`); that folder needs its `node_modules` installed.
- Tests need network for p5.js from cdnjs; Google Fonts are blocked in tests on purpose.

## Sketch architecture (site/index.html)

- `params` object holds slider/colour state; `defaultParams` is a deep copy for "Reset sliders" (keeps the seed). Params in `REBUILD_PARAMS` (`furDensity`, `furLength`, `fluffiness`, `tailCurl`) trigger a debounced rebuild (`scheduleRebuild`); others apply live.
- Fixed logical canvas `W = H = 1200`; `DPR` capped at 1.5 for offscreen layers.
- `setup()` → `hashSeed()` → `initializeSystem()` builds the fox (`fox` object: body, ears, tail …) from the seed; `regrow()` restarts the grow-in (`GROW_FRAMES`).
- Shapes are signed distance fields (`sdEllipse`, `sdSegment`, `sdTriangle`, `smin`) giving pseudo-normals, contact shadows and rim light. Fur strands are tapered polygons integrated through a direction field (log spiral on torso, splay along tail, radial from nose), in three passes (underfur, coat, guard hairs).
- Layers are prerendered to offscreen canvases and drawn with `blit()`; `draw()` only animates breath, ear twitch, snow, vapour.
- Colour helpers: `hexToRgb`, `mix`, `shift` (HSL), `buildPalette()` from `params.colorPalette`.
- Respects `prefers-reduced-motion` (`REDUCED`); pauses drawing when scrolled out of view on phones; shows a message if p5.js fails to load.

## Conventions

- All randomness must come from the seed: same seed = same fox. Never use unseeded `Math.random()` for fox features.
- Seed lives in the URL; Prev / Next / Random update it via the history API.
- Keep it one vanilla JS file, no frameworks or bundler.
- Accessibility bar from v3/v4: WCAG AA contrast (4.5:1), canvas aria-label with current seed, focus rings on colour pickers, 44px touch targets, 16px seed input on touch, `100dvh` + safe-area padding below 600px.
- README is in English; comments in wrangler.jsonc are Dutch. Add a "What's new in vN" section to README on each version.
- Portfolio-wide workflow (version zips, portal `apps/portal/site/apps.json`, Discord post, GitHub push) is handled from the repo root, not from this folder.
