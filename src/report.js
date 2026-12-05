// Join a plan with a run's results into one report model: per-step and per-scenario status, totals,
// the finding used as the headline, the sign-off recommendation and the badge. Browser-safe.
import { badge } from './render/badge.js';

/**
 * @typedef {'passed'|'failed'|'manual'|'skipped'|'not-run'} Status
 * @typedef {{status: Status, error?: string}} CheckResult
 * @typedef {{n: number, status: Status, startedAt?: string, ms?: number, error?: string, screenshot?: string, expect?: CheckResult[]}} StepResult
 * @typedef {{id: string, name: string, status?: Status, startedAt?: string, ms?: number, video?: string, steps: StepResult[]}} ScenarioResult
 * @typedef {{tool: string, version: string, startedAt: string, finishedAt: string, baseUrl: string, browser: string, viewport: string, environment?: string, tester?: string, scenarios: ScenarioResult[]}} Run
 * @typedef {import('./plan.js').ScriptStep & {status: Status, startedAt?: string, ms?: number, error?: string, screenshot?: string, expect: (import('./plan.js').Expectation & CheckResult)[]}} ReportStep
 * @typedef {Omit<import('./plan.js').Scenario, 'steps'> & {status: Status, startedAt?: string, ms?: number, video?: string, failedStep?: ReportStep, steps: ReportStep[]}} ReportScenario
 * @typedef {{scenarios: number, passed: number, failed: number, manual: number, notRun: number, steps: number, stepsPassed: number, stepsFailed: number, stepsManual: number, stepsSkipped: number, passRate: number, ms: number}} Totals
 * @typedef {{version: string, mode: 'run'|'plan', plan: import('./plan.js').Plan, run: Run|null, sources: string[], scenarios: ReportScenario[], totals: Totals, status: 'passed'|'failed'|'needs-review'|'not-run', headline: string, context: string, signoff: {recommendation: string, detail: string}, badge: ReturnType<typeof badge>, commentary?: string, images?: Record<string, string>}} Report
 */

/**
 * Status of a scenario from its steps.
 * @param {{status: Status, expect: {status: Status}[]}[]} steps
 * @returns {Status}
 */
export function scenarioStatus(steps) {
  if (!steps.length || steps.every((s) => s.status === 'not-run')) return 'not-run';
  if (steps.some((s) => s.status === 'failed' || s.expect.some((e) => e.status === 'failed'))) return 'failed';
  if (steps.some((s) => s.status === 'manual' || s.expect.some((e) => e.status === 'manual'))) return 'manual';
  return 'passed';
}

/**
 * @param {number} ms
 */
export function fmtSeconds(ms) {
  return ms >= 60000 ? `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s` : `${(ms / 1000).toFixed(1)}s`;
}

/** @param {number} n @param {string} one @param {string} [many] */
export function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Build the report.
 * @param {import('./plan.js').Plan} plan
 * @param {Run|null} run
 * @param {{version?: string}} [opts]
 * @returns {Report}
 */
export function buildReport(plan, run, opts = {}) {
  const byId = new Map((run?.scenarios ?? []).map((s) => [s.id, s]));
  const byName = new Map((run?.scenarios ?? []).map((s) => [s.name, s]));
  /** @type {ReportScenario[]} */
  const scenarios = plan.scenarios.map((sc) => {
    const res = (byName.get(sc.name)?.id === sc.id ? byName.get(sc.name) : undefined) ?? byName.get(sc.name) ?? byId.get(sc.id);
    const steps = sc.steps.map((st) => {
      const r = res?.steps.find((x) => x.n === st.n);
      /** @type {Status} */
      const status = r ? r.status : 'not-run';
      return {
        ...st, status, startedAt: r?.startedAt, ms: r?.ms, error: r?.error, screenshot: r?.screenshot,
        expect: st.expect.map((e, i) => ({ ...e, status: /** @type {Status} */ (r?.expect?.[i]?.status ?? (r ? (status === 'skipped' ? 'skipped' : e.manual ? 'manual' : status) : 'not-run')), error: r?.expect?.[i]?.error })),
      };
    });
    const status = scenarioStatus(steps);
    const failedStep = steps.find((s) => s.status === 'failed' || s.expect.some((e) => e.status === 'failed'));
    return { ...sc, steps, status, startedAt: res?.startedAt, ms: res?.ms, video: res?.video, failedStep };
  });
  const allSteps = scenarios.flatMap((s) => s.steps);
  const count = (/** @type {Status} */ st) => scenarios.filter((s) => s.status === st).length;
  /** @type {Totals} */
  const totals = {
    scenarios: scenarios.length,
    passed: count('passed'),
    failed: count('failed'),
    manual: count('manual'),
    notRun: count('not-run'),
    steps: allSteps.length,
    stepsPassed: allSteps.filter((s) => s.status === 'passed').length,
    stepsFailed: allSteps.filter((s) => s.status === 'failed').length,
    stepsManual: allSteps.filter((s) => s.status === 'manual').length,
    stepsSkipped: allSteps.filter((s) => s.status === 'skipped').length,
    passRate: scenarios.length ? Math.round((count('passed') / scenarios.length) * 100) : 0,
    ms: scenarios.reduce((n, s) => n + (s.ms ?? 0), 0),
  };
  const mode = run ? 'run' : 'plan';
  const status = !run || totals.notRun === totals.scenarios ? 'not-run' : totals.failed ? 'failed' : totals.manual || totals.notRun ? 'needs-review' : 'passed';
  const { headline, context } = story(plan, scenarios, totals, status);
  const sources = plan.features.map((f) => f.file);
  return {
    version: opts.version ?? '0.0.0', mode, plan, run, sources, scenarios, totals, status, headline, context,
    signoff: signoff(status, totals),
    badge: badge(totals, status),
  };
}

