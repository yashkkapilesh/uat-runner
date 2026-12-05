// Run a UAT plan in a real browser through Playwright (optional peer). Every scenario gets a fresh
// browser context; every tester step is done, its expected results checked, and a screenshot taken.
// A failed step stops its scenario (the rest are marked skipped); manual steps are photographed and
// left for a human. Node-only.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pagePath } from '../steps.js';

/**
 * @typedef {import('../report.js').Run} Run
 * @typedef {import('../report.js').StepResult} StepResult
 * @typedef {{baseUrl: string, outDir: string, browser?: 'chromium'|'firefox'|'webkit', headed?: boolean, video?: boolean, timeout?: number, pages?: Record<string, string>, environment?: string, tester?: string, version?: string, viewport?: {width: number, height: number}, now?: () => Date, onStep?: (s: string) => void}} RunOptions
 */

/** Screenshot scale: half-size JPEGs keep an evidence pack small enough to email. */
export const SHOT = { scale: 0.5, quality: 62 };

/**
 * Locator for a form field by label, then placeholder.
 * @param {any} page
 * @param {string} name
 */
export function field(page, name) {
  return page.getByLabel(name).or(page.getByPlaceholder(name)).first();
}

/**
 * Locator for something to click, preferring a button, then a link, then exact text. Waits up to
 * timeout for any of them to exist.
 * @param {any} page
 * @param {string} name
 * @param {number} [timeout]
 */
export async function target(page, name, timeout = 4000) {
  const options = [page.getByRole('button', { name }), page.getByRole('link', { name }), page.getByText(name, { exact: true })];
  /** @type {any} */
  let found = null;
  await until(async () => {
    for (const l of options) {
      if ((await l.count()) > 0) {
        found = l.first();
        return true;
      }
    }
    return false;
  }, timeout);
  return found ?? options[0].first();
}

/** @param {string} s */
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Poll until fn returns true or the timeout passes.
 * @param {() => Promise<boolean>} fn
 * @param {number} timeout
 */
async function until(fn, timeout) {
  const end = Date.now() + timeout;
  for (;;) {
    if (await fn()) return true;
    if (Date.now() > end) return false;
    await new Promise((r) => setTimeout(r, 100));
  }
}

/**
 * Do one action. Throws a plain-words Error on failure.
 * @param {any} page
 * @param {import('../steps.js').Action} a
 * @param {{baseUrl: string, pages?: Record<string, string>, timeout: number}} o
 */
export async function doAction(page, a, o) {
  const [x, y] = a.args;
  const t = { timeout: o.timeout };
  try {
    switch (a.type) {
      case 'goto': {
        const url = new URL(pagePath(x, o.pages), o.baseUrl);
        if (!/^https?:$/.test(url.protocol)) throw new Error(`refusing to open ${url.protocol} URL`);
        await page.goto(url.href, { timeout: o.timeout * 3, waitUntil: 'load' });
        return;
      }
      case 'fill': return await field(page, x).fill(y, t);
      case 'select': return await field(page, x).selectOption({ label: y }, t);
      case 'check': return await field(page, x).check(t);
      case 'uncheck': return await field(page, x).uncheck(t);
      case 'press': return await page.keyboard.press(x);
      case 'click': return await (await target(page, x, o.timeout)).click(t);
      case 'wait': return await page.getByText(x).first().waitFor({ state: 'visible', ...t });
      default: throw new Error(`not an action: ${a.type}`);
    }
  } catch (e) {
    throw new Error(plainError(/** @type {Error} */ (e), a));
  }
}

/**
 * Check one expected result. Returns an error message, or '' when it holds.
 * @param {any} page
 * @param {import('../steps.js').Action} c
 * @param {number} timeout
 */
export async function doCheck(page, c, timeout) {
  const [x, y] = c.args;
  const ok = await until(async () => {
    switch (c.type) {
      case 'see': return (await page.getByText(x).first().isVisible().catch(() => false)) === true;
      case 'notSee': return (await page.getByText(x).count()) === 0 || !(await page.getByText(x).first().isVisible());
      case 'count': return (await page.getByText(y, { exact: true }).count()) === Number(x);
      case 'title': return new RegExp(escapeRe(x)).test(await page.title());
      case 'url': return new RegExp(escapeRe(x)).test(page.url());
      case 'value': return (await field(page, x).inputValue({ timeout: 500 }).catch(() => null)) === y;
      default: return false;
    }
  }, timeout);
  if (ok) return '';
  switch (c.type) {
    case 'see': return `"${x}" was not shown within ${timeout / 1000}s`;
    case 'notSee': return `"${x}" was still shown`;
    case 'count': return `expected ${x} of "${y}", found ${await page.getByText(y, { exact: true }).count()}`;
    case 'title': return `page title was "${await page.title()}"`;
    case 'url': return `address was ${page.url()}`;
    case 'value': return `"${x}" held "${await field(page, x).inputValue({ timeout: 500 }).catch(() => '?')}"`;
    default: return 'unknown check';
  }
}

