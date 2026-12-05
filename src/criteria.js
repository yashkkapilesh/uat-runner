// Acceptance criteria in Markdown: a heading per criterion (or story), Given/When/Then as bullets,
// numbered items or one sentence ("Given ..., when ..., then ..."). Plain bullets under a criterion are
// expected outcomes. Browser-safe.
import { stepKind } from './gherkin.js';

/** @typedef {import('./gherkin.js').RawFeature} RawFeature */
/** @typedef {import('./gherkin.js').RawStep} RawStep */

const KW = /^(given|when|then|and|but)\b[\s,:]*(.*)$/i;

/**
 * Split one sentence that holds several clauses into Given/When/Then parts.
 * "Given I am on the basket page, when I click "Apply", then I should see "Saved""
 * @param {string} text
 * @returns {{keyword: string, text: string}[]}
 */
export function splitSentence(text) {
  // Do not split inside quotes.
  const parts = [];
  let cur = '';
  let q = false;
  const s = text.trim();
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') q = !q;
    if (!q && (ch === ',' || ch === ';')) {
      const rest = s.slice(i + 1).trimStart();
      if (/^(when|then|and|but)\b/i.test(rest)) {
        parts.push(cur.trim());
        cur = '';
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts.map((p) => {
    const m = KW.exec(p);
    return m ? { keyword: cap(m[1]), text: m[2].replace(/[.;]\s*$/, '').trim() } : { keyword: '', text: p.replace(/[.;]\s*$/, '').trim() };
  });
}

/** @param {string} s */
function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

/**
 * Parse acceptance criteria written in Markdown.
 * @param {string} text
 * @param {string} [file]
 * @returns {RawFeature}
 */
export function parseCriteria(text, file = 'criteria.md') {
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/);
  /** @type {RawFeature} */
  const feature = { name: '', description: '', tags: [], file, line: 0, scenarios: [], source: 'markdown' };
  /** @type {{name: string, line: number, tags: string[], steps: RawStep[]}|null} */
  let cur = null;
  /** @type {'given'|'when'|'then'} */
  let prev = 'given';
  let inFence = false;
  const desc = [];
  const flush = () => {
    if (cur && cur.steps.length) feature.scenarios.push(cur);
    cur = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const ln = i + 1;
    if (line.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence || !line) continue;
    let m;
    if ((m = /^#\s+(.+)$/.exec(line))) {
      if (!feature.name) {
        feature.name = stripMd(m[1]);
        feature.line = ln;
      }
      continue;
    }
    if ((m = /^#{2,6}\s+(.+)$/.exec(line))) {
      flush();
      const name = stripMd(m[1]).replace(/^(?:AC|Acceptance criteri(?:on|a)|Scenario|Criterion)\s*[\d.]*\s*[:.)-]\s*/i, '');
      cur = { name: name || `Criterion at line ${ln}`, line: ln, tags: [], steps: [] };
      prev = 'given';
      continue;
    }
    const item = /^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/.exec(line);
    if (!item) {
      if (!cur) desc.push(stripMd(line));
      else if (/^(given|when|then)\b/i.test(line)) addClauses(stripMd(line), ln);
      continue;
    }
    if (!cur) cur = { name: `Criterion at line ${ln}`, line: ln, tags: [], steps: [] };
    addClauses(stripMd(item[1]), ln);
  }
  flush();
  feature.description = desc.join(' ');
  if (!feature.name) feature.name = file.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
  return feature;

  /**
   * @param {string} text
   * @param {number} ln
   */
  function addClauses(text, ln) {
    if (!cur) return;
    for (const c of splitSentence(text)) {
      if (!c.text) continue;
      const keyword = c.keyword || (prev === 'then' || !cur.steps.length ? 'Then' : 'And');
      const kind = c.keyword ? stepKind(c.keyword, prev) : 'then';
      prev = kind;
      cur.steps.push({ keyword: c.keyword || keyword, kind, text: c.text, line: ln });
    }
  }
}

/**
 * Strip inline Markdown emphasis and code ticks, keep the words.
 * @param {string} s
 */
export function stripMd(s) {
  return s.replace(/`([^`]*)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$|[.,;])/g, '$1$2').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
}
