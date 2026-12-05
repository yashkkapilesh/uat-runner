import { enhanceHtml } from './presentation.js';
// The evidence pack: one self-contained HTML file. A kraft-envelope field holds the finding, the key
// figures and the evidence board (a scenario index card per row, Polaroid screenshots pinned on red
// string, PASS/FAIL tags); below on white: the step log, failure evidence, criteria checks and the
// sign-off block. No scripts; strict CSP; every user-derived string escaped; images as data: URIs.
import { esc } from './escape.js';
import {
  TOOL, REPO, FAMILY, INK, INK2, RULE, PAPER, NIGHT, KRAFT, KRAFT_INK2, KRAFT_DEEP, CARD, STRING,
  PASS, FAIL, MANUAL, NOTRUN, SANS, MONO, fontFaceCss, statusStyle, tilt,
} from './theme.js';
import { fmtDate, fmtTime, fmtMs, shortFile, runMeta } from './format.js';
import { failPhrase, fmtSeconds } from '../report.js';
import { safeImage, blankLabel } from './photo.js';

/** @typedef {import('../report.js').Report} Report */
/** @typedef {import('../report.js').ReportScenario} ReportScenario */
/** @typedef {import('../report.js').ReportStep} ReportStep */

export const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";

/**
 * A stamped status tag.
 * @param {string} status
 * @param {string} [cls]
 */
function tag(status, cls = '') {
  const s = statusStyle(status);
  return `<span class="tag t-${esc(status)} ${cls}">${esc(s.tag)}</span>`;
}

/**
 * The key figures under the title.
 * @param {Report} r
 */
