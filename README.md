# Liefvosje

A red fox curled asleep in falling snow. Its coat is grown strand by strand from a spiral flow field, and every seed gives a different fox.

**Live:** https://liefvosje.julietous.workers.dev

## How it works

- **Fur as a flow field:** each strand follows a direction field shaped by the body. It spirals around the torso, runs along and fans out from the tail, and radiates from the nose. Noise at two scales groups strands into clumps, so the coat reads as fur rather than hatching.
- **Volume without 3D:** signed distance fields describe the body. They supply pseudo-normals for warm and cold lighting, contact shadows and a rim light.
- **A living scene:** the coat grows in layer by layer. After that the fox breathes, an ear twitches, snow settles on its back, and footprints lead into the scene.
- **Seeded:** the seed decides the proportions, curl direction, coat colour, tail wrap and track route. The same seed always gives the same fox.

It is a single HTML page with vanilla JavaScript on a [p5.js](https://p5js.org/) canvas (loaded from cdnjs), with Poppins and Lora from Google Fonts. There is no build step.

**Share a fox:** the seed is kept in the address (`?seed=777`), so every fox can be bookmarked or sent on.

## Performance (22 Dec 2026)

p5.js loads without holding up the page (`defer`), so the text and controls appear first.

## Structure

```
site/index.html   The whole piece: page, controls and the p5.js sketch
tests/            Smoke tests (Node test runner + Playwright Chromium)
wrangler.jsonc    Cloudflare Workers config (publishes site/ only)
```

## Why it is built this way

- **One HTML file:** a generative artwork is a single sketch. Keeping it in one file makes it easy to read, share and host, with nothing to build.
- **Seeded randomness:** every random choice comes from the seed, so a fox you like can be reproduced exactly, bookmarked and tested.
- **Distance fields instead of 3D:** they give the body volume and lighting with simple 2D maths, so the drawing stays light enough for a phone.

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

23 tests in `tests/` (10 smoke tests and 13 screen formats), using Node's built-in test runner with Playwright's Chromium (they need a network connection for p5.js):

```bash
node --test tests/                                                  # serves ./site itself
BASE_URL=https://liefvosje.julietous.workers.dev node --test tests/ # against the live site
```

The test file loads `@playwright/test` from a sibling app's install; with Playwright installed locally (`npm i -D @playwright/test`) change the `createRequire` line to a plain import.

## Deployment

Static assets on Cloudflare Workers: `npx wrangler deploy` (only `site/` is published).
