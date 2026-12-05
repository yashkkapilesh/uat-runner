---
name: uat-runner
description: Turn acceptance criteria (Gherkin .feature files or Markdown "Given/When/Then" criteria) into a numbered UAT script, Playwright tests, or a recorded UAT run with a screenshot per step and a sign-off evidence pack, using the uat-runner CLI. Use when someone asks to "write a UAT script", "turn these acceptance criteria into test steps", "run UAT", "generate Playwright tests from Gherkin", "make an evidence pack for sign-off", "are these acceptance criteria testable?", or shares a .feature file or user stories with acceptance criteria.
---

# uat-runner: from acceptance criteria to a recorded UAT run

Results come from code, not from you. Run the CLI first so the same criteria always give the same script and the same run gives the same verdict, then add your judgement on top. Never invent a pass, a screenshot or a timestamp.

## 1. Plan (always works, no browser needed)

```bash
npx -y uat-runner plan criteria.feature stories.md                 # terminal summary
npx -y uat-runner plan criteria.feature stories.md -f md -o uat.md # UAT script for a ticket or wiki
npx -y uat-runner plan criteria.feature stories.md -f json         # full plan for you to read
```

`uat-runner steps` lists the phrases it understands (open a page, fill a field, select, check, click, press a key, wait, see / not see text, count, title, URL, field value). Lines that match nothing become manual steps for a human tester.

## 2. Run (only if the user has the app running and wants it)

```bash
npx -y uat-runner run criteria.feature --base-url http://localhost:3000 --tester "Name"
```

This needs Playwright installed in the user's project (`npm install --save-dev playwright && npx playwright install chromium`). If it is missing the CLI says so and exits 2: tell the user, offer the plan or `generate` instead. Output: `uat-evidence/evidence.html` (the evidence pack), `run.json`, `evidence.md`, `card.svg`, `screenshots/`. Exit 1 means a scenario failed.

`npx -y uat-runner generate criteria.feature --out-dir tests/uat` writes Playwright Test specs instead, for teams that run their own test suite.

If `npx` cannot reach the registry but the repository is available locally, run `node <repo>/bin/uat-runner.js` (zero dependencies, Node >= 20).

## 3. Read the JSON (`-f json`)

`headline`, `context`, `status` (passed | failed | needs-review | not-run), `totals` (scenarios, passed, failed, manual, stepsPassed, passRate), `scenarios[]` with `steps[]` (`describe`, `status`, `error`, `expect[]` with `describe`, `status`, `error`), `failedStep`, `plan.findings[]` (`ruleId`, `severity`, `message`, `fix`, `file`, `line`), `signoff.recommendation`.

## 4. Write your commentary

- Lead with the verdict and the sign-off recommendation, in the tool's words.
- For each failed scenario: the step, what was expected, what happened, and the most likely cause in the product (not the tester). Suggest the smallest fix and what to rerun.
- List the manual steps a person must still check.
- From `plan.findings`, rewrite vague outcomes as observable facts (a message, a value, a page, a time limit), and suggest known step phrases for manual lines that could be automated.
- Critique the product and the criteria, never people.

## Fallback if the CLI is not available

Write the UAT script by hand from the criteria: number each Given/When as a tester step, attach the following Then lines as expected results, mark anything not observable as "check by hand", and add a sign-off block (tested by, business owner, date, accept / accept with conditions / reject). Say clearly that nothing was run.
