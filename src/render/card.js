// Shareable 1200x630 SVG card: a corner of the evidence board on kraft stock. The finding as the
// headline, the hero figure, and one scenario's index card with its step Polaroids pinned on red
// string (the failing scenario when there is one). Self-contained: embedded font, screenshots as
// data: URIs, no scripts. Every string escaped and fitted.
import { esc } from './escape.js';
import { safeImage, blankLabel } from './photo.js';
import { failPhrase, plural } from '../report.js';
import {
  INK, INK2, KRAFT, KRAFT_INK2, CARD, STRING, SANS, TOOL, REPO, FAMILY,
  textWidth, ellipsize, fitText, balance, wrapMeasured, fontFaceCss, statusStyle, tilt,
} from './theme.js';

const W = 1200;
const H = 630;
const X0 = 64;
const X1 = W - 64;

/** @typedef {import('../report.js').Report} Report */
/** @typedef {import('../report.js').ReportScenario} ReportScenario */

/**
 * The scenario the card shows: first failed, else first needing a human, else the longest.
 * @param {Report} r
 * @returns {ReportScenario|undefined}
 */
export function featured(r) {
  return r.scenarios.find((s) => s.status === 'failed')
    ?? r.scenarios.find((s) => s.status === 'manual')
    ?? [...r.scenarios].sort((a, b) => b.steps.length - a.steps.length)[0];
}

/**
 * Which steps to pin: at most `max`, ending at the failing step when there is one.
 * @param {ReportScenario} sc
 * @param {number} max
 */
export function pinnedSteps(sc, max = 5) {
  const end = sc.failedStep ? sc.steps.indexOf(sc.failedStep) + 1 : sc.steps.length;
  const from = Math.max(0, end - max);
  return sc.steps.slice(from, Math.max(end, Math.min(sc.steps.length, from + max)));
}

/**
 * Footer lockup, identical across the family.
 * @param {number} x
 * @param {number} y baseline
 */
function lockup(x, y) {
  const gap = 18;
  const a = textWidth(TOOL, 20, 700);
  const b = textWidth(FAMILY, 20, 400);
  return `<text x="${x}" y="${y}" font-size="20" fill="${KRAFT_INK2}"><tspan font-weight="700" fill="${INK}">${TOOL}</tspan><tspan x="${(x + a + gap).toFixed(1)}">${FAMILY}</tspan><tspan x="${(x + a + b + gap * 2).toFixed(1)}">${REPO}</tspan></text>`;
}

/**
 * A stamped tag, rotated slightly.
 * @param {string} status
 * @param {number} x left
 * @param {number} y baseline
 * @param {number} size
 */
function stamp(status, x, y, size) {
  const s = statusStyle(status);
  const w = textWidth(s.tag, size, 800) + size * 0.9;
  const h = size * 1.35;
  return `<g transform="rotate(-2 ${x} ${y})"><rect x="${x}" y="${(y - size * 1.02).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${CARD}" stroke="${s.color}" stroke-width="2"/><text x="${(x + w / 2).toFixed(1)}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="800" fill="${s.color}">${esc(s.tag)}</text></g>`;
}

/**
 * @param {number} cx
 * @param {number} cy
 */
function pin(cx, cy) {
  return `<circle cx="${cx}" cy="${cy + 1}" r="7" fill="#000" fill-opacity="0.25"/><circle cx="${cx}" cy="${cy}" r="7" fill="${STRING}"/><circle cx="${cx - 2}" cy="${cy - 2}" r="2" fill="#fff" fill-opacity="0.5"/>`;
}

/**
 * A shorter context line for the card: the scenario name is already on the index card.
 * @param {Report} r
 */
export function cardContext(r) {
  const sc = featured(r);
  if (r.status === 'failed' && sc?.failedStep) {
    const st = sc.failedStep;
    const e = st.expect.find((x) => x.status === 'failed');
    return `Step ${st.n} failed: ${e ? failPhrase(e) : st.error ?? 'the step could not be done'}.`;
  }
  if (r.status === 'not-run') return `${r.plan.totals.readiness}% of the criteria lines match a known step; ${plural(r.plan.totals.manual, 'line')} ${r.plan.totals.manual === 1 ? 'needs' : 'need'} a person.`;
  return r.context;
}

