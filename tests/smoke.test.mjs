// Small smoke suite for Liefvosje: Node's built-in test runner driving Playwright's Chromium.
// Playwright comes from apps/applytrack (no node_modules here). Run from apps/liefvosje:
//   node --test tests/                      (serves ./site on a free local port)
//   BASE_URL=https://liefvosje.julietous.workers.dev node --test tests/
// The page needs nothing from elsewhere but Google Fonts, and those are blocked here to keep the tests fast.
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
const { default: AxeBuilder } = require('@axe-core/playwright');

const TYPES = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png' };
let server, browser, base = process.env.BASE_URL;

before(async () => {
    if (!base) {
        const root = join(here, '../site');
        server = createServer(async (req, res) => {
            const path = new URL(req.url, 'http://x').pathname;
            const file = normalize(join(root, path === '/' ? 'index.html' : path));
            if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
            try { const body = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body); }
            catch { res.writeHead(404, { 'content-type': TYPES['.html'] }).end(await readFile(join(root, '404.html'))); }     // as Cloudflare does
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

// Opens a page and waits until it has built the first fox
async function open(path = '/', { width = 1280, height = 900 } = {}) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.goto(base + path);
    await page.waitForFunction(() => typeof fox !== 'undefined' && fox && document.querySelector('#canvas-container canvas'));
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

test('needs no script from anywhere else, and a seed still gives the fox it always gave', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 789 } }), page = await context.newPage(), hosts = new Set();
    page.on('request', q => hosts.add(new URL(q.url()).host));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.goto(base + '/?seed=777');
    await page.waitForFunction(() => fox);
    assert.deepEqual([...hosts].filter(x => x !== new URL(base).host && !/^fonts\./.test(x)), []);
    // every strand of the coat, added up; this number was the same in v5, which still used p5.js
    const sum = await page.evaluate(() => {
        noLoop(); let h = 0; const add = v => { h = Math.imul(h ^ (v * 1000 | 0), 16777619) >>> 0; };
        for (const k in foxes) for (const L of foxes[k].layers) for (const o of L.ops) if (o.p) { for (const v of o.p) add(v); add(o.w); }
        return h;
    });
    assert.equal(sum, 2390208665);
    await context.close();
});

test('the winter coat belongs to the seed too: built twice, every layer is the same to the pixel', async () => {
    const { page, context, errors } = await open('/?seed=777');
    const [one, two, other] = await page.evaluate(() => {
        noLoop();
        const print = () => { growStep(1); return Object.values(foxes).flatMap(F => F.layers.map(L => { const d = L.ctx.getImageData(0, 0, L.cv.width, L.cv.height).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = Math.imul(h ^ (d[i] << 16 | d[i + 1] << 8 | d[i + 2]) ^ d[i + 3] << 24, 16777619) >>> 0; return h; })); };
        initializeSystem(); const a = print(); initializeSystem(); const b = print(); params.seed = 778; initializeSystem(); return [a, b, print()];
    });
    assert.deepEqual(two, one);
    assert.ok(other.every((h, i) => h !== one[i]), 'another seed is another fox');
    assert.deepEqual(realErrors(errors), []);
    await context.close();
});

// moves the loose fox on by hand until f(alive) is true, so nothing depends on the speed of the machine
const advance = (page, f) => page.evaluate(src => { const done = eval(src); noLoop(); for (let n = 0; n < 9000 && alive && !done(alive); n++) if (updateAlive(alive, 1 / 60)) endAlive(); redraw(); return alive && alive.mode; }, f);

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
        while (A.mode === 'turn') updateAlive(A, 1 / 60);      // it first turns round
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
            const at = [A.X + Math.cos(A.yaw) * A.pose.x * A.k / A.R.K, A.Y + A.pose.y * A.k / A.R.K];
            if (last) jump = Math.max(jump, Math.hypot(at[0] - last[0], at[1] - last[1]) / A.k);
            last = at;
        }
        return { slide, jump };
    });
    assert.ok(r.slide < 1, `paw slides ${r.slide.toFixed(2)} units per frame`);
    assert.ok(r.jump < 0.13, `body jumps ${r.jump.toFixed(2)} body lengths in one frame`);
    await context.close();
});

