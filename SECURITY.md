# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 0.1.x | Yes |
| < 0.1 | No |

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub: **Security > Report a vulnerability** on https://github.com/yashkkapilesh/uat-runner (private vulnerability reporting). Do not open a public issue, and do not attach evidence packs that show real customer data.

We aim to acknowledge reports within **3 business days**, give an initial assessment within **7 days**, and ship a fix for confirmed high-severity issues within **30 days**. We will credit you in the release notes unless you prefer otherwise.

## Scope

In scope: the CLI, the Gherkin and Markdown parsers, the step matcher, the Playwright code generator, the runner, all renderers (HTML evidence pack, SVG card, Markdown, terminal), the demo-app server (`uat-runner demo-app`, `run --demo-app`) and the optional LLM client.

Out of scope: vulnerabilities in Playwright, browsers, the app you are testing or third-party LLM providers, and issues that need an attacker to already control your machine.

## Threat model (local-first)

- **Criteria files are untrusted.** Files are capped at 5 MB, a plan at 500 scenarios and 200 steps each, step text at 2,000 characters. Parsing is line-based with linear regexes. No `eval`, no dynamic code, no shell.
- **Generated tests cannot be hijacked by criteria text.** Every user string in a generated spec is emitted with `JSON.stringify`; comments are single-line with line breaks removed. A test proves a hostile scenario name cannot break out.
- **The runner only drives a browser.** It opens http(s) URLs built from your `--base-url` and the page paths in the criteria; other schemes are refused. Steps map to a fixed set of Playwright actions (goto, fill, select, check, click, press, wait); nothing in a criteria file is executed as code.
- **Evidence packs are escaped and script-free.** Every criteria- or run-derived string is escaped in HTML and SVG. The HTML ships with `default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:` and no scripts. Only `data:image/(png|jpeg|webp);base64` images are embedded; screenshot paths in `run.json` must be plain relative file names and must resolve inside the run folder. Terminal output strips control characters.
- **Demo server.** Binds to 127.0.0.1, serves `examples/demo-app/` only, GET and HEAD only, and rejects path traversal including URL-encoded `..%2f`, backslashes and NUL bytes.
- **Screenshots can contain sensitive data.** They are whatever the app under test showed. Use test accounts and test data; review a pack before sharing it outside the team.
- **Network.** None by default (apart from the browser talking to the app you point it at). `--llm` is opt-in, prints how much is sent and where before sending, sends scenario and step text and results but never screenshots or page content, requires HTTPS for remote providers (plain HTTP only for localhost) and times out after 60 seconds. API keys are read from environment variables only and never written to disk or logs.
