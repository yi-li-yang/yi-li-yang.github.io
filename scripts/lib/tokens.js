// SOURCE — you own this file. Edit freely, by hand or by agent.
//
// scripts/lib/tokens.js
//
// PURE. Resolves an application's citation tokens (`exp:woodwell.b3`, `talk:esri-uc`,
// `derived.menteeCount`, …) to the source text they point at. scripts/verify-application.js
// is the firewall that calls it; the tests call it directly. A token that does not resolve
// returns null, and the firewall turns that into a build failure.
//
// Dotted schemes (`stats.x.y`, `service.x`, `profile.x`, `derived.x`) are written without a
// colon in letter.json; normaliseToken() rewrites them to the `scheme:path` form first.

import {
  indexSkills,
  indexExperienceBullets,
  indexCollaborations,
  resolveStatsPath,
} from './data.js';
import { derivedFacts } from './derive.js';
import { educationView, awardsView } from './cv-jobs.js';
import { fillLoose } from '../../js/modules/fill-tokens.js';

// The award as the provenance report shows it beside a sentence: the title, the amount and what
// it is held as, and your part if you were not the PI. A sentence that cites it cannot read
// "PI" or "cash" out of a source that says neither. `delivery`, where an award has it, says how
// the project was planned and run.
function awardCitation(award) {
  const [a] = awardsView([award]);
  return [
    `${a.title}: ${a.project} (${a.period})`,
    ...(a.role ? [a.role] : []),
    `$${a.amountText}${a.inKindText}${a.delivery ? `; ${a.delivery}` : ''}`,
  ].join(', ');
}

const DOTTED = ['stats', 'service', 'profile', 'derived'];

export function normaliseToken(token) {
  for (const scheme of DOTTED) {
    if (token.startsWith(`${scheme}.`)) return `${scheme}:${token.slice(scheme.length + 1)}`;
  }
  return token;
}

const value = (kind, path, v) =>
  v === undefined ? null : { text: `${path} = ${typeof v === 'string' ? v : JSON.stringify(v)}`, kind };

// One teaching entry as a reader would see it on the CV.
export const teachingLine = (t) =>
  [
    `${t.role}, ${t.course}`,
    t.institution,
    t.level,
    t.students ? `${t.students} students` : null,
    t.dates,
  ]
    .filter(Boolean)
    .join(' — ');

// What the website says about a featured project: `<id>` is its summary, `<id>.<kicker>` one
// panel of its story, such as `rts.engineering`. Numbers that another project owns are filled in.
function flagshipTexts(data) {
  const filled = (...parts) => fillLoose(parts.filter(Boolean).join(' '), { atlas: data.atlas ?? {} });
  return new Map(
    (data.flagships ?? []).flatMap((f) => [
      [f.id, filled(f.summary)],
      ...(f.story ?? []).map((s) => [`${f.id}.${s.kicker.toLowerCase()}`, filled(s.body, s.foot)]),
    ]),
  );
}

