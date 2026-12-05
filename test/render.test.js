import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildPlan, buildReport } from '../src/index.js';
import { renderHtml, CSP } from '../src/render/html.js';
import { renderCard, featured, pinnedSteps, cardContext } from '../src/render/card.js';
import { safeImage, blankLabel } from '../src/render/photo.js';
import { renderTerminal, clean, cut } from '../src/render/terminal.js';
import { renderMarkdown } from '../src/render/markdown.js';
import { badge, badgeEndpoint } from '../src/render/badge.js';
import { textWidth, ellipsize, fitText, wrapMeasured, tilt, statusStyle } from '../src/render/theme.js';
import { fmtDate, fmtTime, fmtMs, runMeta } from '../src/render/format.js';
import { esc, escMd } from '../src/render/escape.js';

const run = JSON.parse(readFileSync(new URL('../examples/output/run/run.json', import.meta.url), 'utf8'));
const demo = () => buildReport(buildPlan(run.sources), run, { version: '0.1.0' });
const EVIL = '<script>alert(1)</script> & "quotes" \u001b[31m';
const hostile = () => {
  const plan = buildPlan([{ file: 'x<y>.feature', text: `Feature: ${EVIL}\nScenario: ${EVIL}\nGiven I am on the home page\nWhen I click "${'<img src=x onerror=alert(1)>'}"\nThen I should see "${'</style><script>x</script>'}"\n` }]);
  return buildReport(plan, null, { version: '0.1.0' });
};

