# uat-runner

Turn acceptance criteria into a recorded user acceptance test. Give it Gherkin `.feature` files or
Markdown "Given / When / Then" criteria and it writes a numbered UAT script, generates Playwright
tests, runs the steps in a real browser with a screenshot per step, and hands you an evidence pack
with pass/fail per scenario, timestamps and a sign-off block. For BAs, QA and product owners who
still write and run UAT scripts by hand.

[![CI](https://github.com/yashkkapilesh/uat-runner/actions/workflows/ci.yml/badge.svg)](https://github.com/yashkkapilesh/uat-runner/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![UAT: 4/7 passed](https://img.shields.io/badge/UAT-4%2F7%20passed-red)](examples/output/run/evidence.md)

![Share card: 1 of 7 scenarios failed UAT. The failing scenario's index card with five screenshots pinned on red string, the last one tagged FAIL](examples/output/run/card.svg)

![The evidence pack: the finding, key figures and the evidence board of scenario cards and step screenshots](docs/report.png)

## What's New

- **v0.1.0 (2026-12-05)**: first release. Gherkin and Markdown criteria parsers, a 15-pattern step
  vocabulary, criteria checks, UAT scripts, Playwright test generation, a Playwright runner with
  per-step screenshots and video, the HTML evidence pack, share card, badge, a bundled demo shop,
  a GitHub Action, an Agent Skill and optional BYOK LLM commentary. See the [CHANGELOG](CHANGELOG.md).

## Quickstart

```bash
npx uat-runner demo                                         # keyless demo: a recorded run of the bundled shop
npx uat-runner plan checkout.feature stories.md             # the UAT script, no browser needed
npx uat-runner generate checkout.feature --out-dir tests/uat
npx uat-runner run checkout.feature --base-url http://localhost:3000 --tester "Priya Shah"
```

`run` needs Playwright in the project you are testing. It is an optional peer, never a dependency
of uat-runner; without it, `run` explains how to install it and `plan` and `generate` still work:

```bash
npm install --save-dev playwright && npx playwright install chromium
```

From source (Node 20+, zero dependencies):

```bash
git clone https://github.com/yashkkapilesh/uat-runner && cd uat-runner
node bin/uat-runner.js demo
node bin/uat-runner.js run examples/checkout.feature examples/account.md --demo-app   # live, needs Playwright
```

## Sample output

`npx uat-runner demo` replays a real run against the bundled demo shop, which has one deliberate
bug (promo codes are case-sensitive, the criteria say they should not be):

```text

  uat-runner  examples/checkout.feature + examples/account.md
  Run on 5 Dec 2026, 14:02:40 to 14:02:47 UTC. Chromium 158 at 1024x640
  against http://127.0.0.1:4178 (local demo).

  4/7  1 of 7 scenarios failed UAT
  "Promo codes are not case-sensitive (welcome10)" failed at step 5: "Promo
  WELCOME10 applied" was not shown. 4 passed, 2 scenarios need a human check.

      Result   Scenario                                          Steps    Took
  S1  PASS     Add an item to the basket                             3   303ms
  S2  PASS     Promo codes are not case-sensitive (WELCOME10)        5   486ms
  S3  FAIL     Promo codes are not case-sensitive (welcome10)        5    4.5s
               step 5, Click "Apply": "Promo WELCOME10 applied" was not shown
  S4  CHECK    Place an order with a delivery slot                   6   518ms
               by hand, step 6: the receipt email arrives within 5 minutes
  S5  PASS     Sign in with valid details                            4   274ms
  S6  PASS     A wrong password shows a clear error                  4   230ms
  S7  CHECK    The sign-in form is pleasant to use                   1    67ms
               by hand, step 1: The form is intuitive and loads quickly on a…

  Criteria checks  0 errors, 2 warnings, 2 notes
    account.md:16     "The sign-in form is pleasant to use" has no When step
    account.md:18     "The form is intuitive and loads quickly on a phone" uses…

  Sign-off  Not ready for sign-off
  This is a recorded run. Run it live (needs Playwright):
  npx uat-runner run examples/checkout.feature examples/account.md --demo-app

```

The same run as an evidence pack: [examples/output/run/evidence.html](examples/output/run/evidence.html)
(download and open it; it is one self-contained file with the screenshots inside),
[evidence.md](examples/output/run/evidence.md), [run.json](examples/output/run/run.json).
The UAT script before anything ran: [uat-script.md](examples/output/plan/uat-script.md).
Generated Playwright tests: [examples/output/generated/](examples/output/generated/).

## Why not Cucumber, a test-case manager or a screen recorder?

Cucumber and Playwright run tests, but they need step definitions written by an engineer and
their reports are for engineers. Test-case managers (TestRail, Xray, Zephyr) store scripts and
results but someone still clicks through every step and pastes screenshots. A screen recording
is evidence nobody reads. uat-runner sits between them: plain-English criteria in, a script a
business tester can follow, the same steps run unattended where they can be, and one file a
product owner can read and sign. No step definitions to write, no account, nothing leaves your
machine.

## How it works

1. **Parse.** `.feature` files as Gherkin (Background, Rule, Scenario Outline with Examples,
   tables, doc strings, tags). Anything else as Markdown: a heading per criterion, then bullets,
   numbered items or one sentence ("Given ..., when ..., then ...").
2. **Plan.** Every Given/When line becomes a numbered tester step; the Then lines after it become
   its expected results. Each line is matched against the step vocabulary below. Lines that match
   nothing become manual steps ("by hand"). Same input, same plan, every time.
3. **Check the criteria.** Before anything runs, the rules below flag outcomes nobody can verify.
4. **Run (optional).** Each scenario gets a fresh browser context. Each step is done, its expected
   results checked (each waits up to `--timeout`, default 4 s), and a screenshot taken. A failure
   stops that scenario; the rest of its steps are marked skipped. Manual steps are photographed and
   left for a person.
5. **Report.** A scenario passes only if every automated step and check passed and nothing needs a
   person. The headline is the finding (`1 of 7 scenarios failed UAT`), and the sign-off
   recommendation follows from it: not ready, ready once manual checks are signed, or ready.

### Step vocabulary

Run `uat-runner steps` for this table. Quoted text is the label, button text or value.

| Step | Kind | Example | What the runner does |
| --- | --- | --- | --- |
| `goto` | action | `I am on the basket page` | Open a page. "home" is /, other names become /their-name; paths and URLs are used as given. |
| `fill` | action | `I fill in "Email" with "ada@larder.example"` | Type into the field with this label or placeholder. |
| `fill` | action | `I enter "WELCOME10" into "Promo code"` | Same, value first. |
| `select` | action | `I select "Tomorrow" from "Delivery slot"` | Pick an option in a select box. |
| `check` | action | `I check "Keep me signed in"` | Tick a checkbox or radio by its label. |
| `uncheck` | action | `I uncheck "Marketing emails"` | Clear a checkbox by its label. |
| `press` | action | `I press the "Enter" key` | Press a keyboard key. |
| `click` | action | `I click "Add to basket"` | Click the button or link with this name, else the text. |
| `wait` | action | `I wait for "Order confirmed"` | Wait up to the step timeout for text to appear. |
| `notSee` | check | `I should not see "Signed in"` | The text is not visible. |
| `count` | check | `I should see 3 "Add to basket"` | Exactly n elements show this text. |
| `see` | check | `I should see "Order confirmed"` | The text is visible on the page. |
| `title` | check | `the page title should be "Basket"` | The page title contains this text. |
| `url` | check | `the URL should contain "/confirmation"` | The address contains this text. |
| `value` | check | `"Promo code" should have the value "WELCOME10"` | A field holds this value. |

Subjects like "the user", "the customer" or "they" are read as "I". Anything else is a manual step.

Fields are found by label, then placeholder. Click targets are a button with that name, then a
link, then exact text. Page names map to paths (`the basket page` is `/basket`, `home` is `/`);
override them with `"pages"` in `.uatrc.json`.

### Criteria checks

Run `uat-runner rules` for this table.

| Rule | Level | Fires when | Fix |
| --- | --- | --- | --- |
| `no-outcome` | error | The scenario has no Then step, so nothing can pass or fail. | Add a Then step that names what the tester should see. |
| `no-action` | warning | The scenario has no When step: it describes a state, not something the user does. | Add the When step that triggers the behaviour under test. |
| `vague-outcome` | warning | A Then step uses a word a tester cannot verify (correctly, properly, as expected, works, working, fast, ...). | Replace it with an observable fact: a message, a value, a page, a time limit in seconds. |
| `manual-step` | info | The step matches no known phrase, so the runner cannot do it unattended. | Rephrase with a known step (uat-runner steps), or keep it as a manual check. |
| `long-scenario` | warning | More than 12 steps: hard to sign off and slow to rerun. | Split it into scenarios that each prove one thing; move setup into Background. |
| `then-before-when` | info | A Then step comes before any action, so it checks the starting state. | Use Given for the starting state, or move the check after the When. |
| `duplicate-name` | warning | Two scenarios in one file share a name. | Give every scenario a unique name. |

## The evidence pack

`uat-runner run` writes a folder (default `uat-evidence/`):

| File | What it is |
| --- | --- |
| `evidence.html` | The pack: finding, key figures, the evidence board (one index card per scenario, a Polaroid screenshot per step on red string, PASS / FAIL / CHECK tags), failure evidence, the step log with UTC timestamps and durations, criteria checks and a printable sign-off block. One file, no scripts, light and dark. |
| `evidence.md` | The same in Markdown, for a ticket, a PR or a GitHub step summary. |
| `card.svg` | 1200x630 share card: the failing scenario's photos, or the longest scenario when all passed. |
| `run.json` | Every result and timestamp, plus the criteria text, so `uat-runner render run.json` rebuilds the pack later. |
| `screenshots/` | One JPEG per step (`S3-05.jpg` is scenario 3, step 5), half scale. |
| `video/` | One WebM per scenario with `--video`. |

## GitHub Action

```yaml
- uses: yashkkapilesh/uat-runner@v0.1.0
  with:
    criteria: docs/acceptance/checkout.feature docs/acceptance/sign-in.md
    base-url: http://localhost:3000
    fail-under: '100'        # optional; by default any failed scenario fails the job
```

The action installs Playwright, runs the criteria, writes the Markdown summary to the job page and
fails the job on a failed scenario. A full workflow is in
[examples/uat-workflow.yml](examples/uat-workflow.yml).

## Agent skill

uat-runner ships an [Agent Skill](skill/uat-runner/SKILL.md): the agent runs the CLI for the
deterministic script and results, then writes the commentary (likely cause, what to retest, which
criteria to sharpen).

- Claude Code: `cp -r skill/uat-runner ~/.claude/skills/`
- Codex, Cursor, Gemini CLI: point the agent at `skill/uat-runner/SKILL.md` (as a rule, custom
  instruction or `GEMINI.md` import).

### Computer-use agents (optional)

Manual steps are the lines the runner cannot do with a fixed browser action ("the receipt email
arrives within 5 minutes"). If you use a computer-use agent, give it
`uat-runner plan <files> -f json` and ask it to perform only the steps whose `manual` is true and
report a pass or fail with a screenshot for each. uat-runner does not ship or call such an agent;
the deterministic run stays the record, and the agent's notes go in the sign-off conditions.

## Privacy

- Criteria, screenshots and results stay on your machine. The evidence pack embeds the screenshots
  and needs no network to open.
- The only network traffic in a normal run is the browser talking to the `--base-url` you gave it.
- Screenshots show whatever your app showed. Use test accounts and test data, and review a pack
  before sharing it.
- `--llm` is opt-in and off by default. Before sending, the CLI prints how many characters go to
  which host and model. What is sent: scenario names, tester steps, expected results, pass/fail
  per step and the failure messages. Never screenshots, page content or the app's URL path.

## Configuration

`.uatrc.json` in the working directory (or `--config file`):

```json
{
  "baseUrl": "http://localhost:3000",
  "pages": { "orders": "/account/orders" },
  "timeout": 5000,
  "tester": "Priya Shah (QA)",
  "environment": "staging",
  "failUnder": 100
}
```

| Variable | Use |
| --- | --- |
| `ANTHROPIC_API_KEY` | `--llm anthropic`, default model set in `src/node/llm.js` (override with `--llm-model` or `ANTHROPIC_MODEL`) |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` | `--llm openai`, any OpenAI-compatible endpoint |
| `OLLAMA_HOST`, `OLLAMA_MODEL` | `--llm ollama`, local models |
| `UAT_BASE_URL` | read by the generated Playwright specs |
| `NO_COLOR` | plain terminal output |

Exit codes: 0 ok, 1 a scenario failed (or under `--fail-under`), 2 usage or input error. Run
`uat-runner --help` for every flag.

## Roadmap

- Import acceptance criteria from Jira and Linear exports (CSV/JSON), offline first.
- More step phrases: drag and drop, file upload, tables ("the basket should contain").
- Accessibility check per step (axe-style rules, no network).
- A signed run hash on the sign-off block so a pack cannot be edited quietly.
- JUnit XML output for test-management imports.

## Contributing

Step phrases and criteria checks are plain objects with tests; see [CONTRIBUTING.md](CONTRIBUTING.md).
`docs/demo.tape` records a terminal GIF with [vhs](https://github.com/charmbracelet/vhs).
Please read the [Code of Conduct](CODE_OF_CONDUCT.md) and the [Security policy](SECURITY.md).

## Part of the PM tools family

Free, local-first, deterministic tools for product people:

- [momtest-lint](https://github.com/yashkkapilesh/momtest-lint): grades the interviewer, not the interview: a deterministic Interviewer Score for customer-interview transcripts
- [contradiction-miner](https://github.com/yashkkapilesh/contradiction-miner): research synthesis that surfaces disagreement instead of averaging it away
- [pulse](https://github.com/yashkkapilesh/pulse): what the internet said about your product in the last 30 days, as a weekly digest
- [churn-autopsy](https://github.com/yashkkapilesh/churn-autopsy): a cause-of-death certificate and coroner's report for every customer you lost
- [interview-copilot](https://github.com/yashkkapilesh/interview-copilot): a quiet Chrome side-panel co-pilot for live interviews, with a coverage heatmap
- [prdroast](https://github.com/yashkkapilesh/prdroast): roast my PRD: a deterministic 12-dimension critic with a shareable score card
- [reqlint](https://github.com/yashkkapilesh/reqlint): ESLint for requirements: 25 EARS/INCOSE rules, SARIF, GitHub Action and VS Code extension
- [spec-bridge](https://github.com/yashkkapilesh/spec-bridge): compiles a PRD into GitHub Spec Kit / OpenSpec specs with EARS criteria and a gap report
- [receipts](https://github.com/yashkkapilesh/receipts): an evidence-graded PRD: every claim tagged and linked to its source
- [edge-oracle](https://github.com/yashkkapilesh/edge-oracle): the unhappy-path generator: a ranked edge-case matrix and Gherkin from a user story
- [spec-drift](https://github.com/yashkkapilesh/spec-drift): did we build what we specified? spec fidelity for every pull request
- [trace-graph](https://github.com/yashkkapilesh/trace-graph): why does this feature exist? quote-to-release traceability over a local graph
- [rice-calibrate](https://github.com/yashkkapilesh/rice-calibrate): a forecasting score for PMs: how well your RICE estimates matched reality
- [hippo-detector](https://github.com/yashkkapilesh/hippo-detector): roadmap provenance: which items came from evidence and which from the loudest voice
- [premortem](https://github.com/yashkkapilesh/premortem): a red-team panel of five personas for every bet, with a kill memo
- [roadmap-timemachine](https://github.com/yashkkapilesh/roadmap-timemachine): churn analytics for roadmaps: slips, thrash and zombie items over time
- [statusd](https://github.com/yashkkapilesh/statusd): cross-tool status diffs, written once for execs, engineering and sales
- [decision-ledger](https://github.com/yashkkapilesh/decision-ledger): product decision records detected from Slack and kept in a ledger
- [meeting-receipt](https://github.com/yashkkapilesh/meeting-receipt): the cost and outcome of every meeting, as a punch-clock time card
- [alignment-radar](https://github.com/yashkkapilesh/alignment-radar): a misalignment heatmap: do we actually agree on the strategy?
- [exec-lens](https://github.com/yashkkapilesh/exec-lens): any doc rewritten as an exec brief, a sales FAQ and a risk view
- [ab-sanity](https://github.com/yashkkapilesh/ab-sanity): would your A/B test survive a stats reviewer?
- [track-audit](https://github.com/yashkkapilesh/track-audit): tracking plan versus code: missing, unplanned and renamed events
- [metric-tree](https://github.com/yashkkapilesh/metric-tree): north-star decomposition with every leaf checked against real events
- [launch-gate](https://github.com/yashkkapilesh/launch-gate): launch readiness checks in CI, with a go/no-go board
- [post-launch-review](https://github.com/yashkkapilesh/post-launch-review): an open post-launch evaluation: targets hit or missed, keep, iterate or kill
- [screen2process](https://github.com/yashkkapilesh/screen2process): as-is processes and BPMN from screen recordings and click logs
- [uat-runner](https://github.com/yashkkapilesh/uat-runner): **this repo**
- [rules-archaeologist](https://github.com/yashkkapilesh/rules-archaeologist): business rules dug out of legacy code, with file:line traceability
- [change-impact](https://github.com/yashkkapilesh/change-impact): BRD diff and blast radius across stories, tests and APIs
- [pm-wrapped](https://github.com/yashkkapilesh/pm-wrapped): your year in product, as a deck of story cards
- [pm-bench](https://github.com/yashkkapilesh/pm-bench): an open benchmark of LLMs on PM work
- [product-sense-daily](https://github.com/yashkkapilesh/product-sense-daily): a daily product-sense puzzle
- [pm-interview-gym](https://github.com/yashkkapilesh/pm-interview-gym): mock PM interviews with rubric scoring
- [product-md](https://github.com/yashkkapilesh/product-md): product.md and a Product Context MCP server: the anchor standard


If uat-runner saved you an afternoon of screenshots, a star helps other BAs and PMs find it.

## License

MIT. Embedded fonts: Schibsted Grotesk and JetBrains Mono (SIL Open Font License; licence files in
`src/assets/fonts/`).
