// Command-line interface. Node-only.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPlan, buildReport, generateSpec, specFileName, VERSION, STEPS, RULES } from '../index.js';
import { renderTerminal } from '../render/terminal.js';
import { renderMarkdown } from '../render/markdown.js';
import { renderHtml } from '../render/html.js';
import { renderCard } from '../render/card.js';
import { badgeEndpoint } from '../render/badge.js';
import { readText, loadConfig, validateRun, loadImages } from './files.js';
import { loadPlaywright, INSTALL_HINT } from './playwright.js';
import { runPlan } from './runner.js';
import { serve } from './serve.js';
import { detectProvider, describeTarget, commentary, buildPrompt } from './llm.js';

export const PKG_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DEMO_RUN = join(PKG_ROOT, 'examples', 'output', 'run', 'run.json');
export const DEMO_APP = join(PKG_ROOT, 'examples', 'demo-app');
export const DEMO_SOURCES = ['examples/checkout.feature', 'examples/account.md'];

export const HELP = `uat-runner ${VERSION}: from acceptance criteria to a recorded UAT run with an evidence pack.

Usage
  uat-runner plan <files...>         UAT script from .feature files or Markdown acceptance criteria
  uat-runner generate <files...>     Write Playwright Test spec files (--out-dir, default tests/uat)
  uat-runner run <files...>          Run the steps in a browser and write an evidence pack
                                     (needs Playwright installed in your project; optional)
  uat-runner render <run.json>       Re-render an evidence pack from a saved run
  uat-runner demo                    Keyless demo: the bundled recorded run against the demo shop
  uat-runner demo-app [--port 4178]  Serve the bundled demo shop on 127.0.0.1
  uat-runner steps [--format json]   The step phrases the runner understands
  uat-runner rules [--format json]   The checks applied to the criteria themselves

Options
  -u, --base-url <url>      app under test, e.g. http://localhost:3000 (run, generate)
      --demo-app            run against the bundled demo shop (starts it for you)
  -d, --out-dir <dir>       run: evidence folder (default uat-evidence); generate: tests/uat
      --browser <name>      chromium (default) | firefox | webkit
      --headed              show the browser while running
      --video               record a video per scenario into the evidence folder
      --timeout <ms>        wait per action or check (default 4000)
      --tester <name>       name printed on the sign-off line
      --env <name>          environment label, e.g. staging
  -c, --config <file>       JSON config (default: ./.uatrc.json if present): baseUrl, pages, timeout,
                            tester, environment, failUnder
  -f, --format <fmt>        text (default) | json | md | html
  -o, --out <file>          write the report to a file instead of stdout
      --card <file.svg>     write the 1200x630 share card
      --badge               print a shields.io badge URL and Markdown snippet
      --badge-json <file>   write shields.io endpoint JSON
      --fail-under <pct>    exit 1 if fewer than pct% of scenarios passed (run, render, demo)
      --llm [provider]      add one paragraph of commentary for the sign-off reader:
                            anthropic | openai | ollama (sends scenario and step text and results;
                            never screenshots; never changes a result)
      --llm-model <name>    override the provider's default model
      --no-color            disable colours (NO_COLOR is also respected)
  -q, --quiet               print one summary line
  -h, --help                show this help
  -v, --version             show version

Exit codes: 0 ok, 1 failed scenarios or under --fail-under, 2 usage or input error
Docs: https://github.com/yashkkapilesh/uat-runner`;

const VALUE_FLAGS = new Map([
  ['-u', 'baseUrl'], ['--base-url', 'baseUrl'], ['-d', 'outDir'], ['--out-dir', 'outDir'], ['--browser', 'browser'],
  ['--timeout', 'timeout'], ['--tester', 'tester'], ['--env', 'env'], ['-c', 'config'], ['--config', 'config'],
  ['-f', 'format'], ['--format', 'format'], ['-o', 'out'], ['--out', 'out'], ['--card', 'card'], ['--badge-json', 'badgeJson'],
  ['--fail-under', 'failUnder'], ['--llm-model', 'llmModel'], ['--port', 'port'],
]);
const BOOL_FLAGS = new Map([
  ['--demo-app', 'demoApp'], ['--headed', 'headed'], ['--video', 'video'], ['--badge', 'badge'], ['--no-color', 'noColor'],
  ['-q', 'quiet'], ['--quiet', 'quiet'], ['-h', 'help'], ['--help', 'help'], ['-v', 'version'], ['--version', 'version'],
]);

export class UsageError extends Error {}

