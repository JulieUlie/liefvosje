// Small smoke suite for Liefvosje: Node's built-in test runner driving Playwright's Chromium.
// Playwright comes from apps/applytrack (no node_modules here). Run from apps/liefvosje:
//   node --test tests/                      (serves ./site on a free local port)
//   BASE_URL=https://liefvosje.julietous.workers.dev node --test tests/
// p5.js loads from cdnjs, so the tests need a network connection; Google Fonts are blocked to keep them fast.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize, extname } from 'node:path';
import { FORMATS, fitProblems } from './formats.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '../../applytrack/package.json'));
const { chromium } = require('@playwright/test');

const TYPES = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
let server, browser, base = process.env.BASE_URL;

before(async () => {
    if (!base) {
        const root = join(here, '../site');
        server = createServer(async (req, res) => {
            const path = new URL(req.url, 'http://x').pathname;
            const file = normalize(join(root, path === '/' ? 'index.html' : path));
            if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
            try { res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(await readFile(file)); }
            catch { res.writeHead(404).end(); }
        });
        await new Promise(r => server.listen(0, '127.0.0.1', r));
        base = `http://127.0.0.1:${server.address().port}`;
    }
    base = base.replace(/\/$/, '');
    browser = await chromium.launch();
});

after(async () => {
    await browser?.close();
    server?.close();
});

// Opens a page and waits until p5 has built the first fox
async function open(path = '/', { width = 1280, height = 900, blockP5 = false } = {}) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    if (blockP5) await page.route(/p5(\.min)?\.js/, r => r.abort());
    await page.goto(base + path);
    if (!blockP5) await page.waitForFunction(() => typeof fox !== 'undefined' && fox && document.querySelector('#canvas-container canvas'));
    return { page, context, errors };
}

const realErrors = errors => errors.filter(e => !/Failed to load resource/.test(e));

test('loads without errors and draws the fox', async () => {
    const { page, context, errors } = await open();
    assert.equal(await page.locator('.loading').isHidden(), true);
    const size = await page.locator('#canvas-container canvas').evaluate(c => [c.width, c.height]);
    assert.ok(Math.abs(size[0] - 1280) <= 2 && Math.abs(size[1] - 900) <= 2, `canvas ${size} fills the window`);
    await page.waitForTimeout(500);
    assert.deepEqual(realErrors(errors), []);
    await context.close();
});

test('first visit keeps a clean address', async () => {
    const { page, context } = await open();
    assert.equal(new URL(page.url()).search, '');
    assert.equal(await page.inputValue('#seed-input'), '12345');
    await context.close();
});

test('?seed= opens that fox and names it for screen readers', async () => {
    const { page, context } = await open('/?seed=777');
    assert.equal(await page.inputValue('#seed-input'), '777');
    assert.equal(await page.evaluate(() => params.seed), 777);
    assert.match(await page.getAttribute('#canvas-container', 'aria-label'), /seed 777$/);
    assert.equal(await page.getAttribute('#canvas-container', 'role'), 'img');
    await context.close();
});

test('an invalid ?seed= falls back to the default fox', async () => {
    const { page, context } = await open('/?seed=abc');
    assert.equal(await page.evaluate(() => params.seed), 12345);
    await context.close();
});

test('Next and Random write the seed into the address', async () => {
    const { page, context } = await open();
    await page.getByRole('button', { name: 'Next →' }).click();
    assert.equal(new URL(page.url()).searchParams.get('seed'), '12346');
    await page.getByRole('button', { name: '↻ Random' }).click();
    const seed = await page.inputValue('#seed-input');
    assert.equal(new URL(page.url()).searchParams.get('seed'), seed);
    await context.close();
});

