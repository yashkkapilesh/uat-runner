import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseGherkin, parseCriteria, splitSentence, matchStep, normalise, pagePath, describeAction,
  buildPlan, toScript, lint, buildReport, scenarioStatus, failPhrase, generateSpec, specFileName,
} from '../src/index.js';

const read = (f) => ({ file: f, text: readFileSync(new URL(`../${f}`, import.meta.url), 'utf8') });
const demoPlan = () => buildPlan([read('examples/checkout.feature'), read('examples/account.md')]);

test('gherkin: feature, background merged into every scenario, tags inherited', () => {
  const f = parseGherkin(read('examples/checkout.feature').text, 'checkout.feature');
  assert.equal(f.name, 'Basket and checkout');
  assert.equal(f.scenarios.length, 4);
  assert.equal(f.scenarios[0].steps[0].text, 'I am on the home page');
  assert.deepEqual(f.scenarios[0].tags, ['@shop']);
});

test('gherkin: scenario outline expands one scenario per example row with substitution', () => {
  const f = parseGherkin(read('examples/checkout.feature').text);
  const rows = f.scenarios.filter((s) => s.outline);
  assert.equal(rows.length, 2);
  assert.match(rows[1].name, /\(welcome10\)$/);
  assert.ok(rows[1].steps.some((s) => s.text === 'I fill in "Promo code" with "welcome10"'));
});

test('gherkin: And/But take the kind of the previous step', () => {
  const f = parseGherkin('Feature: x\nScenario: y\nGiven a\nAnd b\nWhen c\nThen d\nBut e\n');
  assert.deepEqual(f.scenarios[0].steps.map((s) => s.kind), ['given', 'given', 'when', 'then', 'then']);
});

test('gherkin: data tables, doc strings, comments and escaped pipes', () => {
  const f = parseGherkin('Feature: x\n# comment\nScenario: y\nGiven rows\n| a \\| b | c |\nWhen text\n"""\nhello\n"""\nThen ok\n');
  const s = f.scenarios[0].steps;
  assert.deepEqual(s[0].table, [['a | b', 'c']]);
  assert.equal(s[1].doc, 'hello');
  assert.equal(s.length, 3);
});

test('gherkin: missing Feature line falls back to the file name', () => {
  assert.equal(parseGherkin('Scenario: a\nGiven b', 'dir/login-flow.feature').name, 'login-flow');
});

test('criteria: headings become scenarios, bullets become steps, AC prefixes stripped', () => {
  const f = parseCriteria(read('examples/account.md').text, 'account.md');
  assert.equal(f.name, 'Sign in');
  assert.deepEqual(f.scenarios.map((s) => s.name), ['Sign in with valid details', 'A wrong password shows a clear error', 'The sign-in form is pleasant to use']);
});

test('criteria: one-sentence Given/When/Then is split outside quotes only', () => {
  const parts = splitSentence('Given I am on the basket page, when I fill in "A, then B" with "x", then I should see "Saved".');
  assert.deepEqual(parts.map((p) => p.keyword), ['Given', 'When', 'Then']);
  assert.equal(parts[1].text, 'I fill in "A, then B" with "x"');
});

test('criteria: plain bullets are expected outcomes', () => {
  const f = parseCriteria('## AC1: Thing\n- Given I am on the home page\n- The banner is red\n');
  assert.equal(f.scenarios[0].steps[1].kind, 'then');
});

test('criteria: numbered lists and checkboxes are read', () => {
  const f = parseCriteria('## Story\n1. Given I am on the home page\n2. [x] When I click "Go"\n3. Then I should see "Done"\n');
  assert.equal(f.scenarios[0].steps.length, 3);
  assert.equal(f.scenarios[0].steps[1].text, 'I click "Go"');
});

test('steps: actions are matched with their arguments', () => {
  assert.deepEqual(matchStep('I fill in "Email" with "a@b.example"'), { type: 'fill', args: ['Email', 'a@b.example'], role: 'action' });
  assert.deepEqual(matchStep('I enter "WELCOME10" into "Promo code"'), { type: 'fill', args: ['Promo code', 'WELCOME10'], role: 'action' });
  assert.deepEqual(matchStep('I select "Tomorrow" from "Slot"'), { type: 'select', args: ['Slot', 'Tomorrow'], role: 'action' });
  assert.equal(matchStep('I click the "Apply" button')?.type, 'click');
  assert.equal(matchStep('I press the "Enter" key')?.type, 'press');
  assert.equal(matchStep('I am on the basket page')?.args[0], 'basket');
});

