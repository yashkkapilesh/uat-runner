// Public API (browser-safe): parse criteria, build a UAT plan, generate Playwright tests, build reports.
export const VERSION = '0.1.0';
export { parseGherkin } from './gherkin.js';
export { parseCriteria, splitSentence } from './criteria.js';
export { STEPS, matchStep, normalise, pagePath, describeAction } from './steps.js';
export { RULES, VAGUE, lint } from './rules.js';
export { buildPlan, parseFile, toScript, LIMITS } from './plan.js';
export { buildReport, scenarioStatus, failPhrase, fmtSeconds } from './report.js';
export { generateSpec, specFileName } from './codegen.js';

/** @typedef {import('./report.js').Report} Report */
/** @typedef {import('./plan.js').Plan} Plan */