/**
 * Turn a Playwright error into one short sentence.
 * @param {Error} e
 * @param {import('../steps.js').Action} a
 */
export function plainError(e, a) {
  const msg = String(e?.message ?? e).split('\n')[0];
  if (/Timeout .*exceeded|waiting for/i.test(msg)) {
    if (a.type === 'click') return `found nothing called "${a.args[0]}" to click`;
    if (a.type === 'fill' || a.type === 'select' || a.type === 'check' || a.type === 'uncheck') return `found no field labelled "${a.args[0]}"`;
    if (a.type === 'wait') return `"${a.args[0]}" did not appear`;
  }
  if (/ERR_CONNECTION_REFUSED|ECONNREFUSED/.test(msg)) return 'could not reach the app (connection refused). Is it running?';
  if (/did not find some options|not.*option/i.test(msg)) return `"${a.args[1]}" is not an option in "${a.args[0]}"`;
  return msg.replace(/^\w+\.\w+:\s*/, '').slice(0, 300);
}

/**
 * Run the plan.
 * @param {any} pw the loaded Playwright module
 * @param {import('../plan.js').Plan} plan
 * @param {RunOptions} o
 * @returns {Promise<Run>}
 */
export async function runPlan(pw, plan, o) {
  const now = o.now ?? (() => new Date());
  const timeout = o.timeout ?? 4000;
  const viewport = o.viewport ?? { width: 1024, height: 640 };
  const shotsDir = join(o.outDir, 'screenshots');
  mkdirSync(shotsDir, { recursive: true });
  const videoDir = join(o.outDir, 'video');
  const type = o.browser ?? 'chromium';
  const browser = await pw[type].launch({ headless: !o.headed });
  const startedAt = now().toISOString();
  /** @type {Run['scenarios']} */
  const scenarios = [];
  try {
    for (const sc of plan.scenarios) {
      const ctx = await browser.newContext({ viewport, deviceScaleFactor: SHOT.scale, ...(o.video ? { recordVideo: { dir: videoDir, size: viewport } } : {}) });
      const page = await ctx.newPage();
      const t0 = Date.now();
      const scStart = now().toISOString();
      /** @type {StepResult[]} */
      const steps = [];
      let failed = false;
      for (const st of sc.steps) {
        if (failed) {
          steps.push({ n: st.n, status: 'skipped', expect: st.expect.map(() => ({ status: /** @type {const} */ ('skipped') })) });
          continue;
        }
        const s0 = Date.now();
        /** @type {StepResult} */
        const res = { n: st.n, status: 'passed', startedAt: now().toISOString(), expect: [] };
        try {
          if (st.action) await doAction(page, st.action, { baseUrl: o.baseUrl, pages: o.pages ?? plan.pages, timeout });
          else if (st.manual) res.status = 'manual';
        } catch (e) {
          res.status = 'failed';
          res.error = /** @type {Error} */ (e).message;
        }
        for (const ex of st.expect) {
          if (res.status === 'failed') {
            res.expect?.push({ status: 'skipped' });
          } else if (!ex.check) {
            res.expect?.push({ status: 'manual' });
          } else {
            const err = await doCheck(page, ex.check, timeout);
            res.expect?.push(err ? { status: 'failed', error: err } : { status: 'passed' });
          }
        }
        if (res.expect?.some((e) => e.status === 'failed')) res.status = 'failed';
        else if (res.status === 'passed' && res.expect?.some((e) => e.status === 'manual')) res.status = 'manual';
        const file = `${sc.id}-${String(st.n).padStart(2, '0')}.jpg`;
        try {
          writeFileSync(join(shotsDir, file), await page.screenshot({ type: 'jpeg', quality: SHOT.quality }));
          res.screenshot = `screenshots/${file}`;
        } catch {
          // a closed or crashed page has no screenshot; the step result still stands
        }
        res.ms = Date.now() - s0;
        steps.push(res);
        o.onStep?.(`${sc.id} step ${st.n} ${res.status}`);
        if (res.status === 'failed') failed = true;
      }
      const video = page.video();
      await ctx.close();
      /** @type {Run['scenarios'][number]} */
      const r = { id: sc.id, name: sc.name, startedAt: scStart, ms: Date.now() - t0, steps };
      if (video) {
        try {
          const p = await video.path();
          r.video = `video/${p.replace(/^.*[\\/]/, '')}`;
        } catch {
          // no video
        }
      }
      scenarios.push(r);
    }
  } finally {
    await browser.close();
  }
  return {
    tool: 'uat-runner', version: o.version ?? '', startedAt, finishedAt: now().toISOString(), baseUrl: o.baseUrl,
    browser: `${type} ${browser.version?.() ?? ''}`.trim(), viewport: `${viewport.width}x${viewport.height}`,
    ...(o.environment ? { environment: o.environment } : {}), ...(o.tester ? { tester: o.tester } : {}), scenarios,
  };
}
