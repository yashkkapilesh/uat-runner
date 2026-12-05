# Contributing to uat-runner

Thanks for helping make UAT less manual. Step phrases, criteria checks, parser edge cases, bug reports and docs are all welcome.

## Dev setup

```bash
git clone https://github.com/yashkkapilesh/uat-runner
cd uat-runner
node --version          # >= 20; there are no dependencies to install
npm test                # node --test (the live-browser test is skipped if Playwright is missing)
npm run lint            # syntax + project rules (browser safety, no eval, no trailing whitespace)
node bin/uat-runner.js demo
node bin/uat-runner.js demo-app   # the demo shop at http://127.0.0.1:4178
```

To run the live tests and re-record the example run you need Playwright somewhere Node can find it (`npm install --no-save playwright && npx playwright install chromium`). It is an optional peer, never a dependency.

After any change that affects output, regenerate the committed examples and review the diff:

```bash
node scripts/build-examples.js          # re-render from the recorded run (CI checks this)
node scripts/build-examples.js --run    # re-record the run against the demo shop first
git diff examples/
```

## Project layout

```
bin/uat-runner.js        CLI entry
src/gherkin.js           Gherkin parser: Background, Rule, Scenario Outline + Examples, tables, doc strings
src/criteria.js          Markdown acceptance criteria: headings, bullets, one-sentence Given/When/Then
src/steps.js             the step vocabulary (pattern -> action or check)
src/rules.js             checks on the criteria themselves
src/plan.js              criteria -> numbered tester steps with expected results
src/report.js            plan + run results -> statuses, headline, sign-off, badge
src/codegen.js           plan -> Playwright Test spec files
src/render/*             HTML evidence pack, SVG card, terminal, Markdown, badge, theme, fonts
src/node/*               Node-only: CLI, runner, Playwright loader, demo server, files, LLM client
examples/demo-app/       the Larder demo shop (one deliberate bug)
skill/uat-runner/        Agent Skill
```

Everything under `src/` except `src/node/` stays browser-safe: no `node:` imports, no network, no HTML-string DOM sinks. The lint script enforces this.

## How to add a step phrase

A step is one entry in `STEPS` in `src/steps.js`:

```js
{ id: 'click', role: 'action', example: 'I click "Add to basket"',
  describe: 'Click the button or link with this name, else the text.',
  re: /^I (?:click|press|tap)(?: on)?(?: the)? "([^"]*)"$/i, map: (m) => [m[1]] },
```

- `role: 'action'` steps become numbered tester steps; `role: 'check'` steps become expected results.
- A new action type also needs a line in `describeAction` (steps.js), `actionCode` (codegen.js) and `doAction` or `doCheck` (node/runner.js).
- Order matters: put specific patterns before general ones (`notSee` before `see`).
- Add tests for "matches" and "does not match" in `test/engine.test.js`.

## How to add a criteria check

Add an object to `RULES` in `src/rules.js` with `id`, `title`, `severity` (`error`, `warning` or `info`), `description`, `fix` and `check(scenario)` returning `{line, message}` hits. It must be deterministic: no network, no LLM. Add a test that fires and one that does not.

## Recording the terminal demo

`docs/demo.tape` is a [vhs](https://github.com/charmbracelet/vhs) script: `vhs docs/demo.tape` writes `docs/demo.gif`.

## Pull requests

Small and focused, with tests. Example data must be invented (`.example` domains, no real names). By contributing you agree your work is released under the MIT licence.