test('it really turns: the coat is painted from every side and the turn is even', async () => {
    const { page, context, errors } = await open('/?seed=4242');
    const r = await page.evaluate(() => {
        noLoop(); growFrame = GROW_FRAMES; growStep(1); while (!stepSolid(50)); startAlive();
        const A = alive; while (A.mode !== 'idle') updateAlive(A, 1 / 60);
        const from = A.yaw; let most = 0, was = A.yaw, front = 0; turn(A, A.yaw + Math.PI, () => setMode(A, 'idle'));
        for (let i = 0; i < 400 && A.mode === 'turn'; i++) { updateAlive(A, 1 / 60); most = Math.max(most, Math.abs(A.yaw - was)); was = A.yaw; front = Math.max(front, Math.abs(Math.sin(A.yaw))); if (i % 4 === 0) redraw(); }
        return { ready: fox.solid.ready, views: Object.values(fox.solid.frames).map(l => [l.length, l.every((v, i) => !i || v.yaw > l[i - 1].yaw)]), turned: Math.abs(A.yaw - from), most, front };
    });
    assert.ok(r.ready);
    assert.deepEqual(r.views, [[49, true], [49, true], [97, true], [49, true], [97, true], [97, true]], 'every angle painted once, in order');
    assert.ok(Math.abs(r.turned - Math.PI) < 0.2, `turned ${r.turned.toFixed(2)}`);
    assert.ok(r.front > 0.95, 'passes nose-on or tail-on');
    assert.ok(r.most < 0.25, `${r.most.toFixed(2)} rad in one frame`);
    assert.deepEqual(realErrors(errors), []);
    await context.close();
});

test('left alone it does all sorts of things, never the same twice in a row, and stays in the picture', async () => {
    const { page, context, errors } = await open('/?seed=777');
    const r = await page.evaluate(() => {
        noLoop(); growFrame = GROW_FRAMES; growStep(1); while (!stepSolid(50)); startAlive();
        const A = alive, seen = new Set(), said = new Set(); let twice = 0, out = 0, last = null, bad = 0;
        cry = (a, n) => { said.add(n); if (!SOUNDS[n]) bad++; };
        for (let i = 0; i < 60 * 900; i++) {
            clock += 1 / 60; updateAlive(A, 1 / 60); spray.length = Math.min(spray.length, 40); glitter.length = Math.min(glitter.length, 40);
            if (i % 40 === 0) drawAlive(drawingContext, A, 0);
            const now = A.mode === 'idle' ? A.act : A.mode === 'walk' ? Object.keys(GAITS).find(k => GAITS[k] === A.gaitKind) : A.mode;
            if (A.mode === 'idle' && A.act !== 'stand' && A.t < 1 / 60 && last === A.act) twice++;
            if (A.mode === 'pounce') last = null;                  // after a dive it always shakes itself dry
            if (A.mode === 'idle' && A.act !== 'stand') last = A.act;
            seen.add(now); if (!(A.X > 0 && A.X < VW && A.Y > 0 && A.Y < VH + 1 && isFinite(A.pose.y + A.hy + A.yaw))) out++;
        }
        return { seen: [...seen], said: [...said], twice, out, bad, acts: Object.keys(ACTS).length, sounds: Object.keys(SOUNDS).length };
    });
    assert.ok(r.seen.length >= 16, `only ${r.seen}`);
    assert.ok(r.said.length >= 20, `only heard ${r.said}`);
    assert.deepEqual([r.twice, r.out, r.bad], [0, 0, 0]);
    assert.deepEqual(realErrors(errors), []);
    await context.close();
});

test('it comes loose in a shower of glitter, a calm one for who asked for less motion', async () => {
    const count = [];
    for (const reducedMotion of ['no-preference', 'reduce']) {
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion }), page = await context.newPage();
        await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
        await page.goto(base + '/'); await page.waitForFunction(() => fox);
        count.push(await page.evaluate(() => {
            noLoop(); growFrame = GROW_FRAMES; growStep(1); startAlive(); deltaTime = 1000 / 60;
            let most = 0; while (alive.mode === 'peel' || alive.t < 0.05) { redraw(); most = Math.max(most, glitter.length); }
            deltaTime = 50; for (let i = 0; i < 20 * 4; i++) { redraw(); if (alive.mode === 'idle') glitter = glitter.filter(g => clock - g.born < g.life); }
            return [most, glitter.length];
        }));
        await context.close();
    }
    assert.ok(count[0][0] > 100, `${count[0][0]} glints`);
    assert.ok(count[1][0] > 5 && count[1][0] < count[0][0] / 2, `calm: ${count[1][0]}`);
    assert.deepEqual([count[0][1], count[1][1]], [0, 0], 'the glitter is gone after a few seconds');
});