/**
 * Parse argv into positionals and options.
 * @param {string[]} argv
 */
export function parseArgs(argv) {
  /** @type {Record<string, any>} */
  const opts = {};
  /** @type {string[]} */
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    let inline;
    if (a.startsWith('--') && a.includes('=')) {
      inline = a.slice(a.indexOf('=') + 1);
      a = a.slice(0, a.indexOf('='));
    }
    if (a === '--') {
      pos.push(...argv.slice(i + 1));
      break;
    }
    if (VALUE_FLAGS.has(a)) {
      const v = inline ?? argv[++i];
      if (v === undefined) throw new UsageError(`${a} needs a value`);
      opts[/** @type {string} */ (VALUE_FLAGS.get(a))] = v;
    } else if (BOOL_FLAGS.has(a)) {
      opts[/** @type {string} */ (BOOL_FLAGS.get(a))] = true;
    } else if (a === '--llm') {
      const next = inline ?? argv[i + 1];
      if (next !== undefined && ['anthropic', 'openai', 'ollama'].includes(next)) {
        opts.llm = next;
        if (inline === undefined) i++;
      } else opts.llm = true;
    } else if (a.startsWith('-') && a !== '-') {
      throw new UsageError(`Unknown option ${a}. See uat-runner --help.`);
    } else pos.push(a);
  }
  return { opts, pos };
}

/**
 * @typedef {{stdout: (s: string) => void, stderr: (s: string) => void, env: Record<string, string|undefined>, isTTY: boolean, cwd?: string}} IO
 */

/**
 * @param {Record<string, any>} opts
 * @param {IO} io
 */
function useColor(opts, io) {
  if (opts.noColor || 'NO_COLOR' in io.env) return false;
  if (io.env.FORCE_COLOR && io.env.FORCE_COLOR !== '0') return true;
  return io.isTTY && !opts.out;
}

/**
 * @param {string|undefined} v
 * @param {string} flag
 * @param {number} max
 */
function num(v, flag, max) {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > max) throw new UsageError(`${flag} must be a number from 0 to ${max}`);
  return n;
}

/**
 * Write output to a file or stdout.
 * @param {string} content
 * @param {string|undefined} out
 * @param {IO} io
 */
function emit(content, out, io) {
  if (out) {
    writeFileSync(out, content.endsWith('\n') ? content : `${content}\n`);
    io.stderr(`uat-runner: wrote ${out}`);
  } else io.stdout(content.replace(/\n$/, ''));
}

/** @param {string} format */
export function stepsTable(format) {
  if (format === 'json') return JSON.stringify(STEPS.map((s) => ({ id: s.id, role: s.role, example: s.example, describe: s.describe })), null, 2);
  const out = ['| Step | Kind | Example | What the runner does |', '| --- | --- | --- | --- |'];
  for (const s of STEPS) out.push(`| \`${s.id}\` | ${s.role} | \`${s.example}\` | ${s.describe} |`);
  out.push('', 'Subjects like "the user", "the customer" or "they" are read as "I". Anything else is a manual step.');
  return out.join('\n');
}

/** @param {string} format */
export function rulesTable(format) {
  if (format === 'json') return JSON.stringify(RULES.map((r) => ({ id: r.id, title: r.title, severity: r.severity, description: r.description, fix: r.fix })), null, 2);
  const out = ['| Rule | Level | Fires when | Fix |', '| --- | --- | --- | --- |'];
  for (const r of RULES) out.push(`| \`${r.id}\` | ${r.severity} | ${r.description} | ${r.fix} |`);
  out.push('| `duplicate-name` | warning | Two scenarios in one file share a name. | Give every scenario a unique name. |');
  return out.join('\n');
}

/**
 * Read source files (feature / Markdown) as {file, text}.
 * @param {string[]} paths
 * @param {string} [base] directory to read relative paths from (names stay as given)
 */
export function readSources(paths, base) {
  if (!paths.length) throw new UsageError('Give at least one .feature or .md file.');
  return paths.map((p) => ({ file: p.split('\\').join('/'), text: readText(base ? resolve(base, p) : p) }));
}

/**
 * Build a report from a saved run file.
 * @param {string} path run.json
 */