export function makeResolver(data, { jobText = null } = {}) {
  const skillById = indexSkills(data.skills);
  const bulletById = indexExperienceBullets(data.experience);
  const collabById = indexCollaborations(data.collaborations);
  const pubByKey = new Map(data.publications.map((p) => [p.key, p]));
  const awardById = new Map((data.awards.awards ?? []).map((a) => [a.id, a]));
  const taglineById = new Map((data.taglines.options ?? []).map((t) => [t.id, t]));
  const degreeById = new Map(
    educationView(data.education).flatMap((inst) => inst.degrees.map((d) => [d.id, { ...d, inst }])),
  );
  const talkById = new Map((data.talks.entries ?? []).map((e) => [e.id, e]));
  const projectById = new Map((data.mentorship.projects ?? []).map((p) => [p.id, p]));
  const initiativeById = new Map((data.initiatives.initiatives ?? []).map((i) => [i.id, i]));
  const teachingById = new Map((data.teaching?.entries ?? []).map((t) => [t.id, t]));
  const findingById = new Map((data.findings?.entries ?? []).map((f) => [f.id, f]));
  const flagshipText = flagshipTexts(data);
  // A repository featured on the website, by the last part of its address.
  const repoByName = new Map((data.showRepo ?? []).filter((r) => r.url).map((r) => [r.url.split('/').pop(), r]));
  const derived = derivedFacts(data);

  return function resolveToken(token) {
    if (token === 'none') return { text: '(no factual claim)', kind: 'none' };

    const [scheme, ...rest] = token.split(':');
    const arg = rest.join(':');

    switch (scheme) {
      case 'exp': {
        const b = bulletById.get(arg);
        return b ? { text: b.text, kind: `experience/${b.job}` } : null;
      }
      case 'pub': {
        const p = pubByKey.get(arg);
        return p ? { text: `${p.title} — ${p.venue} (${p.year})`, kind: 'publication' } : null;
      }
      case 'skill': {
        const s = skillById.get(arg);
        return s ? { text: s.label, kind: 'skill' } : null;
      }
      case 'award': {
        const a = awardById.get(arg);
        return a ? { text: awardCitation(a), kind: 'award' } : null;
      }
      case 'collab': {
        const c = collabById.get(arg);
        return c ? { text: c.partners ?? c.label, kind: 'collaboration' } : null;
      }
      case 'tagline': {
        const t = taglineById.get(arg);
        return t ? { text: t.text, kind: 'tagline' } : null;
      }
      case 'edu': {
        const d = degreeById.get(arg);
        return d ? { text: `${d.long}, ${d.inst.name} (${d.dates})`, kind: 'education' } : null;
      }
      case 'talk': {
        const e = talkById.get(arg);
        if (!e) return null;
        const years = e.occurrences.map((o) => `${o.year} ${o.role}${o.invited ? ', invited' : ''}`);
        return { text: `${e.name}${e.place ? `, ${e.place}` : ''} (${years.join('; ')})`, kind: 'talk' };
      }
      case 'mentor': {
        const p = projectById.get(arg);
        if (!p) return null;
        const people = p.mentees
          .map((m) => `${m.name}${m.role ? ` (${m.role})` : ''} ${m.year}${m.next ? `, later ${m.next}` : ''}${m.letter ? ' (recommendation letter by Yili)' : ''}`)
          .join('; ');
        return { text: `${p.title}: ${people}`, kind: 'mentorship' };
      }
      case 'init': {
        const i = initiativeById.get(arg);
        return i ? { text: `${i.title}: ${i.text}`, kind: 'initiative' } : null;
      }
      case 'teach': {
        const t = teachingById.get(arg);
        return t ? { text: teachingLine(t), kind: 'teaching' } : null;
      }
      case 'find': {
        // A paper's result, held once in data/findings.json.
        const f = findingById.get(arg);
        if (!f) return null;
        const p = pubByKey.get(f.pub);
        return { text: `${f.text} (${p ? p.title : f.pub})`, kind: 'finding' };
      }
      case 'flagship': {
        const text = flagshipText.get(arg);
        return text ? { text, kind: 'featured project' } : null;
      }
      case 'repo': {
        const r = repoByName.get(arg);
        return r ? { text: `${r.description}${r.private ? ' (private repository)' : ''}`, kind: 'repository' } : null;
      }
      case 'job': {
        // Naming the company/role you are applying to is not a claim about yourself.
        if (!jobText) return null;
        return { text: `(from job.md: ${arg})`, kind: 'job posting' };
      }
      case 'stats':
        return value('stats', arg, resolveStatsPath(data.stats, arg));
      case 'service':
        // Numbers no list stands behind: NSF proposal reviews and proposals written.
        return value('service', arg, resolveStatsPath(data.service, arg));
      case 'profile':
        return value('profile', arg, resolveStatsPath(data.profile, arg));
      case 'derived':
        // Counted from a list by scripts/lib/derive.js: mentees, talks, funding, peer reviews.
        return value('derived', arg, Object.hasOwn(derived, arg) ? derived[arg] : undefined);
      default:
        return null;
    }
  };
}
