# Liefvosje

One red fox, three times in the same winter wood: pouncing on a sound under the snow, walking, and curled up asleep. Its coat is grown strand by strand from a flow field, and every seed gives a different fox. Press **Alive** and the middle fox comes loose from the picture.

**Live:** https://liefvosje.julietous.workers.dev

## How it works

- **Fur as a flow field:** each strand follows a direction field shaped by the body. It spirals around the torso, runs along and fans out from the tail, and radiates from the nose. Noise at two scales groups strands into clumps, so the coat reads as fur rather than hatching.
- **Volume without 3D:** signed distance fields describe the body. They supply pseudo-normals for warm and cold lighting, contact shadows and a rim light.
- **A living scene:** the coats grow in layer by layer. After that the sleeping fox breathes, ears twitch, eyes blink and snow settles on all three.
- **Seeded:** the seed decides the proportions, curl direction, coat colour, tail wrap and track route. The same seed always gives the same fox.

It is a single HTML page with vanilla JavaScript on a canvas, without libraries; only the Poppins and Lora fonts come from Google Fonts. There is no build step.

**Share a fox:** the seed is kept in the address (`?seed=777`), so every fox can be bookmarked or sent on.

## Performance (26 Dec 2026)

Measured for v10 in Chromium on the author's PC with the processor slowed down four times, as a stand-in for a phone (390×844 at triple resolution); not measured on a real phone. A frame of the loose fox takes about 20 ms, and 95% stay within about 31 ms, where 30 frames per second allows 33. The first v10 built the scene in about 2.4 s. An update on 26 December cut that by about a quarter without changing a pixel: 5.5 s became 4.1 s when both were timed in turns, on a day when the PC itself was slower. The loose fox needs another 4.4 s of work before it can turn, done in small slices while you look at the picture.

## Structure

```
site/index.html   The whole piece: page, controls, sketch and sounds
site/404.html     Page for unknown addresses
site/_headers     Response headers (Cloudflare)
tests/            Smoke tests (Node test runner + Playwright Chromium)
wrangler.jsonc    Cloudflare Workers config (publishes site/ only)
```

## Why it is built this way

- **One HTML file:** a generative artwork is a single sketch. Keeping it in one file makes it easy to read, share and host, with nothing to build.
- **Seeded randomness:** every random choice comes from the seed, so a fox you like can be reproduced exactly, bookmarked and tested.
- **Distance fields instead of 3D:** they give the body volume and lighting with simple 2D maths, so the drawing stays light enough for a phone.

## What changed (29 Dec 2026)

- **Easier to read:** the text in the controls is 14 to 15px (it was 12 to 14), in a panel of the same height, so the foxes keep their place.
- **More apps:** a link at the end of the hint line, or under the sliders on a small window.
- A page of its own for unknown addresses, a home-screen icon, a main landmark, and a message when JavaScript is off.

## What's new in v10 (25 Dec 2026): a winter coat

- **A winter coat:** long hair on the neck, chest, belly, thighs and tail falls in locks that overlap like roof tiles, and the white fur is whiter. The loose fox wears the same coat from every side.
- **A new head:** broader ears with dark pointed tips and pale hair inside, and a rounder amber eye with a real eyelid.
- **A softer sleeper:** fine lashes, a real nose and only a hint of blush.
- **Furry paws:** compact, without the long toes, and thigh and shoulder now run smoothly into the body.
- **Smoother changes:** the fox no longer jumps between two things it does, a dark slit at its waist while shaking is gone, and quick steps are always heard.
- **Same seeds:** the strands underneath are unchanged, so every seed keeps its own fox. A new test checks that the winter coat is the same each time too.

## What's new in v9 (24 Dec 2026): a finer coat and more fluid movement

