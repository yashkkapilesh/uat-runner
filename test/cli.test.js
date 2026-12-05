import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main, parseArgs, stepsTable, rulesTable } from '../src/node/cli.js';
import { validateConfig, validateRun, loadImages } from '../src/node/files.js';

const root = new URL('..', import.meta.url).pathname;
/** @param {string[]} argv */
async function cli(argv, env = {}) {
  const out = [];
  const err = [];
  const code = await main(argv, { stdout: (s) => out.push(s), stderr: (s) => err.push(s), env: { NO_COLOR: '1', ...env }, isTTY: false, cwd: root });
  return { code, out: out.join('\n'), err: err.join('\n') };
}
const src = [join(root, 'examples/checkout.feature'), join(root, 'examples/account.md')];

test('cli: --version and --help', async () => {
  assert.equal((await cli(['--version'])).out, '0.1.0');
  const h = await cli(['--help']);
  assert.equal(h.code, 0);
  assert.match(h.out, /uat-runner plan <files\.\.\.>/);
  assert.equal((await cli([])).code, 2);
});

test('cli: unknown option and unknown command are usage errors', async () => {
  assert.equal((await cli(['plan', '--nope'])).code, 2);
  const r = await cli(['frobnicate']);
  assert.equal(r.code, 2);
  assert.match(r.err, /Unknown command/);
});

test('cli: demo prints the recorded run and exits 0', async () => {
  const r = await cli(['demo']);
  assert.equal(r.code, 0);
  assert.match(r.out, /1 of 7 scenarios failed UAT/);
  assert.match(r.out, /S3  FAIL/);
});

test('cli: demo --fail-under gates', async () => {
  assert.equal((await cli(['demo', '-q', '--fail-under', '50'])).code, 0);
  assert.equal((await cli(['demo', '-q', '--fail-under', '100'])).code, 1);
  assert.equal((await cli(['demo', '--fail-under', '120'])).code, 2);
});

test('cli: plan in every format', async () => {
  const t = await cli(['plan', ...src]);
  assert.equal(t.code, 0);
  assert.match(t.out, /2 of 7 scenarios need a human tester/);
  const j = JSON.parse((await cli(['plan', ...src, '-f', 'json'])).out);
  assert.equal(j.totals.scenarios, 7);
  assert.match((await cli(['plan', ...src, '-f', 'md'])).out, /\[ \] pass \[ \] fail/);
  assert.match((await cli(['plan', ...src, '-f', 'html'])).out, /^<!doctype html>/);
  assert.equal((await cli(['plan', ...src, '-f', 'pdf'])).code, 2);
});

test('cli: generate writes one spec per source', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'uat-gen-'));
  const r = await cli(['generate', ...src, '--out-dir', dir]);
  assert.equal(r.code, 0);
  assert.deepEqual(readdirSync(dir).sort(), ['account.uat.spec.js', 'checkout.uat.spec.js']);
  assert.match(readFileSync(join(dir, 'checkout.uat.spec.js'), 'utf8'), /test\.describe\("Basket and checkout"/);
});

test('cli: card, badge and badge JSON', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'uat-card-'));
  const r = await cli(['demo', '-q', '--card', join(dir, 'c.svg'), '--badge', '--badge-json', join(dir, 'b.json')]);
  assert.equal(r.code, 0);
  assert.ok(readFileSync(join(dir, 'c.svg'), 'utf8').startsWith('<svg'));
  assert.equal(JSON.parse(readFileSync(join(dir, 'b.json'), 'utf8')).message, '4/7 passed');
  assert.match(r.err, /img\.shields\.io/);
});

test('cli: run without a base URL is a usage error', async () => {
  const r = await cli(['run', ...src, '--out-dir', mkdtempSync(join(tmpdir(), 'uat-x-'))]);
  assert.equal(r.code, 2);
});

test('cli: missing file is reported plainly', async () => {
  const r = await cli(['plan', 'nope.feature']);
  assert.equal(r.code, 2);
  assert.match(r.err, /file not found/);
});

test('cli: --llm without a key skips with a message and never calls the network', async () => {
  const r = await cli(['demo', '-q', '--llm'], { ANTHROPIC_API_KEY: undefined });
  assert.equal(r.code, 0);
  assert.match(r.err, /Skipping commentary/);
});

test('cli: render validates run files', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'uat-r-'));
  writeFileSync(join(dir, 'run.json'), JSON.stringify({ scenarios: [{ id: 'S1', name: 'a', steps: [{ n: 1, status: 'passed', screenshot: '../../etc/passwd' }] }], sources: [] }));
  const r = await cli(['render', join(dir, 'run.json')]);
  assert.equal(r.code, 2);
  assert.match(r.err, /bad screenshot path/);
});

test('cli: parseArgs handles = values and -- ', () => {
  const { opts, pos } = parseArgs(['plan', '--format=json', '--llm', 'ollama', '--', '-weird.feature']);
  assert.equal(opts.format, 'json');
  assert.equal(opts.llm, 'ollama');
  assert.deepEqual(pos, ['plan', '-weird.feature']);
});

test('cli: steps and rules tables', () => {
  assert.match(stepsTable('md'), /\| `fill` \| action \|/);
  assert.ok(JSON.parse(rulesTable('json')).some((r) => r.id === 'vague-outcome'));
});

test('files: config validation', () => {
  assert.deepEqual(validateConfig({ baseUrl: 'http://localhost:3000', pages: { orders: '/o' }, extra: 1 }), { baseUrl: 'http://localhost:3000', pages: { orders: '/o' } });
  assert.throws(() => validateConfig({ baseUrl: 'file:///etc' }), /http\(s\) URL/);
  assert.throws(() => validateConfig({ timeout: -1 }), /positive/);
  assert.throws(() => validateConfig([]), /JSON object/);
});

test('files: run validation and images stay inside the run directory', () => {
  assert.throws(() => validateRun({}), /no "scenarios"/);
  const dir = mkdtempSync(join(tmpdir(), 'uat-img-'));
  writeFileSync(join(dir, 'a.jpg'), Buffer.from([1, 2, 3]));
  const imgs = loadImages(/** @type {any} */ ({ scenarios: [{ steps: [{ screenshot: 'a.jpg' }, { screenshot: '../a.jpg' }, { screenshot: 'missing.jpg' }] }] }), dir);
  assert.deepEqual(Object.keys(imgs), ['a.jpg']);
  assert.ok(imgs['a.jpg'].startsWith('data:image/jpeg;base64,'));
  assert.ok(existsSync(dir));
});