function figures(r) {
  const t = r.totals;
  /** @type {[string, string][]} */
  const f = r.run
    ? [
        [`${t.stepsPassed}<span class="of"> of ${t.steps}</span>`, 'Steps passed'],
        [String(t.failed), t.failed === 1 ? 'Scenario failed' : 'Scenarios failed'],
        [String(t.manual), t.manual === 1 ? 'Needs a human' : 'Need a human'],
        [esc(fmtSeconds(t.ms)), 'Run time'],
      ]
    : [
        [String(t.steps), 'Tester steps'],
        [String(r.plan.totals.checks), 'Expected results'],
        [String(r.plan.totals.manual), 'Manual lines'],
        [`${r.plan.totals.readiness}%`, 'Matched to a step'],
      ];
  return `<dl class="figs">${f.map(([v, k]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}

/**
 * The hero number: scenarios passed (run) or scenarios that can run unattended (plan).
 * @param {Report} r
 */
function hero(r) {
  const t = r.totals;
  const n = r.run ? t.passed : r.plan.scenarios.filter((s) => s.automatable).length;
  const label = r.run ? 'scenarios passed' : 'can run unattended';
  return `<div class="hero"><p class="hero-n">${n}<span class="of">/${t.scenarios}</span></p><p class="hero-l">${label}</p></div>`;
}

/**
 * One Polaroid.
 * @param {Report} r
 * @param {ReportStep} st
 * @param {number} i
 */
function polaroid(r, st, i) {
  const img = safeImage(st.screenshot ? r.images?.[st.screenshot] : undefined);
  const photo = img
    ? `<img src="${img}" alt="Screenshot after step ${st.n}" width="512" height="320">`
    : `<span class="blank">${esc(blankLabel(st))}</span>`;
  return `<li class="cell"><figure class="polaroid p-${esc(st.status)}" style="--r:${tilt(i)}deg"><div class="photo">${photo}</div><figcaption><b>${st.n}</b> ${esc(st.describe)}</figcaption>${tag(st.status, 'small')}</figure></li>`;
}

/**
 * One row of the evidence board.
 * @param {Report} r
 * @param {ReportScenario} sc
 */
function boardRow(r, sc) {
  const s = statusStyle(sc.status);
  const meta = [`${sc.steps.length} step${sc.steps.length === 1 ? '' : 's'}`];
  if (sc.ms !== undefined) meta.push(fmtMs(sc.ms));
  return `<article class="row r-${esc(sc.status)}" id="${esc(sc.id)}" style="--n:${sc.steps.length}">
<div class="index"><p class="sid"><span class="mono">${esc(sc.id)}</span> ${esc(sc.feature)}</p><h3>${esc(sc.name)}</h3><p class="imeta">${esc(meta.join(', '))}</p>${tag(sc.status)}<span class="visually-hidden">${esc(s.word)}</span></div>
<div class="strip-wrap"><ol class="strip">${sc.steps.map((st, i) => polaroid(r, st, i)).join('')}</ol></div>
</article>`;
}

/**
 * Result cell text for a step.
 * @param {ReportStep} st
 */
function resultCell(st) {
  const s = statusStyle(st.status);
  const failed = st.expect.find((e) => e.status === 'failed');
  let note = '';
  if (st.error) note = st.error;
  else if (failed) note = failed.error || failPhrase(failed);
  else if (st.status === 'manual') note = 'Confirm by hand';
  return `<span class="res t-${esc(st.status)}">${esc(s.word)}</span>${note ? `<span class="note">${esc(note)}</span>` : ''}`;
}

/**
 * The step log table for one scenario.
 * @param {ReportScenario} sc
 * @param {boolean} ran
 */
function stepTable(sc, ran) {
  const rows = sc.steps.map((st) => {
    const exp = st.expect.length
      ? `<ul class="exp">${st.expect.map((e) => `<li class="e-${esc(e.status)}">${esc(e.describe)}${e.manual ? ' <span class="man">(by hand)</span>' : ''}</li>`).join('')}</ul>`
      : '';
    const act = st.manual ? `${esc(st.text)} <span class="man">(by hand)</span>` : esc(st.describe);
    return `<tr><td class="num">${st.n}</td><td>${act}</td><td>${exp}</td><td>${ran ? resultCell(st) : '<span class="box"></span> Pass <span class="box"></span> Fail'}</td>${ran ? `<td class="num">${esc(fmtTime(st.startedAt))}</td><td class="num">${esc(fmtMs(st.ms))}</td>` : ''}</tr>`;
  });
  return `<section class="scn" aria-labelledby="h-${esc(sc.id)}">
<h3 id="h-${esc(sc.id)}"><span class="mono sid2">${esc(sc.id)}</span> ${esc(sc.name)} ${tag(sc.status, 'small')}</h3>
<p class="src mono">${esc(sc.file)}:${sc.line}${sc.tags.length ? ` ${esc(sc.tags.join(' '))}` : ''}</p>
<div class="tw"><table class="log${ran ? ' ran' : ''}"><colgroup><col class="c-n"><col class="c-do"><col class="c-exp"><col class="c-res">${ran ? '<col class="c-t"><col class="c-ms">' : ''}</colgroup><thead><tr><th class="num">#</th><th>Do this</th><th>Expect</th><th>Result</th>${ran ? '<th class="num">Time (UTC)</th><th class="num">Took</th>' : ''}</tr></thead><tbody>${rows.join('')}</tbody></table></div>
</section>`;
}

/**
 * Failure evidence: the failing step's screenshot large, with what was expected and what happened.
 * @param {Report} r
 */
function failures(r) {
  const failed = r.scenarios.filter((s) => s.status === 'failed' && s.failedStep);
  if (!failed.length) return '';
  const items = failed.map((sc) => {
    const st = /** @type {ReportStep} */ (sc.failedStep);
    const img = safeImage(st.screenshot ? r.images?.[st.screenshot] : undefined);
    const exp = st.expect.find((e) => e.status === 'failed');
    return `<article class="fail">
<div class="fail-photo">${img ? `<img src="${img}" alt="Screenshot at the failing step" width="512" height="320">` : '<span class="blank">No screenshot</span>'}</div>
<div class="fail-text"><p class="sid"><span class="mono">${esc(sc.id)}</span> step ${st.n} at <span class="mono">${esc(fmtTime(st.startedAt))}</span> UTC</p>
<h3>${esc(sc.name)}</h3>
<dl class="kv"><dt>Did</dt><dd>${esc(st.describe)}</dd>
${exp ? `<dt>Expected</dt><dd>${esc(exp.describe)}</dd>` : ''}
<dt>Happened</dt><dd>${esc(st.error || exp?.error || '')}</dd>
<dt>Source</dt><dd class="mono">${esc(sc.file)}:${exp?.line ?? st.line}</dd></dl></div>
</article>`;
  });
  return `<section class="wrap block"><h2>Failure evidence</h2>${items.join('')}</section>`;
}

/**
 * Criteria checks (lint findings on the acceptance criteria themselves).
 * @param {Report} r
 */
function findings(r) {
  const f = r.plan.findings;
  if (!f.length) return `<section class="wrap block"><h2>Criteria checks</h2><p>Every scenario has an action and a checkable expected result.</p></section>`;
  const sev = { error: 't-failed', warning: 't-manual', info: 'muted' };
  const rows = f.map((x) => `<tr><td><span class="sev ${sev[x.severity]}">${esc(x.severity === 'info' ? 'Note' : x.severity === 'error' ? 'Error' : 'Warning')}</span></td><td>${esc(x.message)}<span class="note">${esc(x.fix)}</span></td><td class="mono nowrap">${esc(shortFile(x.file))}:${x.line}</td><td class="mono">${esc(x.ruleId)}</td></tr>`);
  return `<section class="wrap block"><h2>Criteria checks</h2><p class="lede">Problems in the acceptance criteria themselves, found before anything ran.</p><div class="tw"><table><thead><tr><th>Level</th><th>Finding and fix</th><th>Line</th><th>Rule</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></section>`;
}

/**
 * The sign-off block: a recommendation and ruled lines for names, date and decision.
 * @param {Report} r
 */
function signoffBlock(r) {
  const tester = r.run?.tester ?? '';
  const cls = r.status === 'failed' ? 't-failed' : r.status === 'passed' ? 't-passed' : r.status === 'needs-review' ? 't-manual' : '';
  return `<section class="wrap block signoff" aria-labelledby="h-sign"><h2 id="h-sign">Sign-off</h2>
<p class="rec ${cls}">${esc(r.signoff.recommendation)}</p><p>${esc(r.signoff.detail)}</p>
<div class="lines">
<div class="line"><span class="fill">${esc(tester)}</span><span class="lab">Tested by</span></div>
<div class="line"><span class="fill"></span><span class="lab">Business owner</span></div>
<div class="line"><span class="fill">${r.run ? esc(fmtDate(r.run.finishedAt)) : ''}</span><span class="lab">Date</span></div>
</div>
<p class="decide"><span class="box"></span> Accept <span class="box"></span> Accept with conditions <span class="box"></span> Reject</p>
<div class="line wide"><span class="fill"></span><span class="lab">Conditions or exceptions</span></div>
</section>`;
}

/**
 * Optional LLM commentary.
 * @param {Report} r
 */
function commentaryBlock(r) {
  if (!r.commentary) return '';
  return `<section class="wrap block"><h2>Commentary</h2><p class="lede">Written by a language model from the results above (opt-in with --llm). It does not change any result.</p><p class="prose">${esc(r.commentary)}</p></section>`;
}

/**
 * Render the evidence pack (run) or the UAT script (plan).
 * @param {Report} r
 * @returns {string}
 */
function raw_renderHtml(r) {
  const ran = Boolean(r.run);
  const title = `${r.headline}: ${TOOL}`;
  const sources = r.sources.map(shortFile).join(' + ');
  const byFeature = r.plan.features.map((f) => `<h2 class="feat-h">${esc(f.name)}</h2>${r.scenarios.filter((s) => s.file === f.file).map((s) => stepTable(s, ran)).join('')}`).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="color-scheme" content="light dark">
<title>${esc(title)}</title>
<style>${fontFaceCss({ mono: true })}${css()}</style>
</head>
<body>
<header class="kraft">
<div class="wrap">
<div class="top"><span class="mark">${TOOL}</span><span class="mono srcs">${esc(sources)}</span></div>
<p class="meta">${esc(runMeta(r))}</p>
<div class="lead"><div class="lead-text"><h1>${esc(r.headline)}</h1><p class="context">${esc(r.context)}</p></div>${hero(r)}</div>
${figures(r)}
</div>
<section class="board wrap" aria-label="Evidence board: one row per scenario, one photo per step">
${r.scenarios.map((s) => boardRow(r, s)).join('\n')}
</section>
</header>
<main>
${commentaryBlock(r)}
${failures(r)}
<section class="wrap block"><h2>${ran ? 'Step log' : 'UAT script'}</h2><p class="lede">${ran ? 'Every tester step with its expected results, outcome and timestamp.' : 'Work through each step, tick pass or fail, then sign below.'}</p>${byFeature}</section>
${findings(r)}
${signoffBlock(r)}
</main>
<footer class="wrap"><div class="foot"><p><b>${TOOL}</b> <span>${FAMILY}</span> <span class="mono">${REPO}</span></p><p class="priv">Generated locally by ${TOOL} ${esc(r.version)}. Screenshots are embedded in this file; nothing was uploaded.</p></div></footer>
</body>
</html>
`;
}

