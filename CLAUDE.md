# Liefvosje — CLAUDE.md

Generative artwork: one red fox shown three times in one full-window snow scene (pouncing, walking, asleep), fur grown strand by strand from a flow field, controls floating on top. **Alive** frees the middle fox. Seeded (`?seed=N`).

**Current version: v10** (winter coat, new ears, eyes, paws and sleeping face; live since 25 Dec 2026). Bump this line and add a README "What's new" section on each release.

Live: https://liefvosje.julietous.workers.dev

## Purpose and customer needs

Draft of 30 Dec 2026, inferred from the docs; not yet confirmed by the owner or tested with users. A change should serve the goal or a need below. If it does not, say so before building it. If it touches "Not for", ask first.

- **Goal:** a small moment of wonder: a fox that is yours, and then comes alive.
- **Customer:** anyone who enjoys art, animals or generative work.
- **Needs:** beauty at once; the surprise of Alive; a fox to keep or share.
- **Not for:** scores, tasks or libraries.

## Layout

```
site/index.html          The whole app: page, CSS, controls, sketch and sounds (one file, ~250 KB)
site/favicon.svg         apple-touch-icon.png = the same drawing, 180 px, square corners
site/404.html, _headers  Page for unknown addresses; response headers
tests/smoke.test.mjs     26 smoke + 13 screen-format tests (node:test + Playwright Chromium; formats.mjs = JS copy of the apps' tests/formats/formats.ts)
wrangler.jsonc           Cloudflare Workers static assets, publishes ./site only
README.md                Public README (also pushed to GitHub); has a changelog per version
liefvosje-philosophy.md  Artistic intent; read before changing the look or motion (local only, never push it to GitHub)
```

No package.json, no node_modules, no build step, no libraries. Fonts (Poppins, Lora) come from Google Fonts. p5.js is gone since v6: the "stage" block keeps its `random()` / `noise()` recipes, so old seeds give the same strands (a test compares the sum).

## Commands (run from apps/liefvosje)

```powershell
python -m http.server --directory site          # local preview
node --test tests/                               # smoke tests, serves ./site on a free port
$env:BASE_URL='https://liefvosje.julietous.workers.dev'; node --test tests/   # against live
npx wrangler deploy                              # deploy (only when asked)
```

- Tests borrow Playwright from `apps/applytrack` (`createRequire` on `../../applytrack/package.json`); that folder needs its `node_modules` installed.
- Google Fonts are blocked in tests on purpose.

## Sketch architecture (site/index.html)

