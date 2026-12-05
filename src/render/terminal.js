// Terminal output. Pure string building; colour is opt-in via the `color` flag.
// 80 columns, two-space margin, aligned columns, one bold line for the finding.
import { statusStyle } from './theme.js';
import { fmtMs, runMeta } from './format.js';
import { failPhrase } from '../report.js';

const WIDTH = 80;
const M = '  ';

/**
 * ANSI styles; identity functions when colour is off.
 * @param {boolean} on
 */
export function palette(on) {
  const wrap = (/** @type {string|number} */ open, /** @type {number} */ close) => (/** @type {string} */ s) => (on ? `\u001b[${open}m${s}\u001b[${close}m` : String(s));
  return {
    bold: wrap(1, 22),
    dim: wrap(2, 22),
    red: wrap(31, 39),
    yellow: wrap(33, 39),
    green: wrap(32, 39),
    gray: wrap(90, 39),
    /** kraft, for the headline number */
    kraft: wrap('38;5;180', 39),
  };
}

/**
 * Remove terminal control sequences from user-derived text.
 * @param {unknown} s
 */
export function clean(s) {
  // eslint-disable-next-line no-control-regex
  return String(s ?? '').replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g, '');
}

/** @param {string} s */
const len = (s) => [...s].length;

/**
 * Cut to n characters with an ellipsis.
 * @param {string} s
 * @param {number} n
 */
export function cut(s, n) {
  const chars = [...clean(s)];
  return chars.length > n ? `${chars.slice(0, Math.max(0, n - 1)).join('').trimEnd()}…` : chars.join('');
}

/** @param {string} s @param {number} n */
const padR = (s, n) => s + ' '.repeat(Math.max(0, n - len(s)));
/** @param {string} s @param {number} n */
const padL = (s, n) => ' '.repeat(Math.max(0, n - len(s))) + s;

/**
 * Word-wrap plain text.
 * @param {string} text
 * @param {number} width
 */
export function wrap(text, width) {
  const out = [];
  let cur = '';
  for (const w of clean(text).split(/\s+/).filter(Boolean)) {
    if (cur && len(cur) + 1 + len(w) > width) {
      out.push(cur);
      cur = w;
    } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * @param {import('../report.js').Report} r
 * @param {{color?: boolean}} [o]
 */
export function renderTerminal(r, o = {}) {
  const c = palette(Boolean(o.color));
  const t = r.totals;
  const tone = (/** @type {string} */ st, /** @type {string} */ s) => (st === 'passed' ? c.green(s) : st === 'failed' ? c.red(s) : st === 'manual' ? c.yellow(s) : c.gray(s));
  const lines = [''];
  lines.push(`${M}${c.bold('uat-runner')}  ${c.gray(cut(r.sources.join(' + '), WIDTH - 16))}`);
  for (const l of wrap(runMeta(r), WIDTH - 4)) lines.push(`${M}${c.gray(l)}`);
  lines.push('');
  const n = r.run ? t.passed : r.plan.scenarios.filter((s) => s.automatable).length;
  lines.push(`${M}${c.kraft(c.bold(`${n}/${t.scenarios}`))}  ${c.bold(cut(r.headline, WIDTH - 12))}`);
  for (const l of wrap(r.context, WIDTH - 4)) lines.push(`${M}${l}`);
  lines.push('');
  const nameW = 49;
  lines.push(`${M}${c.gray(padR('', 4))}${c.gray(padR('Result', 9))}${c.gray(padR('Scenario', nameW))}${c.gray(padL('Steps', 6))}${c.gray(padL('Took', 8))}`);
  for (const sc of r.scenarios) {
    const s = statusStyle(sc.status);
    lines.push(`${M}${padR(sc.id, 4)}${tone(sc.status, padR(s.tag, 9))}${padR(cut(sc.name, nameW - 2), nameW)}${padL(String(sc.steps.length), 6)}${padL(fmtMs(sc.ms), 8)}`);
    if (sc.status === 'failed' && sc.failedStep) {
      const st = sc.failedStep;
      const e = st.expect.find((x) => x.status === 'failed');
      const why = st.error || (e ? failPhrase(e) : '');
      for (const l of wrap(`step ${st.n}, ${st.describe}: ${why}`, WIDTH - 17)) lines.push(`${M}${' '.repeat(13)}${c.red(l)}`);
    }
    for (const st of sc.steps) {
      const manual = [st.manual ? st.text : '', ...st.expect.filter((x) => x.manual).map((x) => x.text)].filter(Boolean);
      for (const m of manual) lines.push(`${M}${' '.repeat(13)}${c.yellow(cut(`by hand, step ${st.n}: ${m}`, WIDTH - 17))}`);
    }
  }
  lines.push('');
  const f = r.plan.findings;
  if (f.length) {
    const errs = f.filter((x) => x.severity === 'error').length;
    const warns = f.filter((x) => x.severity === 'warning').length;
    lines.push(`${M}${c.bold('Criteria checks')}  ${errs ? c.red(`${errs} error${errs === 1 ? '' : 's'}`) : '0 errors'}, ${warns ? c.yellow(`${warns} warning${warns === 1 ? '' : 's'}`) : '0 warnings'}, ${f.length - errs - warns} notes`);
    for (const x of f.filter((y) => y.severity !== 'info').slice(0, 6)) {
      const where = `${x.file.replace(/^.*[\\/]/, '')}:${x.line}`;
      lines.push(`${M}  ${x.severity === 'error' ? c.red(padR(where, 18)) : c.yellow(padR(where, 18))}${cut(x.message, WIDTH - 22)}`);
    }
    lines.push('');
  }
  const rec = r.signoff.recommendation;
  lines.push(`${M}${c.bold('Sign-off')}  ${r.status === 'failed' ? c.red(rec) : r.status === 'passed' ? c.green(rec) : r.status === 'needs-review' ? c.yellow(rec) : rec}`);
  if (r.commentary) {
    lines.push('', `${M}${c.bold('Commentary')} ${c.gray('(LLM, opt-in)')}`);
    for (const l of wrap(r.commentary, WIDTH - 4)) lines.push(`${M}${l}`);
  }
  lines.push('');
  return lines.join('\n');
}
