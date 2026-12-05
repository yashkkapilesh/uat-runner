// Build a UAT plan from parsed features: scenarios with numbered tester steps, each with the action to
// take and the expected results to check; plus criteria findings and an automation readiness figure.
// Browser-safe and deterministic.
import { parseGherkin } from './gherkin.js';
import { parseCriteria } from './criteria.js';
import { matchStep, describeAction } from './steps.js';
import { lint } from './rules.js';

/**
 * @typedef {import('./steps.js').Action} Action
 * @typedef {{text: string, kind: 'given'|'when'|'then', keyword: string, line: number, match: (Action & {role: 'action'|'check'})|null}} PlanStepRaw
 * @typedef {{text: string, line: number, check: Action|null, manual: boolean, describe: string}} Expectation
 * @typedef {{n: number, text: string, keyword: string, line: number, action: Action|null, manual: boolean, describe: string, expect: Expectation[]}} ScriptStep
 * @typedef {{id: string, name: string, feature: string, file: string, line: number, tags: string[], outline?: string, raw: PlanStepRaw[], steps: ScriptStep[], automatable: boolean}} Scenario
 * @typedef {{name: string, file: string, description: string, source: 'gherkin'|'markdown', scenarios: Scenario[]}} Feature
 * @typedef {{features: Feature[], scenarios: Scenario[], findings: import('./rules.js').Finding[], totals: {features: number, scenarios: number, steps: number, checks: number, manual: number, automatable: number, readiness: number}, pages: Record<string, string>}} Plan
 */

/** Hard limits on untrusted input. */
export const LIMITS = { scenarios: 500, stepsPerScenario: 200, textChars: 2000 };

/**
 * Parse a file by its name: .feature as Gherkin, anything else as Markdown criteria.
 * @param {string} text
 * @param {string} file
 */
export function parseFile(text, file) {
  return /\.feature$/i.test(file) ? parseGherkin(text, file) : parseCriteria(text, file);
}

/**
 * Group raw steps into numbered tester steps: every Given/When is a step; the Then steps that follow
 * become its expected results. A Then with no step before it gets an "Observe the page" step.
 * @param {PlanStepRaw[]} raw
 * @param {Record<string, string>} pages
 * @returns {ScriptStep[]}
 */
export function toScript(raw, pages = {}) {
  /** @type {ScriptStep[]} */
  const steps = [];
  for (const r of raw) {
    const isCheck = r.kind === 'then' || r.match?.role === 'check';
    if (isCheck && steps.length) {
      const last = /** @type {ScriptStep} */ (steps.at(-1));
      last.expect.push(expectation(r, pages));
      continue;
    }
    if (isCheck) {
      steps.push({ n: steps.length + 1, text: 'Observe the page', keyword: 'Then', line: r.line, action: null, manual: false, describe: 'Look at the page as it is', expect: [expectation(r, pages)] });
      continue;
    }
    const action = r.match && r.match.role === 'action' ? { type: r.match.type, args: r.match.args } : null;
    steps.push({ n: steps.length + 1, text: r.text, keyword: r.keyword, line: r.line, action, manual: !action, describe: action ? describeAction(action, pages) : r.text, expect: [] });
  }
  return steps;
}

/**
 * @param {PlanStepRaw} r
 * @param {Record<string, string>} pages
 * @returns {Expectation}
 */
function expectation(r, pages) {
  const check = r.match && r.match.role === 'check' ? { type: r.match.type, args: r.match.args } : null;
  return { text: r.text, line: r.line, check, manual: !check, describe: check ? describeAction(check, pages) : r.text };
}

/**
 * Build a plan from source files.
 * @param {{text: string, file: string}[]} files
 * @param {{pages?: Record<string, string>}} [opts]
 * @returns {Plan}
 */
export function buildPlan(files, opts = {}) {
  const pages = opts.pages ?? {};
  /** @type {Feature[]} */
  const features = [];
  /** @type {Scenario[]} */
  const all = [];
  for (const f of files) {
    const parsed = parseFile(f.text, f.file);
    /** @type {Feature} */
    const feat = { name: parsed.name, file: f.file, description: parsed.description, source: parsed.source, scenarios: [] };
    for (const s of parsed.scenarios) {
      if (all.length >= LIMITS.scenarios) throw new Error(`More than ${LIMITS.scenarios} scenarios; split the run.`);
      if (s.steps.length > LIMITS.stepsPerScenario) throw new Error(`${f.file}:${s.line} has more than ${LIMITS.stepsPerScenario} steps.`);
      /** @type {PlanStepRaw[]} */
      const raw = s.steps.map((st) => {
        const text = st.text.slice(0, LIMITS.textChars);
        return { text, kind: st.kind, keyword: st.keyword, line: st.line, match: matchStep(text) };
      });
      const steps = toScript(raw, pages);
      const sc = {
        id: `S${all.length + 1}`, name: s.name.slice(0, 300), feature: feat.name, file: f.file, line: s.line, tags: s.tags, outline: s.outline, raw, steps,
        automatable: steps.every((st) => !st.manual && st.expect.every((e) => !e.manual)),
      };
      feat.scenarios.push(sc);
      all.push(sc);
    }
    features.push(feat);
  }
  const rawSteps = all.flatMap((s) => s.raw);
  const manual = rawSteps.filter((r) => !r.match).length;
  const steps = all.reduce((n, s) => n + s.steps.length, 0);
  return {
    features,
    scenarios: all,
    findings: lint(all),
    pages,
    totals: {
      features: features.length,
      scenarios: all.length,
      steps,
      checks: rawSteps.filter((r) => r.kind === 'then').length,
      manual,
      automatable: rawSteps.length - manual,
      readiness: rawSteps.length ? Math.round(((rawSteps.length - manual) / rawSteps.length) * 100) : 0,
    },
  };
}
