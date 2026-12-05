# Changelog

## Unreleased

- Improve report navigation, keyboard focus, mobile controls, and print behavior while retaining the tool-specific visual system.

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-05

### Added

- `uat-runner plan`: Gherkin `.feature` files and Markdown acceptance criteria become a numbered UAT script (tester steps with expected results), as terminal, Markdown, JSON or a fillable HTML script.
- Gherkin support: Background, Rule, Scenario Outline / Template with Examples, And/But, tags, data tables, doc strings. Markdown support: a heading per criterion, bullets, numbered lists, checkboxes and one-sentence "Given ..., when ..., then ...".
- A step vocabulary of 15 plain-English patterns (open, fill, select, check, click, press, wait, see, not see, count, title, URL, value); unmatched lines become manual steps.
- Criteria checks: no expected result, no user action, vague outcomes, manual steps, long scenarios, outcome before action, duplicate names.
- `uat-runner generate`: Playwright Test spec files, one test per scenario and one `test.step` per tester step with a screenshot attached.
- `uat-runner run`: runs the steps in Chromium, Firefox or WebKit through Playwright when it is installed (optional peer), with a screenshot per step, timestamps and optional video; writes `run.json` and an evidence pack.
- Evidence pack (HTML): kraft evidence board with scenario index cards and Polaroid screenshots on red string, PASS/FAIL tags, failure evidence, step log, criteria checks and a sign-off block. Self-contained, no scripts, strict CSP, light and dark.
- 1200x630 SVG share card, shields.io badge and endpoint JSON, `--fail-under` gate.
- Bundled Larder demo shop with one deliberate bug, a recorded run of it, and `uat-runner demo` (keyless, offline).
- Optional `--llm` commentary for the sign-off reader (Anthropic, OpenAI-compatible, Ollama); off by default.
- Composite GitHub Action and an Agent Skill.