test('steps: checks are matched, negative before positive', () => {
  assert.equal(matchStep('I should see "Saved"')?.type, 'see');
  assert.equal(matchStep('I should not see "Error"')?.type, 'notSee');
  assert.deepEqual(matchStep('I should see 3 "Add to basket"')?.args, ['3', 'Add to basket']);
  assert.equal(matchStep('the URL should contain "/done"')?.type, 'url');
  assert.equal(matchStep('the page title should be "Basket"')?.type, 'title');
  assert.deepEqual(matchStep('"Promo code" should have the value "X"')?.args, ['Promo code', 'X']);
});

test('steps: other subjects are normalised to I', () => {
  assert.equal(normalise('the user clicks "Save".'), 'I click "Save"');
  assert.equal(normalise('The customer should see "Hi"'), 'I should see "Hi"');
  assert.equal(matchStep('they see "Done"')?.type, 'see');
});

test('steps: vague or unknown steps do not match', () => {
  assert.equal(matchStep('the page loads quickly'), null);
  assert.equal(matchStep('I feel happy'), null);
  assert.equal(matchStep('I click Save'), null);
});

test('steps: page names become paths', () => {
  assert.equal(pagePath('home'), '/');
  assert.equal(pagePath('sign in'), '/sign-in');
  assert.equal(pagePath('/a/b'), '/a/b');
  assert.equal(pagePath('Orders', { orders: '/account/orders' }), '/account/orders');
  assert.equal(describeAction({ type: 'fill', args: ['Email', 'x'] }), 'Type "x" into the "Email" field');
});

test('plan: Then steps attach to the preceding action as expected results', () => {
  const p = demoPlan();
  const s1 = p.scenarios[0];
  assert.equal(s1.steps.length, 3);
  assert.equal(s1.steps[2].expect.length, 2);
  assert.equal(s1.steps[2].expect[0].check?.type, 'see');
});

test('plan: a leading Then gets an observe step', () => {
  const steps = toScript([{ text: 'I should see "Hi"', kind: 'then', keyword: 'Then', line: 1, match: matchStep('I should see "Hi"') }]);
  assert.equal(steps[0].text, 'Observe the page');
  assert.equal(steps[0].expect.length, 1);
});

test('plan: totals and readiness are deterministic', () => {
  const a = demoPlan();
  const b = demoPlan();
  assert.deepEqual(a.totals, b.totals);
  assert.equal(a.totals.scenarios, 7);
  assert.equal(a.totals.manual, 2);
  assert.equal(a.totals.readiness, 95);
  assert.equal(a.scenarios.filter((s) => s.automatable).length, 5);
});

test('plan: input limits are enforced', () => {
  const many = `Feature: x\n${Array.from({ length: 501 }, (_, i) => `Scenario: s${i}\nGiven I am on the home page`).join('\n')}`;
  assert.throws(() => buildPlan([{ file: 'x.feature', text: many }]), /More than 500/);
});

test('rules: vague outcome, no action, no outcome and manual steps are flagged', () => {
  const p = buildPlan([{ file: 'x.feature', text: 'Feature: x\nScenario: a\nGiven I am on the home page\nThen it works correctly\nScenario: b\nGiven I am on the home page\nWhen I click "Go"\n' }]);
  const ids = p.findings.map((f) => f.ruleId);
  assert.ok(ids.includes('vague-outcome'));
  assert.ok(ids.includes('no-action'));
  assert.ok(ids.includes('no-outcome'));
  assert.ok(ids.includes('manual-step'));
  assert.equal(p.findings[0].severity, 'error');
});

test('rules: quoted text does not trigger the vague check', () => {
  const p = buildPlan([{ file: 'x.feature', text: 'Feature: x\nScenario: a\nGiven I am on the home page\nWhen I click "Go"\nThen I should see "Works fast"\n' }]);
  assert.deepEqual(p.findings, []);
});