test('html: strict CSP, no scripts, embedded fonts', () => {
  const h = renderHtml(demo());
  assert.ok(h.includes(`content="${CSP}"`));
  assert.ok(CSP.includes("default-src 'none'") && !CSP.includes('script-src'));
  assert.ok(!/<script/i.test(h));
  assert.ok(h.includes('font/woff2;base64'));
  assert.ok(!/https?:\/\/(?!127\.0\.0\.1)[^"' ]*\.(?:css|js|woff2?)/.test(h));
});

test('html: every hostile string is escaped', () => {
  const h = renderHtml(hostile());
  assert.ok(!h.includes('<script>alert(1)'));
  assert.ok(!h.includes('<img src=x'));
  assert.ok(!h.includes('</style><script>'));
  assert.ok(h.includes('&lt;script&gt;'));
});

test('html: evidence pack carries the board, failure evidence, step log and sign-off', () => {
  const r = demo();
  r.images = { 'screenshots/S3-05.jpg': 'data:image/jpeg;base64,AAAA' };
  const h = renderHtml(r);
  for (const s of ['Evidence board', 'Failure evidence', 'Step log', 'Criteria checks', 'Sign-off', 'Not ready for sign-off', 'Part of the PM tools family', 'github.com/yashkkapilesh/uat-runner']) assert.ok(h.includes(s), s);
  assert.equal((h.match(/class="row /g) ?? []).length, 7);
  assert.ok(h.includes('src="data:image/jpeg;base64,AAAA"'));
});

test('html: plan mode is a fillable UAT script', () => {
  const h = renderHtml(buildReport(buildPlan(run.sources), null));
  assert.ok(h.includes('UAT script'));
  assert.ok(h.includes('class="box"'));
  assert.ok(h.includes('Not run'));
});

test('photo: only data: raster images pass', () => {
  assert.equal(safeImage('data:image/png;base64,iVBORw0='), 'data:image/png;base64,iVBORw0=');
  assert.equal(safeImage('javascript:alert(1)'), '');
  assert.equal(safeImage('data:image/svg+xml;base64,PHN2Zz4='), '');
  assert.equal(safeImage('data:image/png;base64,AA" onerror="x'), '');
  assert.equal(blankLabel({ status: 'skipped', manual: false, expect: [] }), 'Skipped');
});

test('card: full-size root, full-bleed field, escaped, no scripts', () => {
  const svg = renderCard(hostile());
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"'));
  assert.ok(svg.includes('<rect width="1200" height="630" fill="#C8A27A"/>'));
  assert.ok(!/<script/i.test(svg));
  assert.ok(!svg.includes('<img src=x'));
});

test('card: features the failing scenario and pins up to the failing step', () => {
  const r = demo();
  const sc = featured(r);
  assert.equal(sc?.status, 'failed');
  const pins = pinnedSteps(/** @type {any} */ (sc), 5);
  assert.equal(pins.at(-1), sc?.failedStep);
  assert.ok(pins.length <= 5);
  assert.match(cardContext(r), /^Step 5 failed: "Promo WELCOME10 applied" was not shown\.$/);
});

test('card: headline text stays inside the card at every length', () => {
  for (const n of [5, 40, 120, 400]) {
    const r = demo();
    r.headline = 'Wide words '.repeat(n);
    const svg = renderCard(r);
    const sizes = [...svg.matchAll(/font-size="(\d+)" font-weight="800" letter-spacing="-0.015em" fill="#111111">([^<]*)</g)];
    assert.ok(sizes.length >= 1 && sizes.length <= 2);
    for (const [, size, text] of sizes) assert.ok(textWidth(text.replace(/&amp;/g, '&'), Number(size), 800) <= 760, `${n}: ${text}`);
  }
});

test('theme: ellipsize and wrap respect the width', () => {
  const t = 'A long scenario name that will not fit in a small box at all';
  const e = ellipsize(t, 120, 16, 400);
  assert.ok(e.endsWith('…'));
  assert.ok(textWidth(e, 16, 400) <= 120);
  const w = wrapMeasured(t, 150, 16, 700, 2);
  assert.equal(w.lines.length, 2);
  assert.ok(w.overflow);
  const f = fitText('Short', { maxWidth: 500, maxSize: 60, minSize: 40, maxLines: 2 });
  assert.equal(f.size, 60);
  assert.equal(tilt(7), tilt(1));
  assert.equal(statusStyle('nonsense').tag, 'NOT RUN');
});

test('terminal: fits 80 columns, no colour by default, strips control codes', () => {
  const out = renderTerminal(demo());
  for (const line of out.split('\n')) assert.ok([...line].length <= 80, line);
  assert.ok(!out.includes('\u001b['));
  assert.ok(out.includes('Not ready for sign-off'));
  assert.ok(renderTerminal(demo(), { color: true }).includes('\u001b['));
  assert.equal(clean('a\u001b[31mb'), 'a[31mb');
  assert.equal(cut('abcdef', 4), 'abc…');
  assert.ok(!renderTerminal(hostile()).includes('\u001b[31m'));
});

test('markdown: UAT script and run summary escape user text', () => {
  const md = renderMarkdown(hostile());
  assert.ok(!md.includes('<script>'));
  assert.ok(md.includes('[ ] pass [ ] fail'));
  const runMd = renderMarkdown(demo());
  assert.ok(runMd.includes('Failed: "Promo WELCOME10 applied" was not shown within 4s'));
  assert.equal(escMd('a|b*c'), 'a\\|b\\*c');
  assert.equal(esc('<a "b">'), '&lt;a &quot;b&quot;&gt;');
});

test('badge: static URL and endpoint JSON', () => {
  const b = badge({ passed: 4, scenarios: 7, passRate: 57 }, 'failed');
  assert.equal(b.url, 'https://img.shields.io/badge/UAT-4%2F7%20passed-red');
  assert.deepEqual(badgeEndpoint(b), { schemaVersion: 1, label: 'UAT', message: '4/7 passed', color: 'red' });
  assert.equal(badge({ passed: 0, scenarios: 3, passRate: 0 }, 'not-run').color, 'lightgrey');
});

test('format: dates and times come from ISO strings in UTC', () => {
  assert.equal(fmtDate('2026-12-05T14:02:40.000Z'), '5 Dec 2026');
  assert.equal(fmtTime('2026-12-05T14:02:40.000Z'), '14:02:40');
  assert.equal(fmtMs(340), '340ms');
  assert.equal(fmtMs(4120), '4.1s');
  assert.match(runMeta(demo()), /^Run on 5 Dec 2026, /);
});
