// Small formatting helpers shared by the renderers. Deterministic: times are shown in UTC from the
// ISO timestamps a run records.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * "5 Dec 2026"
 * @param {string|undefined} iso
 */
export function fmtDate(iso) {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : '';
}

/**
 * "13:57:04" (UTC)
 * @param {string|undefined} iso
 * @param {boolean} [seconds]
 */
export function fmtTime(iso, seconds = true) {
  if (!iso) return '';
  const m = /T(\d{2}):(\d{2}):(\d{2})/.exec(iso);
  return m ? (seconds ? `${m[1]}:${m[2]}:${m[3]}` : `${m[1]}:${m[2]}`) : '';
}

/**
 * "1.2s" or "340ms"
 * @param {number|undefined} ms
 */
export function fmtMs(ms) {
  if (ms === undefined || ms === null) return '';
  return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
}

/**
 * Shorten a source path for display: last two segments.
 * @param {string} file
 */
export function shortFile(file) {
  return String(file).split(/[\\/]/).slice(-1)[0];
}

/**
 * One line describing where and when the run happened.
 * @param {import('../report.js').Report} r
 */
export function runMeta(r) {
  if (!r.run) return `UAT script from ${r.sources.map(shortFile).join(' and ')}. Not run yet.`;
  const run = r.run;
  const browser = run.browser ? run.browser.replace(/^(\w)/, (c) => c.toUpperCase()).replace(/^(\S+ \d+)\.[\d.]+$/, '$1') : 'a browser';
  const env = run.environment ? ` (${run.environment})` : '';
  return `Run on ${fmtDate(run.startedAt)}, ${span(run.startedAt, run.finishedAt)} UTC. ${browser} at ${run.viewport} against ${run.baseUrl}${env}.`;
}

/**
 * "14:02 to 14:05", or with seconds when both fall in the same minute.
 * @param {string} a
 * @param {string} b
 */
function span(a, b) {
  const sec = fmtTime(a, false) === fmtTime(b, false);
  return `${fmtTime(a, sec)} to ${fmtTime(b, sec)}`;
}