/**
 * Render the card.
 * @param {Report} r
 * @returns {string}
 */
export function renderCard(r) {
  const t = r.totals;
  const heroN = r.run ? t.passed : r.plan.scenarios.filter((s) => s.automatable).length;
  const heroText = `${heroN}/${t.scenarios}`;
  const heroSize = 150;
  const heroW = textWidth(heroText, heroSize, 900);
  const heroLabel = r.run ? 'scenarios passed' : 'can run unattended';
  const headW = X1 - X0 - Math.max(heroW, textWidth(heroLabel, 20, 400)) - 56;
  const fit = balance(r.headline, fitText(r.headline, { maxWidth: headW, maxSize: 60, minSize: 40, maxLines: 2, weight: 800 }), headW);
  const lh = Math.round(fit.size * 1.06);
  const headTop = 132;
  const head = fit.lines.map((l, i) => `<text x="${X0 - 2}" y="${(headTop + fit.size * 0.78 + i * lh).toFixed(1)}" font-size="${fit.size}" font-weight="800" letter-spacing="-0.015em" fill="${INK}">${esc(l)}</text>`).join('\n');
  const headBottom = headTop + fit.size * 0.78 + (fit.lines.length - 1) * lh;
  const ctx = wrapMeasured(cardContext(r), headW, 20, 400, fit.lines.length === 1 ? 2 : 1);
  const ctxSvg = ctx.lines.map((l, i) => `<text x="${X0}" y="${(headBottom + 38 + i * 27).toFixed(1)}" font-size="20" fill="${KRAFT_INK2}">${esc(l)}</text>`).join('');
  const srcText = ellipsize(r.sources.map((s) => s.replace(/^.*[\\/]/, '')).join(' + '), X1 - X0 - 220, 20, 700);

  const sc = featured(r);
  let board = '';
  if (sc) {
    const top = 330;
    const cardW = 236;
    const cardH = 196;
    const pinY = top + 14;
    // index card with a red top rule and blue ruled lines
    const ruled = [];
    for (let y = top + 52; y < top + cardH - 8; y += 28) ruled.push(`<line x1="${X0}" y1="${y}" x2="${X0 + cardW}" y2="${y}" stroke="#D9E3EE" stroke-width="1"/>`);
    const nameLines = wrapMeasured(sc.name, cardW - 32, 22, 700, 3).lines;
    const cardPinX = X0 + cardW - 26;
    const idText = ellipsize(`${sc.id}  ${sc.feature}`, cardW - 32, 15, 400);
    board += `<rect x="${X0}" y="${top}" width="${cardW}" height="${cardH}" fill="${CARD}" stroke="#000" stroke-opacity="0.15"/>
${ruled.join('')}<line x1="${X0}" y1="${top + 36}" x2="${X0 + cardW}" y2="${top + 36}" stroke="#E5A3A0" stroke-width="1.5"/>
<text x="${X0 + 16}" y="${top + 28}" font-size="15" fill="${INK2}">${esc(idText)}</text>
${nameLines.map((l, i) => `<text x="${X0 + 16}" y="${top + 72 + i * 28}" font-size="22" font-weight="700" fill="${INK}">${esc(l)}</text>`).join('')}
${stamp(sc.status, X0 + 16, top + cardH - 18, 20)}`;
    const steps = pinnedSteps(sc, 5);
    const pw = 148;
    const gap = 16;
    const x0 = X1 - steps.length * pw - (steps.length - 1) * gap;
    const pins = [[cardPinX, pinY]];
    let photos = '';
    let defs = '';
    steps.forEach((st, i) => {
      const x = x0 + i * (pw + gap);
      const cx = x + pw / 2;
      pins.push([cx, pinY]);
      const py = pinY + 12;
      const ph = 82;
      const img = safeImage(st.screenshot ? r.images?.[st.screenshot] : undefined);
      const s = statusStyle(st.status);
      const clip = `c${i}`;
      defs += `<clipPath id="${clip}"><rect x="${x + 8}" y="${py + 8}" width="${pw - 16}" height="${ph}"/></clipPath>`;
      const photo = img
        ? `<image href="${img}" x="${x + 8}" y="${py + 8}" width="${pw - 16}" height="${ph}" preserveAspectRatio="xMinYMin slice" clip-path="url(#${clip})"/>`
        : `<rect x="${x + 8}" y="${py + 8}" width="${pw - 16}" height="${ph}" fill="#E9E3D8"/><text x="${cx}" y="${py + 8 + ph / 2 + 5}" text-anchor="middle" font-size="14" fill="${INK2}">${blankLabel(st)}</text>`;
      const caption = ellipsize(st.describe, pw - 44, 14, 400);
      photos += `<g transform="rotate(${tilt(i)} ${cx} ${pinY})"><rect x="${x}" y="${py}" width="${pw}" height="${ph + 72}" fill="${CARD}" stroke="#000" stroke-opacity="0.16"/>${photo}${st.status === 'failed' ? `<rect x="${x + 9.5}" y="${py + 9.5}" width="${pw - 19}" height="${ph - 3}" fill="none" stroke="${s.color}" stroke-width="3"/>` : ''}
<text x="${x + 10}" y="${py + ph + 32}" font-size="18" font-weight="800" fill="${INK}">${st.n}</text><text x="${x + 32}" y="${py + ph + 31}" font-size="14" fill="${INK}">${esc(caption)}</text>
${stamp(st.status, x + 10, py + ph + 60, 14)}</g>`;
    });
    // red string with a gentle sag between pins
    let d = `M${pins[0][0]} ${pins[0][1]}`;
    for (let i = 1; i < pins.length; i++) {
      const [ax] = pins[i - 1];
      const [bx, by] = pins[i];
      d += ` Q${((ax + bx) / 2).toFixed(1)} ${by + 14} ${bx} ${by}`;
    }
    board = `<defs>${defs}</defs>${board}${photos}<path d="${d}" fill="none" stroke="${STRING}" stroke-width="2.5"/>${pins.map(([x, y]) => pin(x, y)).join('')}`;
  }

  // tally of every scenario as small squares, bottom right
  const sq = 14;
  const tallyW = r.scenarios.length * (sq + 6) - 6;
  const tally = r.scenarios.slice(0, 40).map((s, i) => {
    const c = statusStyle(s.status).color;
    const x = X1 - tallyW + i * (sq + 6);
    return s.status === 'passed' ? `<rect x="${x}" y="${H - 54}" width="${sq}" height="${sq}" fill="${c}"/>` : `<rect x="${x + 1}" y="${H - 53}" width="${sq - 2}" height="${sq - 2}" fill="${s.status === 'failed' ? c : 'none'}" stroke="${c}" stroke-width="2"/>`;
  }).join('');

  const label = `${r.headline}. ${r.context}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
<title>${esc(r.headline)}</title>
<style>${fontFaceCss()}text{font-family:${SANS.replace(/"/g, "'")}}</style>
<rect width="${W}" height="${H}" fill="${KRAFT}"/>
<text x="${X0}" y="88" font-size="24" font-weight="900" letter-spacing="-0.02em" fill="${INK}">${TOOL}</text>
<text x="${X1}" y="87" text-anchor="end" font-size="20" font-weight="700" fill="${INK}">${esc(srcText)}</text>
${head}
${ctxSvg}
<text x="${X1}" y="${headTop + heroSize * 0.74}" text-anchor="end" font-size="${heroSize}" font-weight="900" letter-spacing="-0.04em" fill="${INK}">${esc(heroText)}</text>
<text x="${X1}" y="${headTop + heroSize * 0.74 + 36}" text-anchor="end" font-size="20" fill="${KRAFT_INK2}">${esc(heroLabel)}</text>
${board}
${lockup(X0, H - 40)}
${tally}
</svg>
`;
}