test('Reset sliders restores the defaults but keeps the seed', async () => {
    const { page, context } = await open('/?seed=4242');
    await page.locator('#furDensity').fill('20000');
    await page.locator('#color1').evaluate(el => { el.value = '#336699'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    assert.equal(await page.textContent('#furDensity-value'), '20000');
    await page.getByRole('button', { name: 'Reset sliders' }).click();
    assert.equal(await page.inputValue('#furDensity'), '14000');
    assert.equal(await page.inputValue('#color1'), '#d4581f');
    assert.equal(await page.evaluate(() => params.seed), 4242);
    await context.close();
});

test('colour pickers update while dragging (input event), not only on close', async () => {
    const { page, context } = await open();
    await page.locator('#color2').evaluate(el => { el.value = '#ffeecc'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    assert.equal(await page.evaluate(() => params.colorPalette[1]), '#ffeecc');
    await context.close();
});

test('text and button labels reach 4.5:1 contrast', async () => {
    const { page, context } = await open();
    const ratios = await page.evaluate(() => {
        const lum = c => { const [r, g, b] = c.match(/\d+/g).slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
        const out = {};
        out.subtitle = ratio(getComputedStyle(document.querySelector('.hint')).color, 'rgb(255,255,255)');
        out.value = ratio(getComputedStyle(document.querySelector('.value-display')).color, 'rgb(255,255,255)');
        for (const b of document.querySelectorAll('.button')) { const s = getComputedStyle(b); out[b.textContent.trim()] = ratio(s.color, s.backgroundColor); }
        return out;
    });
    for (const [name, r] of Object.entries(ratios)) assert.ok(r >= 4.5, `${name}: ${r.toFixed(2)}:1`);
    await context.close();
});

test('phone: everything fits one screen and the sliders open on request', async () => {
    const { page, context } = await open('/', { width: 375, height: 812 });
    assert.deepEqual(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]), [375, 812]);
    assert.equal(await page.locator('#furDensity').isVisible(), false);
    await page.getByRole('button', { name: 'Sliders', exact: true }).click();
    assert.equal(await page.locator('#furDensity').isVisible(), true);
    assert.equal(await page.getAttribute('#toggle-controls', 'aria-expanded'), 'true');
    await context.close();
});

test('shows a clear message when p5.js cannot load', async () => {
    const { page, context } = await open('/', { blockP5: true });
    await page.waitForFunction(() => /did not load/.test(document.querySelector('.loading').textContent));
    await context.close();
});

// moves the loose fox on by hand until f(alive) is true, so nothing depends on the speed of the machine
const advance = (page, f) => page.evaluate(src => { const done = eval(src); noLoop(); for (let n = 0; n < 4000 && alive && !done(alive); n++) if (updateAlive(alive, 1 / 60)) endAlive(); redraw(); return alive && alive.mode; }, f);

test('one scene holds the same fox three times, clear of the controls', async () => {
    for (const size of [{ width: 1366, height: 641 }, { width: 1920, height: 953 }, { width: 393, height: 659 }, { width: 810, height: 1080 }]) {
        const { page, context } = await open('/?seed=4242', size);
        const r = await page.evaluate(() => ({
            poses: actors.map(a => a.F.pose),
            looks: new Set(actors.map(a => JSON.stringify([a.F.pal, a.F.flip, a.F.S]))).size,
            // the tail tip of the leaping fox is the highest point of the three
            tail: (() => { const f = foxes.pouncing, m = f.rig.mTail[3], p = mApply(m, f.tailRoot[0] + f.tailLen, f.tailRoot[1]); return toScene(actors[0], ...p)[1] / VH * innerHeight; })(),
            panel: document.getElementById('panel').getBoundingClientRect().bottom,
            inside: actors.every(a => a.x > 0 && a.x < VW && a.y < VH)
        }));
        assert.deepEqual(r.poses, ['pouncing', 'walking', 'sleeping']);
        assert.equal(r.looks, 1);
        assert.ok(r.inside);
        assert.ok(r.tail > r.panel, `${size.width}: tail at ${r.tail.toFixed(0)}, controls end at ${r.panel.toFixed(0)}`);
        await context.close();
    }
});

test('Alive: the middle fox comes loose, the others go, a click makes it hunt, Escape puts everything back', async () => {
    const { page, context, errors } = await open('/?seed=777');
    await page.getByRole('button', { name: 'Alive' }).click();              // pressed while the coat still grows: it waits
    await page.waitForFunction(() => alive);
    assert.equal(await page.textContent('#alive-button'), 'Back to art');
    assert.match(await page.getAttribute('#canvas-container', 'aria-label'), /loose.*seed 777$/);
    assert.equal(await advance(page, 'a => a.mode === "idle"'), 'idle');
    assert.equal(await page.evaluate(() => alive.fade), 0);
    await page.mouse.click(300, 800);
    assert.ok(await page.evaluate(() => alive.prey || alive.mode === 'pounce'));
    assert.equal(await advance(page, 'a => a.mode === "pounce" && a.R.t > POUNCE.entry + 0.3'), 'pounce');
    const nose = await page.evaluate(() => (alive.X - alive.dir * alive.reach * alive.k) / VW * innerWidth);
    assert.ok(Math.abs(nose - 300) < 40, `dives at ${nose.toFixed(0)} for a click at 300`);
    await page.keyboard.press('Escape');
    assert.equal(await advance(page, 'a => false'), null);
    assert.equal(await page.textContent('#alive-button'), 'Alive');
    assert.equal(await page.evaluate(() => toScene(actors[1], fox.at.x, 0)[0] > 0 && fox.ground > 0), true);
    assert.deepEqual(realErrors(errors), []);
    await context.close();
});

test('a new seed while the fox is loose brings back a whole picture', async () => {
    const { page, context } = await open('/');
    await page.evaluate(() => { growFrame = GROW_FRAMES; growStep(1); startAlive(); });
    await page.getByRole('button', { name: 'Next →' }).click();
    await page.waitForFunction(() => !alive && actors.length === 3 && params.seed === 12346);
    assert.equal(await page.evaluate(() => document.body.classList.contains('is-alive')), false);
    await context.close();
});

test('the paws stay put on the snow and the leap has no jumps', async () => {
    const { page, context } = await open('/');
    const r = await page.evaluate(() => {
        growFrame = GROW_FRAMES; growStep(1); startAlive(); noLoop();
        const A = alive, sole = () => mApply(A.R.rig.mLegs.hindNear[2], RX, RY + LEGS.hind.len[2] * A.R.K);
        while (A.mode !== 'idle') updateAlive(A, 1 / 60);
        goTo(A, A.X > VW / 2 ? 0 : VW, A.Y);
        let slide = 0, jump = 0, prev = null;
        while (A.mode === 'walk') {
            updateAlive(A, 1 / 60);
            const c = A.gait, now = c - Math.floor(c) < WALK.stance && A.blend === 1 && A.mode === 'walk' ? { n: Math.floor(c), x: A.X + A.dir * sole()[0] * A.k / A.R.K } : null;
            if (now && prev && prev.n === now.n) slide = Math.max(slide, Math.abs(now.x - prev.x));
            prev = now;
        }
        hunt(VW / 2, A.Y);
        let last = null;
        for (let i = 0; i < 1500 && !(A.mode === 'idle' && A.t > 0.5 && last && i > 60); i++) {
            updateAlive(A, 1 / 60);
            const at = [A.X + A.dir * A.pose.x * A.k / A.R.K, A.Y + A.pose.y * A.k / A.R.K];
            if (last) jump = Math.max(jump, Math.hypot(at[0] - last[0], at[1] - last[1]) / A.k);
            last = at;
        }
        return { slide, jump };
    });
    assert.ok(r.slide < 1, `paw slides ${r.slide.toFixed(2)} units per frame`);
    assert.ok(r.jump < 0.13, `body jumps ${r.jump.toFixed(2)} body lengths in one frame`);
    await context.close();
});

// Screen formats: the most used phones, tablets and desktop screens (tests/formats.mjs). The fox is drawn, the
// controls fit the screen and can be tapped, and nothing scrolls sideways.
for (const f of FORMATS) {
    test(`fits the screen: ${f.name}`, async () => {
        const context = await browser.newContext(f.use);
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
        await page.goto(base + '/');
        await page.waitForFunction(() => typeof fox !== 'undefined' && fox && document.querySelector('#canvas-container canvas'));
        const box = await page.locator('#canvas-container').boundingBox();
        assert.ok(box.width > 100 && box.x >= 0 && box.x + box.width <= f.use.viewport.width + 1, `fox drawing ${JSON.stringify(box)}`);
        assert.deepEqual(await fitProblems(page, f.touch), []);
        assert.deepEqual(errors, []);
        await context.close();
    });
}