- `params` object holds slider/colour state; `defaultParams` is a deep copy for "Reset sliders" (keeps the seed). Params in `REBUILD_PARAMS` (`furDensity`, `furLength`, `fluffiness`, `tailCurl`) trigger a debounced rebuild (`scheduleRebuild`); others apply live.
- Scene units: `measure()` sets `VW × VH` (1000 high on wide windows, 640 wide on tall ones), `HORIZON` and `PX` (canvas pixels per unit). Each fox keeps its own ~1200-unit coordinates; `layout()` places them as `actors` (below the controls, mirrored when `flip`), `toScene()` / `toLocal()` convert. `RES` = resolution of the fur layers.
- `setup()` → `initializeSystem()` builds `foxes.{pouncing,walking,sleeping}` from the same seed; `fox` is the middle, walking one. `buildBackdrop()` paints the wood once; a resize only redoes layout and backdrop. `regrow()` restarts the grow-in (`GROW_FRAMES`).
- Shapes are signed distance fields (`sdEllipse`, `sdSegment`, `sdTriangle`, `smin`) giving pseudo-normals, contact shadows and rim light. Fur strands are tapered polygons integrated through a direction field (log spiral on torso, splay along tail, radial from nose), in three passes (underfur, coat, guard hairs).
- Poses: `buildFox(pose)` draws the seed's traits first (order must not change, or existing foxes change), then `buildAwake()` handles walking/pouncing: a side-view body in a rest frame (`K` = shoulder-to-hip), one fur layer per segment, posed each frame by `solveWalk()` / `solvePounce()` → `applyPose()` → `solveLeg()` (IK). Leap choreography = `POUNCE` times + `POUNCE_KEYS`; gait = `WALK`.
- Alive: `startAlive()` takes stills (others, cut-out, hollow) and reuses the walking fox's skeleton around the ground point below its body. `updateAlive()` is the state machine (peel, hop, idle, walk, pounce, settle), `hunt(x, y)` answers clicks, `endAlive()` must restore `R.ground` / `R.at0`. `Math.random()` is fine for behaviour, not for looks.
- Fox in the round (v6): `growSolid` grows one 3D coat with its own generator and `stepSolid(ms)` paints it from many sides a few ms per frame (`VIEWS`: a coarse set first, then `F.solid.ready`; the angles in between follow until `F.solid.full`); `drawFoxInRound()` hangs legs and tail between projected joints. Yaw 0 = profile left, +90° = toward the viewer; `foldYaw()` mirrors the rest.
- The lower jaw is its own set of sides (`frames.jaw`, `drawJaw()`); `fitAt()` says how far along the body a spot in a flat side lies, which keeps pitched halves joined. The tail bends in depth through `A.tailYaw` + `A.curl` (`tailWants()`), its pieces have a rounded end (`roundTail()`).
- Fine coat and movement (v9): `fineHairs()` lays thin two-tone hairs over the strands with its own dice (the strand sum stays the same); flat layers have their own resolution `FINE` (`L.res`). `bendNode()` bends the torso in slices. `moveLayers()` puts secondary motion on `A.show`, never back into `A.pose`. `CATCH(dir)` = 0.73 to the right (north-east), 0.6 to the left (Cerveny et al. 2011, via National Geographic).
- Softer joins (v10): `part.fade` / `part.fineDir` let thigh and shoulder dissolve into the flank; `drawToes()`, `whisker()` and a wedge nose; white fur keeps its white in `fineHairs()`; `growSolid` uses the same locks; in `moveLayers()` every layer fades in and out through `spring()` and the tail's sway keeps its own time (`L.ph`), so nothing jumps between two acts; `footfalls()` hears every paw lifted over 0.034 and only 0.05 s stays quiet after a landing (the paw test failed now and then, in v8 too).
- Winter coat (v10): `part.winter` lists long-hair passes (`where` = chance per spot, plus any part field to replace), laid down by `winterCoat()` over the short coat; `gather()` pulls neighbouring hairs into locks and `part.flow` lays them like roof tiles. All of it uses its own dice, so the strand sum of a seed is unchanged. In the round the same coat is `spec.long` in `growSolid`. Ears are drawn broader through `earAt()` / `EAR` and finished by `finishEar()`; `EYE` = size of the profile eye, `drawLid()` is its lid everywhere; `drawClosedEye()` / `drawOpenEye()` are the sleeper's; `hip` hides the root of the sleeper's tail; hairs marked `cap` close a body half and are left out side-on (they showed as a dark slit while shaking). `shade()` keeps white fur light.
- Speed (v10, quiet update of 26 Dec 2026): building is about a quarter faster with the same pixels. `part.thinHair` skips the underfur that `fineHairs()` never drew (its throws of the dice still count), `tailQuery()` skips the tail in blocks of eight (`blocksOf()`), `paintSide()` sorts on ready numbers. After a speed change, compare every layer with the previous version: they must be identical.
- Paw sounds only come from `footfalls()`, which watches the solved paws; never add a paw sound by hand. `CATCH(dir)` = chance that a hunt succeeds, followed by the `feast` act (weight 0: never picked at random).
- Behaviour: `ACTS` (what it does standing still), `GAITS`, `think()` picks the next thing, `actEffects()` has the moments inside an act (snow, breath, sounds). `wild` acts are left out under `REDUCED`.
- Glitter: `shedGlitter()` / `drawShine()` during `PEEL` and on the way back. Sounds: `SOUNDS` + `LEVEL` (loudness per sound, measured) + `cry(A, name, wait)`; audio only starts from the Alive click, `setSound()` remembers the choice in localStorage.
- Layers are prerendered to offscreen canvases and drawn with `blit()`; in the still picture `draw()` only animates breath, blinks, ear twitch, snow, vapour.
- Colour helpers: `hexToRgb`, `mix`, `shift` (HSL), `buildPalette()` from `params.colorPalette`.
- Respects `prefers-reduced-motion` (`REDUCED`).

## Conventions

- All randomness must come from the seed: same seed = same fox. Never use unseeded `Math.random()` for fox features.
- Seed lives in the URL; Prev / Next / Random update it via the history API.
- Keep it one vanilla JS file, no frameworks or bundler.
- Accessibility bar from v3/v4: WCAG AA contrast (4.5:1), canvas aria-label with current seed, focus rings on colour pickers, 44px touch targets, 16px seed input on touch, `100dvh` + safe-area padding below 600px.
- The panel is about 180px high at 1440 wide and the foxes are placed under it (`layout()`), so a higher panel makes them smaller. Text in it is 14px or more (tested). "More apps" is last in `.controls`; on wide windows CSS puts it at the end of the hint line.
- README is in English; comments in wrangler.jsonc are Dutch. Add a "What's new in vN" section to README on each version.
- Portfolio-wide workflow (version zips, portal `apps/portal/site/apps.json`, Discord post, GitHub push) is handled from the repo root, not from this folder.