test('sound: every one can be heard and none is too loud, and it can be switched off', async () => {
    const { page, context, errors } = await open('/?seed=777');
    const loud = await page.evaluate(async () => {
        const out = {};
        await Promise.all(Object.keys(SOUNDS).map(async n => {
            const o = new OfflineAudioContext(2, 48000 * 2.4, 48000), A = makeAudio(o), to = o.createGain(); to.gain.value = LEVEL[n]; to.connect(A.out);
            SOUNDS[n]({ audio: A, to, voice: 1.05, last: 0 }, 0.02);
            const d = (await o.startRendering()).getChannelData(0); let peak = 0, level = 0;
            for (let i = 0; i < d.length; i += 1200) { let q = 0; for (let j = i; j < Math.min(d.length, i + 2400); j++) { q += d[j] * d[j]; peak = Math.max(peak, Math.abs(d[j])); } level = Math.max(level, q / 2400); }
            out[n] = [10 * Math.log10(level), peak];
        }));
        return out;
    });
    assert.ok(Object.keys(loud).length >= 30);
    for (const [n, [db, peak]] of Object.entries(loud)) assert.ok(db > -44 && db < -14 && peak < 0.95, `${n}: ${db.toFixed(0)} dB, peak ${peak.toFixed(2)}`);
    const button = page.locator('#sound-button');
    assert.equal(await button.isVisible(), false);
    await page.evaluate(() => { growFrame = GROW_FRAMES; growStep(1); });
    await page.getByRole('button', { name: 'Alive' }).click();
    await page.waitForFunction(() => alive && audio && audio.ctx.state === 'running');
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'), 'false');
    await page.waitForFunction(() => audio.ctx.state === 'suspended');
    await page.reload(); await page.waitForFunction(() => fox);
    assert.equal(await page.evaluate(() => soundOn), false);                 // remembered
    assert.deepEqual(realErrors(errors), []);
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

// a loose fox standing still, with time in our own hands and every sound written down instead of played
const looseFox = `
    noLoop(); growFrame = GROW_FRAMES; growStep(1); while (!(fox.solid && fox.solid.ready)) stepSolid(50); startAlive();
    const A = alive, heard = [], dt = 1 / 60, tick = () => { clock += dt; updateAlive(A, dt); };
    cry = (a, name, wait) => heard.push([clock + (wait || 0), name]);
    while (A.mode !== 'idle') tick(); redraw(); A.idleFor = 1e9; for (let i = 0; i < 60; i++) tick();
    const stay = () => { act(A, 'stand'); A.idleFor = 1e9; };
`;

test('every paw that comes down is heard at that moment, and nothing else sounds like a paw', async () => {
    const { page, context, errors } = await open('/?seed=4242');
    const r = await page.evaluate(`(() => { ${looseFox}
        const out = {}, ids = ['foreNear', 'foreFar', 'hindNear', 'hindFar'];
        const height = (id, i) => { const q = mApply(A.R.rig.mLegs[id][2], RX, RY + LEGS[id.slice(0, 4)].len[2] * A.R.K); return ((i % 2 ? -11 : 5) * Math.cos(foldYaw(A.yaw)[0]) ** 2 - q[1]) / A.R.K; };
        const jobs = { walk: () => goTo(A, A.X + (A.X > VW / 2 ? -400 : 400), A.Y, false, 'walk'), trot: () => goTo(A, A.X + (A.X > VW / 2 ? -400 : 400), A.Y, false, 'trot'), bound: () => goTo(A, A.X + (A.X > VW / 2 ? -500 : 500), A.Y, false, 'bound'), turn: () => turn(A, A.yaw + Math.PI, () => { A.dir = -A.dir; setMode(A, 'idle'); A.act = 'stand'; A.idleFor = 1e9; }) };
        for (const name in jobs) {
            A.plan = Array.from({ length: 9 }, () => stay); heard.length = 0; const touch = [], up = [0, 0, 0, 0]; jobs[name]();
            for (let i = 0; i < 300; i++) { tick(); ids.map(height).forEach((h, k) => { if (h > 0.034) up[k] = 1; else if (up[k] && h < 0.012) { up[k] = 0; touch.push(clock); } }); }
            const paws = heard.filter(h => ['step', 'trot', 'gallop', 'land'].includes(h[1])).map(h => h[0]), far = (a, b) => Math.max(...a.map(t => Math.min(...b.map(u => Math.abs(t - u)))));
            out[name] = { touches: touch.length, sounds: paws.length, unheard: far(touch, paws), loose: far(paws, touch) };
        }
        return out; })()`);
    for (const [name, v] of Object.entries(r)) {
        assert.ok(v.touches >= 4 && v.sounds >= 4, `${name}: ${JSON.stringify(v)}`);
        assert.ok(v.unheard < 0.051, `${name}: a paw came down ${v.unheard.toFixed(3)} s from its sound`);
        assert.ok(v.loose < 0.09, `${name}: a paw sound ${v.loose.toFixed(3)} s from any paw`);
    }
    assert.deepEqual(realErrors(errors), []);
    await context.close();
});

test('a hunt succeeds as often as a real one, 73% to the north-east and 60% the other way, which it throws up and eats', async () => {
    const { page, context, errors } = await open('/?seed=4242');
    const r = await page.evaluate(`(() => { ${looseFox}
        const N = 4000, rate = side => { let n = 0; for (let i = 0; i < N; i++) { A.reach = 1.6; A.prey = side; startPounce(A); n += A.R.caught; } return n / N; }, east = rate(-1), west = rate(1);
        const run = hit => { A.mode = 'idle'; A.reach = 1.6; A.prey = A.dir; startPounce(A); A.R.caught = hit; const seen = { carried: 0, acts: new Set() }; for (let i = 0; i < 900 && !(seen.acts.size && A.act !== 'feast' && A.mode === 'idle'); i++) { tick(); if (carries(A)) { seen.carried += dt; if (i % 6 === 0) redraw(); } if (A.mode === 'idle' && A.act) seen.acts.add(A.act); } return { carried: seen.carried, feast: seen.acts.has('feast') }; };
        return { east, west, hit: run(true), miss: run(false), random: NAMES.includes('feast') }; })()`);
    assert.ok(Math.abs(r.east - 0.73) < 0.04 && Math.abs(r.west - 0.6) < 0.04, `caught ${r.east} and ${r.west}`);
    assert.ok(r.hit.feast && r.hit.carried > 2, JSON.stringify(r.hit));
    assert.ok(!r.miss.feast && r.miss.carried === 0, JSON.stringify(r.miss));
    assert.equal(r.random, false);
    assert.deepEqual(realErrors(errors), []);
    await context.close();
});

test('an open mouth is one jaw that hangs from the snout, and the tail bends in depth', async () => {
    const { page, context, errors } = await open('/?seed=4242');
    const r = await page.evaluate(`(() => { ${looseFox}
        // number of separate pieces the head is drawn in, side-on and turned, with the mouth wide open
        const cv = document.createElement('canvas'); cv.width = cv.height = 500; const x = cv.getContext('2d', { willReadFrequently: true });
        const pieces = yaw => { A.yaw = yaw; A.hy = 0; A.pose.jaw = 0.85; A.wHead = A.wBody = 1; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 500, 500); x.translate(330, 420); x.scale(0.45, 0.45); drawFoxInRound(A.R, x, A, 0);
            const d = x.getImageData(0, 0, 500, 500).data, seen = new Uint8Array(250000); let n = 0;
            for (let i = 0; i < 250000; i++) { if (seen[i] || d[i * 4 + 3] < 128) continue; let size = 0; const todo = [i]; seen[i] = 1; while (todo.length) { const p = todo.pop(); size++; for (const q of [p - 1, p + 1, p - 500, p + 500]) if (q >= 0 && q < 250000 && !seen[q] && d[q * 4 + 3] >= 128) { seen[q] = 1; todo.push(q); } } if (size > 25) n++; }
            return n; };
        const heads = [0, 0.2, 0.4, 0.9, 1.5, -0.4].map(pieces); A.yaw = profile(A.dir);
        const curl = {}; for (const name of ['sit', 'nap', 'stand']) { setMode(A, 'idle'); A.act = name; A.idleFor = 1e9; A.q = [0.2, 0.2, 0.2, 0.2]; let lo = 9, hi = -9; for (let i = 0; i < 420; i++) { tick(); if (i > 150) { lo = Math.min(lo, A.curl); hi = Math.max(hi, A.curl); } } curl[name] = [lo, hi]; }
        return { heads, curl, near: -foldYaw(A.yaw)[1] }; })()`);
    assert.deepEqual(r.heads, [1, 1, 1, 1, 1, 1], 'nothing hangs loose');
    for (const name of ['sit', 'nap']) assert.ok(Math.min(...r.curl[name].map(v => v * r.near)) > 1.2, `${name}: ${r.curl[name]}`);
    assert.ok(r.curl.stand[0] < -0.4 && r.curl.stand[1] > 0.4, `stand: ${r.curl.stand}`);
    assert.deepEqual(realErrors(errors), []);
    await context.close();
});

test('no WCAG A/AA problems (axe)', async () => {
    const { page, context } = await open();
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    assert.deepEqual(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ') + ' ' + (n.any[0]?.message ?? '')).join(' | ')}`), []);
    await context.close();
});

test('axe finds nothing, best practices included, on a desktop, on a phone and with the sliders open', async () => {
    for (const [size, sliders] of [[{ width: 1440, height: 900 }, false], [{ width: 390, height: 844 }, false], [{ width: 390, height: 844 }, true]]) {
        const { page, context } = await open('/', size);
        if (sliders) await page.locator('#toggle-controls').click();
        const { violations } = await new AxeBuilder({ page }).analyze();
        assert.deepEqual(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`), []);
        assert.equal(await page.getByRole('main').locator('h1').count(), 1);
        await context.close();
    }
});

test('More apps sits in the panel, clear of the buttons, and the text of the controls is 14px or more', async () => {
    for (const size of [{ width: 1440, height: 900 }, { width: 900, height: 700 }, { width: 390, height: 844 }]) {
        const { page, context } = await open('/', size);
        const more = page.getByRole('link', { name: 'More apps' });
        if (size.width < 900) { assert.equal(await more.isVisible(), false); await page.locator('#toggle-controls').click(); }
        assert.equal(await more.getAttribute('href'), 'https://apps.julietous.workers.dev/');
        const r = await page.evaluate(() => {
            const box = document.querySelector('.more').getBoundingClientRect(), panel = document.getElementById('panel').getBoundingClientRect();
            const hit = [...document.querySelectorAll('#panel button, #panel input, #panel label')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.left < box.right && b.right > box.left && b.top < box.bottom && b.bottom > box.top; });
            return { height: box.height, inside: box.right <= panel.right && box.bottom <= panel.bottom, hit: hit.map(e => e.id || e.textContent), small: [...document.querySelectorAll('.control-group label, .value-display, .color-group, .hint, .button, .more')].map(e => parseFloat(getComputedStyle(e).fontSize)).filter(v => v < 14) };
        });
        assert.ok(r.height >= 24, `${r.height}px high`);
        assert.ok(r.inside);
        assert.deepEqual(r.hit, []);
        assert.deepEqual(r.small, []);
        await context.close();
    }
});

test('head tags, icons, the 404 page and the headers for Cloudflare are in place', async () => {
    const context = await browser.newContext(), page = await context.newPage();
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.goto(base + '/');
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), 'https://liefvosje.julietous.workers.dev/');
    assert.match(await page.locator('meta[name=theme-color]').getAttribute('content'), /^#[0-9a-f]{6}$/);
    for (const [rel, type] of [['icon', 'image/svg+xml'], ['apple-touch-icon', 'image/png']]) {
        const r = await page.request.get(base + await page.locator(`link[rel=${rel}]`).getAttribute('href'));
        assert.equal(r.status(), 200); assert.ok(r.headers()['content-type'].includes(type));
    }
    const lost = await page.goto(base + '/no/such-page');
    assert.equal(lost.status(), 404);
    assert.equal(await page.locator('h1').textContent(), 'Page not found');
    assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex');
    assert.deepEqual((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id), []);
    await page.getByRole('link', { name: 'Back to the foxes' }).click();
    assert.match(await page.title(), /^Liefvosje: /);
    assert.match(await readFile(join(here, '../wrangler.jsonc'), 'utf8'), /"not_found_handling": "404-page"/);
    const headers = await readFile(join(here, '../site/_headers'), 'utf8');
    assert.match(headers, /X-Content-Type-Options: nosniff/);
    assert.match(headers, /Referrer-Policy: strict-origin-when-cross-origin/);
    await context.close();
});