export function reportFromRunFile(path) {
  let raw;
  try {
    raw = JSON.parse(readText(path, 50 * 1024 * 1024));
  } catch (e) {
    throw new UsageError(`Could not read ${path}: ${/** @type {Error} */ (e).message}`);
  }
  const run = validateRun(raw);
  const sources = /** @type {any} */ (run).sources;
  if (!Array.isArray(sources) || !sources.every((s) => typeof s?.file === 'string' && typeof s?.text === 'string')) throw new UsageError(`${path} has no "sources" (the criteria it ran)`);
  const plan = buildPlan(sources, { pages: /** @type {any} */ (run).pages ?? {} });
  const r = buildReport(plan, run, { version: VERSION });
  r.images = loadImages(run, dirname(path));
  return r;
}

/**
 * Run the CLI.
 * @param {string[]} argv
 * @param {IO} io
 * @returns {Promise<number>} exit code
 */
export async function main(argv, io) {
  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (e) {
    io.stderr(`uat-runner: ${/** @type {Error} */ (e).message}`);
    return 2;
  }
  const { opts, pos } = parsed;
  if (opts.version) {
    io.stdout(VERSION);
    return 0;
  }
  if (opts.help || !pos.length) {
    io.stdout(HELP);
    return opts.help ? 0 : 2;
  }
  try {
    const format = opts.format ?? 'text';
    if (!['text', 'json', 'md', 'markdown', 'html'].includes(format)) throw new UsageError(`--format must be text, json, md or html (got ${format})`);
    const fmt = format === 'markdown' ? 'md' : format;
    const color = useColor(opts, io);
    const [cmd, ...files] = pos;
    const cfg = loadConfig(opts.config);
    const timeout = num(opts.timeout, '--timeout', 120000) ?? cfg.timeout ?? 4000;
    const failUnder = num(opts.failUnder, '--fail-under', 100) ?? cfg.failUnder;
    const pages = cfg.pages ?? {};

    if (cmd === 'steps') {
      emit(stepsTable(fmt), opts.out, io);
      return 0;
    }
    if (cmd === 'rules') {
      emit(rulesTable(fmt), opts.out, io);
      return 0;
    }
    if (cmd === 'demo-app') {
      const port = num(opts.port ?? '4178', '--port', 65535) ?? 4178;
      const { url } = await serve(DEMO_APP, port);
      io.stderr(`uat-runner demo shop: ${url}  (local only; Ctrl+C to stop)\nTry: uat-runner run examples/checkout.feature --base-url ${url}`);
      await new Promise(() => {});
      return 0;
    }
    if (cmd === 'generate') {
      const plan = buildPlan(readSources(files), { pages });
      const outDir = opts.outDir ?? join('tests', 'uat');
      mkdirSync(outDir, { recursive: true });
      for (const f of plan.features) {
        const p = join(outDir, specFileName(f.file));
        writeFileSync(p, generateSpec(f, { baseUrl: opts.baseUrl ?? cfg.baseUrl, pages, version: VERSION }));
        io.stderr(`uat-runner: wrote ${p} (${f.scenarios.length} tests)`);
      }
      io.stderr(`Run them with: npx playwright test ${outDir}   (UAT_BASE_URL sets the app address)`);
      return 0;
    }

    /** @type {import('../report.js').Report} */
    let r;
    let outDir;
    if (cmd === 'plan') {
      r = buildReport(buildPlan(readSources(files), { pages }), null, { version: VERSION });
    } else if (cmd === 'demo') {
      r = reportFromRunFile(DEMO_RUN);
    } else if (cmd === 'render') {
      if (files.length !== 1) throw new UsageError('render takes one run.json');
      r = reportFromRunFile(files[0]);
    } else if (cmd === 'run') {
      const sources = readSources(files);
      const plan = buildPlan(sources, { pages });
      const pw = loadPlaywright({ cwd: io.cwd });
      if (!pw) {
        io.stderr(`uat-runner: ${INSTALL_HINT}`);
        return 2;
      }
      const browserName = opts.browser ?? 'chromium';
      if (!['chromium', 'firefox', 'webkit'].includes(browserName)) throw new UsageError('--browser must be chromium, firefox or webkit');
      let server = null;
      let baseUrl = opts.baseUrl ?? cfg.baseUrl;
      if (opts.demoApp) {
        server = await serve(DEMO_APP, num(opts.port ?? '0', '--port', 65535) ?? 0);
        baseUrl = server.url;
      }
      if (!baseUrl) throw new UsageError('run needs --base-url <url> (or --demo-app, or "baseUrl" in .uatrc.json)');
      if (!/^https?:\/\//i.test(baseUrl)) throw new UsageError('--base-url must start with http:// or https://');
      outDir = opts.outDir ?? 'uat-evidence';
      io.stderr(`uat-runner: running ${plan.totals.scenarios} scenarios in ${browserName} against ${baseUrl}`);
      let run;
      try {
        run = await runPlan(pw, plan, {
          baseUrl, outDir, browser: /** @type {any} */ (browserName), headed: opts.headed, video: opts.video, timeout, pages,
          tester: opts.tester ?? cfg.tester, environment: opts.env ?? cfg.environment, version: VERSION,
          onStep: opts.quiet ? undefined : (s) => io.stderr(`  ${s}`),
        });
      } finally {
        await server?.close();
      }
      const saved = { ...run, pages, sources };
      writeFileSync(join(outDir, 'run.json'), `${JSON.stringify(saved, null, 2)}\n`);
      r = buildReport(plan, run, { version: VERSION });
      r.images = loadImages(run, outDir);
    } else {
      throw new UsageError(`Unknown command "${cmd}". See uat-runner --help.`);
    }

    if (opts.llm) {
      const provider = detectProvider(io.env, opts.llm);
      if (!provider) {
        io.stderr('uat-runner: --llm needs ANTHROPIC_API_KEY, OPENAI_API_KEY (+ OPENAI_BASE_URL) or OLLAMA_HOST. Skipping commentary.');
      } else {
        const target = describeTarget(provider, io.env, opts.llmModel);
        io.stderr(`uat-runner: sending ${buildPrompt(r).length} characters (scenario names, steps, expected results, pass/fail and failure messages; no screenshots) to ${provider} at ${target.host} (model ${target.model}). No result is affected.`);
        try {
          r.commentary = await commentary(r, { provider, model: opts.llmModel, env: io.env });
        } catch (e) {
          io.stderr(`uat-runner: LLM commentary failed: ${/** @type {Error} */ (e).message}`);
        }
      }
    }

    if (outDir) {
      writeFileSync(join(outDir, 'evidence.html'), renderHtml(r));
      writeFileSync(join(outDir, 'evidence.md'), renderMarkdown(r));
      writeFileSync(join(outDir, 'card.svg'), renderCard(r));
      io.stderr(`uat-runner: evidence pack ${join(outDir, 'evidence.html')} (+ run.json, evidence.md, card.svg, ${relative('.', join(outDir, 'screenshots')) || 'screenshots'}/)`);
    }

    if (opts.quiet) {
      io.stdout(`${r.status} ${r.mode === 'run' ? `${r.totals.passed}/${r.totals.scenarios} passed` : `${r.totals.scenarios} scenarios ${r.plan.totals.readiness}% automatable`} ${r.totals.failed} failed ${r.totals.manual} manual ${r.sources.join(',')}`);
    } else if (fmt === 'json') {
      const { images, ...rest } = r;
      emit(JSON.stringify(rest, null, 2), opts.out, io);
    } else if (fmt === 'md') {
      emit(renderMarkdown(r), opts.out, io);
    } else if (fmt === 'html') {
      emit(renderHtml(r), opts.out, io);
    } else {
      emit(renderTerminal(r, { color }), opts.out, io);
    }
    if (cmd === 'demo' && !opts.quiet && fmt === 'text') {
      io.stdout(`  This is a recorded run. Run it live (needs Playwright):\n  npx uat-runner run ${DEMO_SOURCES.join(' ')} --demo-app\n`);
    }
    if (opts.card) {
      writeFileSync(opts.card, renderCard(r));
      io.stderr(`uat-runner: wrote share card ${opts.card}`);
    }
    if (opts.badge) io.stderr(`  URL:      ${r.badge.url}\n  Markdown: ${r.badge.markdown}`);
    if (opts.badgeJson) {
      writeFileSync(opts.badgeJson, `${JSON.stringify(badgeEndpoint(r.badge), null, 2)}\n`);
      io.stderr(`uat-runner: wrote badge endpoint JSON ${opts.badgeJson}`);
    }
    let code = 0;
    if (failUnder !== undefined) {
      if (r.mode === 'run' && r.totals.passRate < failUnder) {
        io.stderr(`uat-runner: ${r.totals.passRate}% of scenarios passed; the minimum is ${failUnder}%.`);
        code = 1;
      }
    } else if ((cmd === 'run' || cmd === 'render') && r.totals.failed) code = 1;
    return code;
  } catch (e) {
    const err = /** @type {NodeJS.ErrnoException} */ (e);
    if (err instanceof UsageError) io.stderr(`uat-runner: ${err.message}`);
    else if (err.code === 'ENOENT') io.stderr(`uat-runner: file not found: ${err.path ?? ''}`);
    else io.stderr(`uat-runner: ${err.message}`);
    return 2;
  }
}

