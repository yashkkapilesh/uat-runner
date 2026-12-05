import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPlan, buildReport } from '../src/index.js';
import { serve, safePath } from '../src/node/serve.js';
import { plainError } from '../src/node/runner.js';
import { loadPlaywright } from '../src/node/playwright.js';
import { buildPrompt, checkEndpoint, commentary, detectProvider } from '../src/node/llm.js';

const root = new URL('..', import.meta.url).pathname;
const app = join(root, 'examples', 'demo-app');

test('serve: path traversal is refused, including encoded forms', () => {
  assert.equal(safePath(app, '/../package.json'), null);
  assert.equal(safePath(app, '/..%2fpackage.json'), null);
  assert.equal(safePath(app, '/%2e%2e/%2e%2e/etc/passwd'), null);
  assert.equal(safePath(app, '/a\\..\\b'), null);
  assert.equal(safePath(app, '/%00'), null);
  assert.equal(safePath(app, '/%E0%A4%A'), null);
  assert.equal(safePath(app, '/app.js?x=1'), join(app, 'app.js'));
});

test('serve: serves files, falls back to index.html, rejects traversal over HTTP', async () => {
  const s = await serve(app, 0);
  try {
    const a = await fetch(`${s.url}/basket`);
    assert.equal(a.status, 200);
    assert.match(await a.text(), /<title>Larder<\/title>/);
    assert.equal((await fetch(`${s.url}/app.js`)).headers.get('content-type'), 'text/javascript; charset=utf-8');
    assert.equal((await fetch(`${s.url}/..%2f..%2fpackage.json`)).status, 400);
    assert.equal((await fetch(`${s.url}/nope.css`)).status, 404);
    assert.equal((await fetch(`${s.url}/`, { method: 'POST' })).status, 405);
  } finally {
    await s.close();
  }
});

test('runner: Playwright errors become plain sentences', () => {
  assert.equal(plainError(new Error('locator.click: Timeout 4000ms exceeded.\nCall log'), { type: 'click', args: ['Apply'] }), 'found nothing called "Apply" to click');
  assert.equal(plainError(new Error('locator.fill: Timeout 4000ms exceeded.'), { type: 'fill', args: ['Email', 'x'] }), 'found no field labelled "Email"');
  assert.match(plainError(new Error('page.goto: net::ERR_CONNECTION_REFUSED at http://x'), { type: 'goto', args: ['/'] }), /connection refused/);
});

test('playwright: a missing install returns null instead of throwing', () => {
  assert.equal(loadPlaywright({ cwd: tmpdir(), names: ['definitely-not-a-real-package-uat'] }), null);
});

test('llm: provider detection, HTTPS only, prompt has no screenshots', async () => {
  assert.equal(detectProvider({}, true), null);
  assert.equal(detectProvider({ OPENAI_API_KEY: 'k' }, true), 'openai');
  assert.throws(() => checkEndpoint('http://api.example.com/v1'), /non-HTTPS/);
  assert.doesNotThrow(() => checkEndpoint('http://localhost:11434'));
  const run = JSON.parse(readFileSync(join(root, 'examples/output/run/run.json'), 'utf8'));
  const r = buildReport(buildPlan(run.sources), run);
  const p = buildPrompt(r);
  assert.ok(!p.includes('data:image'));
  assert.ok(!p.includes('screenshots/'));
  assert.match(p, /S3 "Promo codes are not case-sensitive \(welcome10\)"/);
  // recorded fixture: no real network
  const fetchImpl = async (url, init) => {
    assert.equal(String(url), 'https://api.anthropic.com/v1/messages');
    assert.equal(init.headers['x-api-key'], 'test-key');
    return { ok: true, json: async () => ({ content: [{ type: 'text', text: ' Fix the promo code comparison. ' }] }) };
  };
  assert.equal(await commentary(r, { provider: 'anthropic', env: { ANTHROPIC_API_KEY: 'test-key' }, fetchImpl: /** @type {any} */ (fetchImpl) }), 'Fix the promo code comparison.');
});

const pw = loadPlaywright({ cwd: root });
test('runner: real run against the demo shop catches the case-sensitive promo bug', { skip: pw ? false : 'Playwright not installed', timeout: 120000 }, async () => {
  const { runPlan } = await import('../src/node/runner.js');
  const plan = buildPlan([{ file: 'checkout.feature', text: readFileSync(join(root, 'examples/checkout.feature'), 'utf8') }]);
  const s = await serve(app, 0);
  const out = mkdtempSync(join(tmpdir(), 'uat-run-'));
  try {
    const run = await runPlan(pw, plan, { baseUrl: s.url, outDir: out, timeout: 1500 });
    const r = buildReport(plan, run);
    assert.deepEqual(r.scenarios.map((x) => x.status), ['passed', 'passed', 'failed', 'manual']);
    assert.equal(r.scenarios[2].failedStep?.n, 5);
    assert.ok(existsSync(join(out, 'screenshots', 'S1-01.jpg')));
  } finally {
    await s.close();
  }
});