- **A finer coat:** thin hairs, dark at the root and light at the tip, lie over the strands in locks. The flat sides are drawn at a higher resolution, and the eye and nose have more detail. The strands below are the same for every seed as before.
- **Layers of movement:** the back bends along its whole length, weight sinks and rebounds, the head and ears follow late, and the tail follows joint by joint.
- **A livelier hunt:** the fox tilts its head to place the sound, shuffles, stretches into the leap, tucks its legs and wriggles in the snow.
- **A realistic catch rate:** 73% for leaps to the right (north-east) and 60% to the left, after [Červený et al. 2011](https://doi.org/10.1098/rsbl.2010.1145), figures as reported by [National Geographic](https://www.nationalgeographic.com/science/article/foxes-use-the-earths-magnetic-field-as-a-targeting-system). It was one in three.

## What's new in v8 (23 Dec 2026): a real jaw, a living tail and a catch

- **A real lower jaw:** sneezing, yawning, calling and snapping now swing a jaw open from the corner of the mouth, with the tongue behind it. Before, the open mouth hung under a closed snout.
- **Better from every side:** the two halves of the body stay joined when the fox sits, stretches or digs, the ears no longer show double, the nose stays visible from behind and the light collars on its back are gone.
- **A tail in depth:** it wags toward and away from you, swings against the stride, laps round a sitting fox and covers a sleeping one.
- **Paw sounds on the paw:** every step is heard in the frame in which that paw reaches the snow, hind paws included.
- **A catch:** one hunt in three succeeds. The fox comes up with the vole, throws it in the air and eats it.

## What's new in v7 (23 Dec 2026): smoother turning

- **Four times as many angles:** the loose fox is now painted from 49 sides for the body and 97 for the head and ears (v6 had 13 and 25), so it turns and looks round more evenly.
- **Just as quick:** it starts with the same few sides as v6 and fills in the rest a few milliseconds at a time, so Alive does not have to wait for them. The frame times are the same as in v6, for about 24 MB of extra memory on a phone.

## What's new in v6 (23 Dec 2026): it turns, it glitters, it talks

- **A real turn:** the loose fox grows a second coat in three dimensions, painted from 13 sides for the body and 25 for the head. It can walk toward you or away from you, look round, and chase its own tail.
- **A mind of its own:** sixteen things to do (sit, lie, nap, listen, sniff, shake, stretch, bow, scratch, wash, dig, snap at snowflakes, call, sneeze and more), five gaits from stalking to bounding, and never the same thing twice in a row. Snow settles on its back and flies off when it shakes.
- **Glitter:** a band of light runs over the fox as it comes loose, and glitter comes off the coat where it passes. With "reduce motion" switched on it is a calm shimmer.
- **Sounds:** yips, chirps, sniffs, yawns, a sneeze, snoring, paws in the snow and a chime for the reveal, 32 in all. They are made on the spot with the Web Audio API, so there are no recordings, and every fox has a voice of its own. The button in the corner or the M key switches them off, and the choice is remembered.
- **Lighter:** p5.js made way for a page of code, and the coat is worked out faster. Every seed still gives exactly the same fox, strand for strand; a test checks that.

## What's new in v5 (23 Dec 2026): one scene, three poses, and Alive

- **One scene:** the picture fills the window and shows the same fox pouncing, walking and asleep, with the controls floating over the sky. The seed fixes the animal first (coat, build, ears, tail, direction); the pose then decides what it does. A seed still gives the same sleeping fox as in v4.
- **Alive:** the middle fox is lifted out, leaving its outline in the snow, and the other two fade away. It then walks, sits and looks around by itself. Click or tap the snow and it hunts there: it listens, crouches, leaps and dives in nose first. The vole always gets away. "Back to art" or Escape restores the picture.
- **A real gait:** each leg has three fur-covered bones, solved every frame so the paws stay planted. The hind foot steps into the print of the forefoot, as a real fox does.
- **Small screens:** the foxes stand above each other and the sliders open from a button, so everything fits one screen.

## What changed in v4 (30 Nov 2026): mobile polish

Full-height layout uses `100dvh`, the home-bar safe area gets padding below 600px, and on touch screens buttons are 44px, the seed input 16px and the colour pickers 44x44.

## What's new in v3 (23 Nov 2026)

- The seed lives in the URL: `?seed=N` opens that fox, and Prev / Next / Random update the address.
- Colour pickers redraw while you drag, not only when the picker closes.
- "Reset sliders" puts sliders and colours back but keeps the current seed.
- Contrast: grey text and the white button labels now reach WCAG AA (4.5:1); colour pickers got a keyboard focus ring.
- The canvas has an accessible name with the current seed; a clear message appears if p5.js cannot load.
- On a phone, drawing pauses while the fox is scrolled out of view, to save battery.
- A small smoke test suite (10 tests) and 13 screen-format tests.

## Run locally

```bash
python -m http.server --directory site
```

## Tests

**Screen formats (16 Dec 2026, 13 tests in `tests/smoke.test.mjs`, helpers in `tests/formats.mjs`):** The fox and its controls opens on the most used phones (Galaxy S24, iPhone SE, iPhone 15, Pixel 7, iPhone 15 Pro Max), tablets (iPad Mini, iPad upright and sideways) and desktop screens (1366×768 laptop, Full HD at 125% scaling, MacBook Air, Full HD, QHD). Screen by screen from top to bottom, each test checks that nothing scrolls sideways, no heading, button, link or form field is cut off at the edge, and on touch screens every button and field meets the WCAG 2.2 target size (24 px, or far enough from its neighbours). All 13 passed on the first run.

GitHub Actions (`.github/workflows/tests.yml`) runs the smoke tests on every push.

39 tests in `tests/` (24 smoke tests, two axe accessibility scans and 13 screen formats), using Node's built-in test runner with Playwright's Chromium:

```bash
node --test tests/                                                  # serves ./site itself
BASE_URL=https://liefvosje.julietous.workers.dev node --test tests/ # against the live site
```

The test file loads `@playwright/test` from a sibling app's install; with Playwright installed locally (`npm i -D @playwright/test`) change the `createRequire` line to a plain import.

## Deployment

Static assets on Cloudflare Workers: `npx wrangler deploy` (only `site/` is published).