test('rules: duplicate names flagged but outline rows are not', () => {
  const p = buildPlan([{ file: 'x.feature', text: 'Feature: x\nScenario: a\nWhen I click "Go"\nThen I should see "A"\nScenario: a\nWhen I click "Go"\nThen I should see "A"\n' }]);
  assert.ok(p.findings.some((f) => f.ruleId === 'duplicate-name'));
  assert.ok(!demoPlan().findings.some((f) => f.ruleId === 'duplicate-name'));
  assert.equal(typeof lint, 'function');
});

test('report: plan only is "not run" with a readiness headline', () => {
  const r = buildReport(demoPlan(), null);
  assert.equal(r.status, 'not-run');
  assert.equal(r.headline, '2 of 7 scenarios need a human tester');
  assert.equal(r.signoff.recommendation, 'Not run yet');
});

test('report: recorded demo run has one failing scenario and names it', () => {
  const run = JSON.parse(readFileSync(new URL('../examples/output/run/run.json', import.meta.url), 'utf8'));
  const r = buildReport(buildPlan(run.sources), run);
  assert.equal(r.status, 'failed');
  assert.equal(r.totals.failed, 1);
  assert.equal(r.totals.passed, 4);
  assert.equal(r.totals.manual, 2);
  assert.equal(r.headline, '1 of 7 scenarios failed UAT');
  assert.match(r.context, /welcome10.*step 5.*"Promo WELCOME10 applied" was not shown/);
  assert.equal(r.badge.message, '4/7 passed');
  assert.equal(r.badge.color, 'red');
});

test('report: all passing run is ready for sign-off', () => {
  const plan = buildPlan([{ file: 'x.feature', text: 'Feature: x\nScenario: a\nGiven I am on the home page\nThen I should see "Hi"\n' }]);
  const run = { tool: 'uat-runner', version: '', startedAt: '2026-12-05T10:00:00.000Z', finishedAt: '2026-12-05T10:00:01.000Z', baseUrl: 'http://x', browser: 'chromium', viewport: '1x1', scenarios: [{ id: 'S1', name: 'a', ms: 900, steps: [{ n: 1, status: 'passed', expect: [{ status: 'passed' }] }] }] };
  const r = buildReport(plan, /** @type {any} */ (run));
  assert.equal(r.status, 'passed');
  assert.equal(r.headline, 'All 1 scenario passed UAT');
  assert.equal(r.badge.color, 'brightgreen');
});

test('report: scenario status precedence is failed, manual, passed', () => {
  assert.equal(scenarioStatus([{ status: 'passed', expect: [] }, { status: 'manual', expect: [] }]), 'manual');
  assert.equal(scenarioStatus([{ status: 'manual', expect: [] }, { status: 'passed', expect: [{ status: 'failed' }] }]), 'failed');
  assert.equal(scenarioStatus([]), 'not-run');
  assert.equal(failPhrase({ check: { type: 'url', args: ['/x'] }, text: '' }), 'the address did not contain "/x"');
});

test('codegen: spec file is valid JavaScript and quotes every user string', () => {
  const p = demoPlan();
  const spec = generateSpec(p.features[0], { version: '0.1.0' });
  assert.match(spec, /import \{ test, expect \} from '@playwright\/test';/);
  assert.match(spec, /await \(await target\(page, "Add Oat milk"\)\)\.click\(\);/);
  assert.match(spec, /annotations\.push\(\{ type: 'manual'/);
  assert.equal(specFileName('examples/checkout.feature'), 'checkout.uat.spec.js');
  // strip the import so it can be parsed as a script body
  assert.doesNotThrow(() => new Function(spec.replace(/^import .*$/m, '').replace(/await /g, '')));
});

test('codegen: hostile criteria text cannot break out of strings or comments', () => {
  const p = buildPlan([{ file: 'x.feature', text: 'Feature: x\nScenario: a"); process.exit(1); ("\nGiven I am on the home page\nWhen I click "a\\"); evil(); //"\nThen the thing */ evil() /* happens\n' }]);
  const spec = generateSpec(p.features[0]);
  assert.ok(!/^\s*evil\(\)/m.test(spec));
  assert.doesNotThrow(() => new Function(spec.replace(/^import .*$/m, '').replace(/await /g, '')));
});
