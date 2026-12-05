// The step vocabulary: plain-English step phrases matched by regular expressions to browser actions
// and checks. Anything unmatched becomes a manual step for a human tester. Pluggable: add a pattern
// to STEPS (with tests) to teach the runner a new phrase. Browser-safe.

/**
 * @typedef {'goto'|'fill'|'click'|'select'|'check'|'uncheck'|'press'|'wait'|'see'|'notSee'|'title'|'url'|'value'|'count'} ActionType
 * @typedef {{type: ActionType, args: string[]}} Action
 * @typedef {{id: ActionType, role: 'action'|'check', example: string, describe: string, re: RegExp, map: (m: RegExpExecArray) => string[]}} StepPattern
 */

const Q = '"([^"]*)"';
const QS = `["']([^"']*)["']`;

/** @type {StepPattern[]} */
export const STEPS = [
  { id: 'goto', role: 'action', example: 'I am on the basket page', describe: 'Open a page. "home" is /, other names become /their-name; paths and URLs are used as given.', re: /^I (?:am on|open|visit|go to|navigate to|start on) (?:the )?(.+?)(?: page| screen)?$/i, map: (m) => [unquote(m[1])] },
  { id: 'fill', role: 'action', example: 'I fill in "Email" with "ada@larder.example"', describe: 'Type into the field with this label or placeholder.', re: new RegExp(`^I (?:fill in|fill|enter|type|set)(?: the)? ${QS}(?: field)? (?:with|as|to) ${QS}$`, 'i'), map: (m) => [m[1], m[2]] },
  { id: 'fill', role: 'action', example: 'I enter "WELCOME10" into "Promo code"', describe: 'Same, value first.', re: new RegExp(`^I (?:enter|type|input) ${QS} (?:into|in) (?:the )?${QS}(?: field)?$`, 'i'), map: (m) => [m[2], m[1]] },
  { id: 'select', role: 'action', example: 'I select "Tomorrow" from "Delivery slot"', describe: 'Pick an option in a select box.', re: new RegExp(`^I (?:select|pick|choose) ${QS} (?:from|in) (?:the )?${QS}(?: list| dropdown)?$`, 'i'), map: (m) => [m[2], m[1]] },
  { id: 'check', role: 'action', example: 'I check "Keep me signed in"', describe: 'Tick a checkbox or radio by its label.', re: new RegExp(`^I (?:check|tick|turn on) (?:the )?${QS}(?: box| checkbox| option)?$`, 'i'), map: (m) => [m[1]] },
  { id: 'uncheck', role: 'action', example: 'I uncheck "Marketing emails"', describe: 'Clear a checkbox by its label.', re: new RegExp(`^I (?:uncheck|untick|turn off|clear) (?:the )?${QS}(?: box| checkbox| option)?$`, 'i'), map: (m) => [m[1]] },
  { id: 'press', role: 'action', example: 'I press the "Enter" key', describe: 'Press a keyboard key.', re: new RegExp(`^I (?:press|hit) (?:the )?${QS} key$`, 'i'), map: (m) => [m[1]] },
  { id: 'click', role: 'action', example: 'I click "Add to basket"', describe: 'Click the button or link with this name, else the text.', re: new RegExp(`^I (?:click|press|tap|choose|select|follow)(?: on)?(?: the)? ${QS}(?: button| link| tab| menu item)?$`, 'i'), map: (m) => [m[1]] },
  { id: 'wait', role: 'action', example: 'I wait for "Order confirmed"', describe: 'Wait up to the step timeout for text to appear.', re: new RegExp(`^I wait for ${QS}(?: to appear)?$`, 'i'), map: (m) => [m[1]] },
  { id: 'notSee', role: 'check', example: 'I should not see "Signed in"', describe: 'The text is not visible.', re: new RegExp(`^I (?:should not|shouldn't|do not|don't|cannot|can't) see ${Q}$`, 'i'), map: (m) => [m[1]] },
  { id: 'count', role: 'check', example: 'I should see 3 "Add to basket"', describe: 'Exactly n elements show this text.', re: new RegExp(`^I (?:should )?see (\\d+) ${Q}$`, 'i'), map: (m) => [m[1], m[2]] },
  { id: 'see', role: 'check', example: 'I should see "Order confirmed"', describe: 'The text is visible on the page.', re: new RegExp(`^I (?:should )?see ${Q}(?: on the page| message)?$`, 'i'), map: (m) => [m[1]] },
  { id: 'title', role: 'check', example: 'the page title should be "Basket"', describe: 'The page title contains this text.', re: new RegExp(`^the (?:page |window )?title (?:should )?(?:be|contain|is|contains) ${Q}$`, 'i'), map: (m) => [m[1]] },
  { id: 'url', role: 'check', example: 'the URL should contain "/confirmation"', describe: 'The address contains this text.', re: new RegExp(`^(?:the )?(?:url|address|current url) (?:should )?(?:be|contain|end with|include|is|contains) ${Q}$`, 'i'), map: (m) => [m[1]] },
  { id: 'value', role: 'check', example: '"Promo code" should have the value "WELCOME10"', describe: 'A field holds this value.', re: new RegExp(`^(?:the )?${Q}(?: field)? (?:should )?(?:contain|have the value|have value|hold|equal) ${Q}$`, 'i'), map: (m) => [m[1], m[2]] },
];

