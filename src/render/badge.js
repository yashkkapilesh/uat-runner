// README badge helpers (shields.io static badge + endpoint JSON).

/**
 * @param {{passRate: number}} t
 * @param {string} status
 */
export function badgeColor(t, status) {
  if (status === 'not-run') return 'lightgrey';
  if (status === 'failed') return 'red';
  if (status === 'needs-review') return 'yellow';
  return t.passRate >= 100 ? 'brightgreen' : 'green';
}

/** @param {string} s */
function shieldsEscape(s) {
  return encodeURIComponent(s.replace(/-/g, '--').replace(/_/g, '__'));
}

/**
 * Static badge: "UAT | 5/7 passed".
 * @param {{passed: number, scenarios: number, passRate: number}} t
 * @param {string} status
 * @param {{label?: string, link?: string}} [opts]
 */
export function badge(t, status, opts = {}) {
  const label = opts.label ?? 'UAT';
  const message = status === 'not-run' ? `${t.scenarios} scenarios, not run` : `${t.passed}/${t.scenarios} passed`;
  const color = badgeColor(t, status);
  const url = `https://img.shields.io/badge/${shieldsEscape(label)}-${shieldsEscape(message)}-${color}`;
  const link = opts.link ?? 'https://github.com/yashkkapilesh/uat-runner';
  return { label, message, color, url, markdown: `[![${label}: ${message}](${url})](${link})` };
}

/** @param {ReturnType<typeof badge>} b */
export function badgeEndpoint(b) {
  return { schemaVersion: 1, label: b.label, message: b.message, color: b.color };
}
