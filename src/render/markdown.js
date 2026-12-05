// Markdown: the UAT script a BA can paste into a ticket or wiki (plan), or the run summary with
// results (run). Every user-derived string is escaped for GitHub-flavoured Markdown.
import { escMd } from './escape.js';
import { statusStyle } from './theme.js';
import { fmtTime, fmtMs, runMeta } from './format.js';
import { failPhrase } from '../report.js';

/**
 * @param {import('../report.js').Report} r
 */
export function renderMarkdown(r) {
  const ran = Boolean(r.run);
  const t = r.totals;
  const out = [`# ${escMd(r.headline)}`, '', escMd(r.context), '', `_${escMd(runMeta(r))}_`, ''];
  if (ran) {
    out.push('| Scenarios passed | Failed | Need a human | Steps passed |', '| ---: | ---: | ---: | ---: |', `| ${t.passed} of ${t.scenarios} | ${t.failed} | ${t.manual} | ${t.stepsPassed} of ${t.steps} |`, '');
  } else {
    out.push('| Scenarios | Tester steps | Expected results | Manual lines | Matched to a step |', '| ---: | ---: | ---: | ---: | ---: |', `| ${t.scenarios} | ${t.steps} | ${r.plan.totals.checks} | ${r.plan.totals.manual} | ${r.plan.totals.readiness}% |`, '');
  }
  if (r.commentary) out.push('## Commentary', '', `> ${escMd(r.commentary)}`, '', '_Written by a language model from the results (opt-in). It does not change any result._', '');
  for (const f of r.plan.features) {
    out.push(`## ${escMd(f.name)}`, '');
    for (const sc of r.scenarios.filter((s) => s.file === f.file)) {
      out.push(`### ${sc.id}. ${escMd(sc.name)}${ran ? ` (${statusStyle(sc.status).tag})` : ''}`, '', `\`${escMd(sc.file).replace(/\\/g, '')}:${sc.line}\`${sc.tags.length ? ` ${escMd(sc.tags.join(' '))}` : ''}`, '');
      out.push(ran ? '| # | Do this | Expect | Result | Time (UTC) |' : '| # | Do this | Expect | Pass / fail |', ran ? '| ---: | --- | --- | --- | ---: |' : '| ---: | --- | --- | --- |');
      for (const st of sc.steps) {
        const act = st.manual ? `${escMd(st.text)} _(by hand)_` : escMd(st.describe);
        const exp = st.expect.map((e) => `${escMd(e.describe)}${e.manual ? ' _(by hand)_' : ''}`).join('<br>') || '';
        if (!ran) {
          out.push(`| ${st.n} | ${act} | ${exp} | [ ] pass [ ] fail |`);
          continue;
        }
        const fe = st.expect.find((e) => e.status === 'failed');
        const why = st.error || (fe ? fe.error || failPhrase(fe) : '');
        out.push(`| ${st.n} | ${act} | ${exp} | ${statusStyle(st.status).word}${why ? `: ${escMd(why)}` : ''} | ${fmtTime(st.startedAt)} ${fmtMs(st.ms)} |`);
      }
      out.push('');
    }
  }
  if (r.plan.findings.length) {
    out.push('## Criteria checks', '', '| Level | Finding | Fix | Line |', '| --- | --- | --- | --- |');
    for (const x of r.plan.findings) out.push(`| ${x.severity} | ${escMd(x.message)} | ${escMd(x.fix)} | \`${escMd(x.file).replace(/\\/g, '')}:${x.line}\` |`);
    out.push('');
  }
  out.push('## Sign-off', '', `**${escMd(r.signoff.recommendation)}.** ${escMd(r.signoff.detail)}`, '', `- Tested by: ${escMd(r.run?.tester ?? '')}`, '- Business owner:', '- Date:', '- Decision: [ ] Accept [ ] Accept with conditions [ ] Reject', '', '---', `uat-runner ${escMd(r.version)}, part of the PM tools family: https://github.com/yashkkapilesh/uat-runner`, '');
  return out.join('\n');
}
