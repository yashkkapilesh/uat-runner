// Checks on the acceptance criteria themselves. Each rule is a small pure function over one scenario;
// add one to RULES (with tests) to extend. Browser-safe.

/**
 * @typedef {'error'|'warning'|'info'} Severity
 * @typedef {{ruleId: string, severity: Severity, scenarioId: string, file: string, line: number, message: string, fix: string}} Finding
 * @typedef {{id: string, title: string, severity: Severity, description: string, fix: string, check: (s: import('./plan.js').Scenario) => {line: number, message: string}[]}} Rule
 */

/** Words that make an outcome impossible to pass or fail. */
export const VAGUE = ['correctly', 'properly', 'as expected', 'works', 'working', 'fast', 'quickly', 'quick', 'easy', 'easily', 'intuitive', 'user-friendly', 'user friendly', 'seamless', 'seamlessly', 'appropriate', 'appropriately', 'reasonable', 'nice', 'good', 'better', 'smooth', 'etc', 'and so on', 'clean', 'simple'];
const VAGUE_RE = new RegExp(`\\b(${VAGUE.map((v) => v.replace(/[-]/g, '[- ]')).join('|')})\\b`, 'i');

/** @type {Rule[]} */
export const RULES = [
  {
    id: 'no-outcome', title: 'No expected result', severity: 'error',
    description: 'The scenario has no Then step, so nothing can pass or fail.',
    fix: 'Add a Then step that names what the tester should see.',
    check: (s) => (s.raw.some((r) => r.kind === 'then') ? [] : [{ line: s.line, message: `"${s.name}" has no expected result` }]),
  },
  {
    id: 'no-action', title: 'No user action', severity: 'warning',
    description: 'The scenario has no When step: it describes a state, not something the user does.',
    fix: 'Add the When step that triggers the behaviour under test.',
    check: (s) => (s.raw.some((r) => r.kind === 'when') || !s.raw.length ? [] : [{ line: s.line, message: `"${s.name}" has no When step` }]),
  },
  {
    id: 'vague-outcome', title: 'Vague expected result', severity: 'warning',
    description: `A Then step uses a word a tester cannot verify (${VAGUE.slice(0, 6).join(', ')}, ...).`,
    fix: 'Replace it with an observable fact: a message, a value, a page, a time limit in seconds.',
    check: (s) => s.raw.filter((r) => r.kind === 'then' && VAGUE_RE.test(r.text.replace(/"[^"]*"/g, ''))).map((r) => ({ line: r.line, message: `"${r.text}" uses "${(VAGUE_RE.exec(r.text.replace(/"[^"]*"/g, '')) ?? [''])[0]}"` })),
  },
  {
    id: 'manual-step', title: 'Needs a human tester', severity: 'info',
    description: 'The step matches no known phrase, so the runner cannot do it unattended.',
    fix: 'Rephrase with a known step (uat-runner steps), or keep it as a manual check.',
    check: (s) => s.raw.filter((r) => !r.match).map((r) => ({ line: r.line, message: `"${r.text}" is a manual step` })),
  },
  {
    id: 'long-scenario', title: 'Long scenario', severity: 'warning',
    description: 'More than 12 steps: hard to sign off and slow to rerun.',
    fix: 'Split it into scenarios that each prove one thing; move setup into Background.',
    check: (s) => (s.raw.length > 12 ? [{ line: s.line, message: `"${s.name}" has ${s.raw.length} steps` }] : []),
  },
  {
    id: 'then-before-when', title: 'Outcome before action', severity: 'info',
    description: 'A Then step comes before any action, so it checks the starting state.',
    fix: 'Use Given for the starting state, or move the check after the When.',
    check: (s) => {
      const firstAction = s.raw.findIndex((r) => r.kind !== 'then');
      const firstThen = s.raw.findIndex((r) => r.kind === 'then');
      return firstThen >= 0 && (firstAction < 0 || firstThen < firstAction) && s.raw.length > 1 ? [{ line: s.raw[firstThen].line, message: `"${s.raw[firstThen].text}" comes before any action` }] : [];
    },
  },
];

/**
 * Run every rule over a list of scenarios. Also flags duplicate scenario names per feature.
 * @param {import('./plan.js').Scenario[]} scenarios
 * @param {Rule[]} [rules]
 * @returns {Finding[]}
 */
export function lint(scenarios, rules = RULES) {
  /** @type {Finding[]} */
  const out = [];
  const seen = new Map();
  for (const s of scenarios) {
    for (const r of rules) {
      for (const hit of r.check(s)) out.push({ ruleId: r.id, severity: r.severity, scenarioId: s.id, file: s.file, line: hit.line, message: hit.message, fix: r.fix });
    }
    const key = `${s.file}\u0000${s.name}`;
    if (seen.has(key) && !s.outline) out.push({ ruleId: 'duplicate-name', severity: 'warning', scenarioId: s.id, file: s.file, line: s.line, message: `"${s.name}" is used twice`, fix: 'Give every scenario a unique name so sign-off is unambiguous.' });
    seen.set(key, true);
  }
  const rank = { error: 0, warning: 1, info: 2 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || a.scenarioId.localeCompare(b.scenarioId, 'en', { numeric: true }) || a.line - b.line);
}
