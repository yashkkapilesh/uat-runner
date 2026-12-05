// Gherkin parser: Feature, Background, Rule, Scenario, Scenario Outline / Template with Examples,
// Given/When/Then/And/But/*, tags, comments, doc strings and data tables. Browser-safe, no eval.

/**
 * @typedef {{keyword: string, kind: 'given'|'when'|'then', text: string, line: number, table?: string[][], doc?: string}} RawStep
 * @typedef {{name: string, line: number, tags: string[], steps: RawStep[], outline?: string}} RawScenario
 * @typedef {{name: string, description: string, tags: string[], file: string, line: number, scenarios: RawScenario[], source: 'gherkin'|'markdown'}} RawFeature
 */

const STEP_RE = /^(Given|When|Then|And|But|\*)\s+(.*)$/;
const SCENARIO_RE = /^(Scenario Outline|Scenario Template|Scenario|Example):\s*(.*)$/;

/**
 * Split a Gherkin table row into trimmed cells, honouring \| escapes.
 * @param {string} line
 * @returns {string[]}
 */
export function tableRow(line) {
  const t = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells = [];
  let cur = '';
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '\\' && (t[i + 1] === '|' || t[i + 1] === '\\')) {
      cur += t[++i];
    } else if (t[i] === '|') {
      cells.push(cur.trim());
      cur = '';
    } else cur += t[i];
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Resolve And/But/* to the kind of the previous step.
 * @param {string} keyword
 * @param {'given'|'when'|'then'} prev
 * @returns {'given'|'when'|'then'}
 */
export function stepKind(keyword, prev) {
  const k = keyword.toLowerCase();
  if (k === 'given' || k === 'when' || k === 'then') return k;
  return prev;
}

/**
 * Parse a .feature file.
 * @param {string} text
 * @param {string} [file]
 * @returns {RawFeature}
 */
export function parseGherkin(text, file = 'feature') {
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/);
  /** @type {RawFeature} */
  const feature = { name: '', description: '', tags: [], file, line: 0, scenarios: [], source: 'gherkin' };
  /** @type {RawStep[]} */
  let background = [];
  /** @type {string[]} */
  let pendingTags = [];
  /** @type {{name: string, line: number, tags: string[], steps: RawStep[], outline: boolean, examples: {header: string[], rows: string[][], name: string}[]}|null} */
  let cur = null;
  /** @type {'none'|'feature'|'background'|'scenario'|'examples'} */
  let mode = 'none';
  /** @type {'given'|'when'|'then'} */
  let prevKind = 'given';
  /** @type {{header: string[], rows: string[][], name: string}|null} */
  let examples = null;
  /** @type {RawStep|null} */
  let lastStep = null;
  const desc = [];
  /** @type {RawScenario[]} */
  const out = [];

  const flush = () => {
    if (!cur) return;
    if (!cur.outline || !cur.examples.length) {
      out.push({ name: cur.name, line: cur.line, tags: cur.tags, steps: cur.steps });
    } else {
      for (const ex of cur.examples) {
        ex.rows.forEach((row, ri) => {
          /** @param {string} s */
          const sub = (s) => s.replace(/<([^<>]+)>/g, (m, k) => {
            const i = ex.header.indexOf(k.trim());
            return i >= 0 ? (row[i] ?? '') : m;
          });
          const label = row.join(', ');
          out.push({
            name: `${sub(cur.name)}${cur.name.includes('<') ? '' : ` (${label})`}`,
            line: cur.line,
            tags: cur.tags,
            outline: `${ex.name ? `${ex.name}: ` : ''}row ${ri + 1}`,
            steps: cur.steps.map((s) => ({ ...s, text: sub(s.text), table: s.table?.map((r) => r.map(sub)), doc: s.doc === undefined ? undefined : sub(s.doc) })),
          });
        });
      }
    }
    cur = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    const ln = i + 1;
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('"""') || line.startsWith('```')) {
      const fence = line.slice(0, 3);
      const body = [];
      while (++i < lines.length && !lines[i].trim().startsWith(fence)) body.push(lines[i].trim());
      if (lastStep) lastStep.doc = body.join('\n');
      continue;
    }
    if (line.startsWith('@')) {
      pendingTags.push(...line.split(/\s+/).filter((t) => t.startsWith('@')));
      continue;
    }
    if (line.startsWith('|')) {
      const row = tableRow(line);
      if (mode === 'examples' && examples) {
        if (!examples.header.length) examples.header = row;
        else examples.rows.push(row);
      } else if (lastStep) {
        (lastStep.table ??= []).push(row);
      }
      continue;
    }
    let m;
    if ((m = /^Feature:\s*(.*)$/.exec(line))) {
      feature.name = m[1].trim();
      feature.tags = pendingTags;
      feature.line = ln;
      pendingTags = [];
      mode = 'feature';
      continue;
    }
    if (/^Rule:/.test(line)) {
      flush();
      mode = 'feature';
      continue;
    }
    if (/^Background:/.test(line)) {
      flush();
      mode = 'background';
      background = [];
      prevKind = 'given';
      lastStep = null;
      continue;
    }
    if ((m = SCENARIO_RE.exec(line))) {
      flush();
      cur = { name: m[2].trim() || `Scenario at line ${ln}`, line: ln, tags: [...feature.tags, ...pendingTags], steps: [...background], outline: /Outline|Template/.test(m[1]), examples: [] };
      pendingTags = [];
      mode = 'scenario';
      prevKind = 'given';
      lastStep = null;
      continue;
    }
    if ((m = /^(Examples|Scenarios):\s*(.*)$/.exec(line))) {
      if (cur) {
        examples = { header: [], rows: [], name: m[2].trim() };
        cur.examples.push(examples);
        cur.outline = true;
      }
      pendingTags = [];
      mode = 'examples';
      continue;
    }
    if ((m = STEP_RE.exec(line)) && (mode === 'scenario' || mode === 'background')) {
      const kind = stepKind(m[1], prevKind);
      prevKind = kind;
      /** @type {RawStep} */
      const step = { keyword: m[1] === '*' ? '*' : m[1], kind, text: m[2].trim(), line: ln };
      lastStep = step;
      if (mode === 'background') background.push(step);
      else if (cur) cur.steps.push(step);
      continue;
    }
    if (mode === 'feature') desc.push(line);
  }
  flush();
  feature.description = desc.join(' ');
  feature.scenarios = out;
  if (!feature.name) feature.name = file.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
  return feature;
}