/**
 * The finding as a title, plus one sentence of context.
 * @param {import('./plan.js').Plan} plan
 * @param {ReportScenario[]} scenarios
 * @param {Totals} t
 * @param {string} status
 */
export function story(plan, scenarios, t, status) {
  const human = t.manual ? `, ${plural(t.manual, 'scenario')} ${t.manual === 1 ? 'needs' : 'need'} a human check` : '';
  if (status === 'not-run') {
    const auto = plan.scenarios.filter((s) => s.automatable).length;
    return {
      headline: auto === t.scenarios ? `All ${plural(t.scenarios, 'scenario')} can run unattended` : `${t.scenarios - auto} of ${t.scenarios} scenarios need a human tester`,
      context: `${plural(t.steps, 'tester step')} from ${plural(plan.features.length, 'source')}; ${plan.totals.readiness}% of the Given/When/Then lines match a known step, ${plural(plan.totals.manual, 'line')} ${plan.totals.manual === 1 ? 'needs' : 'need'} a person.`,
    };
  }
  if (status === 'failed') {
    const first = /** @type {ReportScenario} */ (scenarios.find((s) => s.status === 'failed'));
    const fs = first.failedStep;
    const exp = fs?.expect.find((e) => e.status === 'failed');
    const what = exp ? failPhrase(exp) : `could not ${fs ? fs.describe.charAt(0).toLowerCase() + fs.describe.slice(1) : 'run'}`;
    return {
      headline: `${t.failed} of ${t.scenarios} scenarios failed UAT`,
      context: `"${first.name}" failed at step ${fs?.n ?? '?'}: ${what}. ${t.passed} passed${human}.`,
    };
  }
  if (status === 'needs-review') {
    return {
      headline: `${t.passed} of ${t.scenarios} scenarios passed; ${t.manual + t.notRun} need a person`,
      context: `No automated check failed. ${plural(t.stepsManual, 'step')} could not be done unattended and must be checked by hand before sign-off.`,
    };
  }
  return {
    headline: `All ${plural(t.scenarios, 'scenario')} passed UAT`,
    context: `${plural(t.stepsPassed, 'step')} ran unattended in ${fmtSeconds(t.ms)} with a screenshot for each; ready for business sign-off.`,
  };
}

/**
 * Plain words for a failed check.
 * @param {{check: import('./steps.js').Action|null, text: string}} e
 */
export function failPhrase(e) {
  const c = e.check;
  if (!c) return `"${e.text}" was not confirmed`;
  const [x, y] = c.args;
  switch (c.type) {
    case 'see': return `"${x}" was not shown`;
    case 'notSee': return `"${x}" was still shown`;
    case 'count': return `"${y}" did not appear ${x} times`;
    case 'title': return `the page title did not contain "${x}"`;
    case 'url': return `the address did not contain "${x}"`;
    case 'value': return `"${x}" did not hold "${y}"`;
    default: return `"${e.text}" was not true`;
  }
}

/**
 * @param {string} status
 * @param {Totals} t
 */
export function signoff(status, t) {
  if (status === 'failed') return { recommendation: 'Not ready for sign-off', detail: `${plural(t.failed, 'scenario')} failed. Fix and rerun, or record an accepted exception below.` };
  if (status === 'needs-review') return { recommendation: 'Ready once the manual checks are signed', detail: `Every automated check passed. ${plural(t.stepsManual, 'manual step')} must be confirmed by the tester.` };
  if (status === 'passed') return { recommendation: 'Ready for sign-off', detail: 'Every scenario passed with screenshot evidence.' };
  return { recommendation: 'Not run yet', detail: 'This is the UAT script. Run it (uat-runner run) or work through it by hand, then sign.' };
}