/** @param {string} s */
function unquote(s) {
  return s.trim().replace(/^["'](.*)["']$/, '$1');
}

/**
 * Rewrite common subjects ("the user", "the customer", "they") to "I" and drop a trailing full stop,
 * so one pattern covers several writing styles.
 * @param {string} text
 */
export function normalise(text) {
  return String(text)
    .trim()
    .replace(/[.!]\s*$/, '')
    .replace(/^(?:the (?:user|customer|shopper|tester|admin|visitor)|a (?:user|customer|visitor)|they|we|user)\s+(should|clicks?|fills?|enters?|types?|selects?|picks?|chooses?|checks?|unchecks?|ticks?|opens?|visits?|goes|is on|am on|are on|presses?|taps?|waits?|sees?|can see|cannot see|does not see|navigates?)\b/i, (_, verb) => `I ${baseVerb(verb)}`)
    .replace(/^I can see\b/i, 'I see');
}

/** @param {string} v */
function baseVerb(v) {
  const l = v.toLowerCase();
  const map = { 'is on': 'am on', 'are on': 'am on', goes: 'go', 'can see': 'see', 'cannot see': 'cannot see', 'does not see': 'do not see', sees: 'see', presses: 'press', navigates: 'navigate' };
  if (l in map) return map[/** @type {keyof typeof map} */ (l)];
  return l.endsWith('s') && !l.endsWith('ss') ? l.slice(0, -1) : l;
}

/**
 * Match a step to an action or check.
 * @param {string} text
 * @returns {(Action & {role: 'action'|'check'})|null}
 */
export function matchStep(text) {
  const t = normalise(text);
  for (const p of STEPS) {
    const m = p.re.exec(t);
    if (m) return { type: p.id, args: p.map(m), role: p.role };
  }
  return null;
}

/**
 * Turn a page name into a path: "home" -> "/", "sign in" -> "/sign-in"; paths and URLs pass through.
 * @param {string} name
 * @param {Record<string, string>} [pages] explicit map of page names to paths
 */
export function pagePath(name, pages = {}) {
  const n = name.trim();
  const key = n.toLowerCase();
  for (const [k, v] of Object.entries(pages)) if (k.toLowerCase() === key) return v;
  if (/^(?:https?:\/\/|\/)/i.test(n)) return n;
  if (['home', 'homepage', 'start', 'landing', 'index'].includes(key)) return '/';
  return `/${key.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
}

/**
 * Human sentence for an action, used in the UAT script.
 * @param {Action} a
 * @param {Record<string, string>} [pages]
 */
export function describeAction(a, pages) {
  const [x, y] = a.args;
  switch (a.type) {
    case 'goto': return `Open ${pagePath(x, pages)}`;
    case 'fill': return `Type "${y}" into the "${x}" field`;
    case 'select': return `Choose "${y}" in "${x}"`;
    case 'check': return `Tick "${x}"`;
    case 'uncheck': return `Clear "${x}"`;
    case 'press': return `Press the ${x} key`;
    case 'click': return `Click "${x}"`;
    case 'wait': return `Wait for "${x}" to appear`;
    case 'see': return `"${x}" is shown`;
    case 'notSee': return `"${x}" is not shown`;
    case 'count': return `"${y}" appears ${x} times`;
    case 'title': return `The page title contains "${x}"`;
    case 'url': return `The address contains "${x}"`;
    case 'value': return `"${x}" holds "${y}"`;
    default: return '';
  }
}