function css() {
  return `
:root{--ground:${PAPER};--ink:${INK};--ink2:${INK2};--rule:${RULE};--soft:#F6F3EE;--kraft:${KRAFT};--kink2:${KRAFT_INK2};--card:${CARD};--string:${STRING};--pass:${PASS};--fail:${FAIL};--manual:${MANUAL};--notrun:${NOTRUN};color-scheme:light}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--ground:${NIGHT};--ink:#F2F2F2;--ink2:#B5B5B5;--rule:#2E2E2E;--soft:#1B1B1B;--pass:#5BC98A;--fail:#FF7A70;--manual:#F0B45A;--notrun:#A8A8A8;color-scheme:dark}}
:root[data-theme=dark]{--ground:${NIGHT};--ink:#F2F2F2;--ink2:#B5B5B5;--rule:#2E2E2E;--soft:#1B1B1B;--pass:#5BC98A;--fail:#FF7A70;--manual:#F0B45A;--notrun:#A8A8A8;color-scheme:dark}
*{box-sizing:border-box}
html{background:var(--ground);color:var(--ink);font:16px/1.55 ${SANS};-webkit-text-size-adjust:100%}
body{margin:0}
.mono{font-family:${MONO};font-size:.875em}
.wrap{max-width:calc(1120px + 2 * max(5vw,16px));margin:0 auto;padding:0 max(5vw,16px)}
.visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.kraft{background:var(--kraft);color:${INK};padding:32px 0 48px;--ink2:var(--kink2);--rule:rgba(17,17,17,.22);--pass:${PASS};--fail:${FAIL};--manual:${MANUAL};--notrun:${NOTRUN}}
.top{display:flex;justify-content:space-between;align-items:baseline;gap:16px;flex-wrap:wrap}
.mark{font-weight:900;font-size:22px;letter-spacing:-.02em}
.srcs{color:${KRAFT_INK2};overflow-wrap:anywhere}
.meta{margin:40px 0 12px;color:${KRAFT_INK2};font-size:16px;max-width:none}
.lead{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:48px;align-items:end}
.lead>*{min-width:0}
h1{font-size:52px;line-height:1.05;letter-spacing:-.02em;font-weight:800;margin:0 0 16px;max-width:16em;text-wrap:balance}
.context{margin:0;max-width:62ch;color:${KRAFT_INK2};font-size:18px}
.hero{text-align:left}
.hero-n{font-size:120px;line-height:.9;font-weight:900;letter-spacing:-.04em;margin:0;font-variant-numeric:tabular-nums}
.hero-n .of{color:${KRAFT_INK2};font-weight:800}
.hero-l{margin:8px 0 0;color:${KRAFT_INK2}}
.figs{display:flex;flex-wrap:wrap;margin:32px 0 0;padding:16px 0 0;border-top:2px solid ${INK}}
.figs>div{padding:0 32px 0 0;margin:0 32px 8px 0;border-right:1px solid rgba(17,17,17,.25);min-width:0}
.figs>div:last-child{border-right:0}
.figs dt{order:2;color:${KRAFT_INK2};font-size:14px}
.figs>div{display:flex;flex-direction:column}
.figs dd{margin:0;font-size:40px;font-weight:800;letter-spacing:-.02em;line-height:1.15}
.figs .of{font-size:20px;font-weight:700;color:${KRAFT_INK2}}
.board{margin-top:40px;display:grid;gap:28px}
.row{display:grid;grid-template-columns:248px minmax(0,1fr);gap:24px;align-items:start}
.row>*{min-width:0}
.index{position:relative;background:var(--card);padding:28px 18px 16px;border:1px solid rgba(17,17,17,.18);box-shadow:0 1px 0 rgba(17,17,17,.18);background-image:linear-gradient(transparent 0 22px,#E5A3A0 22px 23px,transparent 23px),repeating-linear-gradient(transparent 0 25px,#D9E3EE 25px 26px);background-position:0 0,0 30px;background-repeat:no-repeat,repeat-y}
.index::before,.cell::before{content:"";position:absolute;width:12px;height:12px;border-radius:50%;background:var(--string);box-shadow:0 1px 0 rgba(0,0,0,.35);z-index:2}
.index::before{top:7px;right:24px}
.sid{margin:0 0 4px;font-size:13px;color:${INK2}}
.index h3{font-size:18px;line-height:1.25;margin:0 0 6px;font-weight:700;overflow-wrap:anywhere}
.imeta{margin:0 0 10px;font-size:13px;color:${INK2}}
.tag{display:inline-block;font-weight:800;font-size:15px;letter-spacing:.02em;padding:2px 10px;border:2px solid currentColor;transform:rotate(-2deg);background:var(--card)}
.tag.small{font-size:13px;padding:0 6px;border-width:1.5px}
.t-passed{color:var(--pass)}.t-failed{color:var(--fail)}.t-manual{color:var(--manual)}.t-skipped,.t-not-run{color:var(--notrun)}
.strip-wrap{overflow-x:auto;padding:0 0 8px}
.strip{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(var(--n),minmax(124px,156px));gap:16px}
.cell{position:relative;padding-top:20px}
.cell::before{top:1px;left:calc(50% - 6px)}
.cell::after{content:"";position:absolute;top:0;height:10px;left:calc(-50% - 16px);width:calc(100% + 16px);border-bottom:2px solid var(--string);border-radius:0 0 50% 50%/0 0 100% 100%}
.cell:first-child::after{left:0;width:50%;border-radius:0 0 100% 0/0 0 100% 0}
.index::after{content:"";position:absolute;top:12px;left:calc(100% - 24px);width:48px;border-top:2px solid var(--string);z-index:1}
.polaroid{margin:0;background:var(--card);padding:8px 8px 10px;border:1px solid rgba(17,17,17,.14);box-shadow:0 1px 2px rgba(17,17,17,.25);transform:rotate(var(--r));transform-origin:50% 0}
.photo{aspect-ratio:1.6;background:#E9E3D8;overflow:hidden;display:flex;align-items:center;justify-content:center}
.photo img{width:100%;height:100%;object-fit:cover;object-position:top left;display:block}
.p-failed .photo{outline:3px solid var(--fail);outline-offset:-3px}
.blank{font-size:13px;color:${INK2}}
.polaroid figcaption{font-size:13px;line-height:1.3;margin:8px 0 6px;color:${INK};display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;min-height:2.6em}
.polaroid figcaption b{font-weight:800;margin-right:2px}
main{padding:16px 0 0}
.block{margin-top:56px}
h2{font-size:24px;font-weight:700;margin:0 0 8px;letter-spacing:-.01em}
.lede{color:var(--ink2);margin:0 0 24px;max-width:70ch}
.prose{max-width:70ch}
.feat-h{font-size:20px;margin:32px 0 0;padding-top:16px;border-top:2px solid var(--ink)}
.scn{margin:24px 0 0}
.scn h3{font-size:18px;margin:0;display:flex;gap:10px;align-items:center;flex-wrap:wrap;overflow-wrap:anywhere}
.scn h3 .tag{background:transparent}
.sid2{color:var(--ink2)}
.src{color:var(--ink2);margin:2px 0 8px;font-size:14px;overflow-wrap:anywhere}
.tw{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:15px}
table.log{table-layout:fixed;min-width:640px}
.c-n{width:3em}.c-do{width:34%}.c-exp{width:34%}.c-res{width:24%}
.ran .c-do{width:28%}.ran .c-exp{width:28%}.ran .c-res{width:22%}.c-t{width:6.5em}.c-ms{width:5em}
td{overflow-wrap:anywhere}
th{text-align:left;font-weight:700;font-size:13px;color:var(--ink2);padding:8px 12px 8px 0;border-bottom:1px solid var(--ink)}
td{padding:10px 12px 10px 0;border-bottom:1px solid var(--rule);vertical-align:top}
.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
td.num:first-child,th.num:first-child{text-align:left;width:2.5em}
.exp{margin:0;padding:0;list-style:none}
.exp li+li{margin-top:2px}
.e-failed{color:var(--fail);font-weight:700}
.man,.muted{color:var(--ink2)}
.res{font-weight:700;display:block}
.note{display:block;color:var(--ink2);font-size:14px}
.nowrap{white-space:nowrap}
.sev{font-weight:700}
.box{display:inline-block;width:14px;height:14px;border:1.5px solid var(--ink);vertical-align:-2px;margin:0 4px 0 8px}
.box:first-child{margin-left:0}
.fail{display:grid;grid-template-columns:minmax(0,512px) minmax(0,1fr);gap:32px;padding:24px 0;border-top:1px solid var(--rule);align-items:start}
.fail-photo{border:1px solid var(--rule);background:var(--soft);aspect-ratio:1.6;display:flex;align-items:center;justify-content:center;overflow:hidden}
.fail-photo img{width:100%;height:auto;display:block}
.fail h3{font-size:20px;margin:4px 0 12px;overflow-wrap:anywhere}
.fail .sid{color:var(--ink2)}
.kv{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 20px;margin:0}
.kv dt{color:var(--ink2)}
.kv dd{margin:0;overflow-wrap:anywhere}
.signoff{padding-bottom:16px}
.rec{font-size:32px;font-weight:800;letter-spacing:-.02em;margin:0 0 4px;line-height:1.15}
.lines{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:32px;margin-top:40px}
.line{display:flex;flex-direction:column}
.line .fill{min-height:34px;border-bottom:1.5px solid var(--ink);font-size:18px;padding:0 0 4px;overflow-wrap:anywhere}
.line .lab{font-size:13px;color:var(--ink2);margin-top:6px}
.line.wide{margin-top:24px}
.decide{margin:32px 0 0;font-size:16px}
.decide .box{margin-left:24px}.decide .box:first-child{margin-left:0}
.foot{margin-top:72px;padding-top:16px;padding-bottom:40px;border-top:1px solid var(--rule);font-size:13px;color:var(--ink2)}
.foot p{margin:0 0 4px;display:flex;flex-wrap:wrap;gap:4px 16px}
.foot b{color:var(--ink);font-weight:700}
.foot .mono{font-size:13px}
@media (max-width:900px){.lead{grid-template-columns:1fr;gap:16px}.hero-n{font-size:88px}h1{font-size:40px}.fail{grid-template-columns:1fr}}
@media (max-width:640px){
.index::after{display:none}
h1{font-size:34px}.hero-n{font-size:72px}.figs dd{font-size:30px}.figs{display:grid;grid-template-columns:1fr 1fr;gap:12px 16px}.figs>div{padding:0;margin:0;border:0}
.meta{margin-top:24px}
.row{grid-template-columns:1fr;gap:12px}
.cell:first-child::after{display:none}
.strip{grid-template-columns:repeat(var(--n),140px)}
.lines{grid-template-columns:1fr;gap:16px}
.decide .box{margin-left:12px}
}
@media print{.kraft{-webkit-print-color-adjust:exact;print-color-adjust:exact}.strip-wrap{overflow:visible}.row{break-inside:avoid}}
`;
}

export function renderHtml(...args) { return enhanceHtml(raw_renderHtml(...args)); }
