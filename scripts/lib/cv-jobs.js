// SOURCE — you own this file. Edit freely, by hand or by agent.
//
// scripts/lib/cv-jobs.js
//
// PURE. The list of partials that make the DEFAULT (untailored) CVs: which template, which
// output file, and which slice of the data each one gets. scripts/render-cv.js renders them;
// test/shells.test.js renders them in memory to check what the PDFs will say. Every
// \input{generated/X} in a .tex shell must have a job here (metrics.tex aside, which
// scripts/emit-metrics-tex.js writes).

import { sortPublications } from './data.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthYear = (ym) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

// Degrees grouped under their institution, in file order, with both print forms ready:
// short "BSc Geology" + end year for the one-pager, long "BSc in Geology" + dates for the
// biosketch.
export function educationView(education) {
  return (education.institutions ?? []).map((inst) => ({
    ...inst,
    degrees: (education.degrees ?? [])
      .filter((d) => d.institution === inst.id)
      .map((d) => ({
        ...d,
        short: `${d.level} ${d.subject}`,
        endYear: d.end.slice(0, 4),
        long:
          `${d.level}${d.qualifier ? ` (${d.qualifier})` : ''} in ${d.subject}` +
          `${d.honours ? `, ${d.honours}` : ''}`,
        dates: `${monthYear(d.start)} - ${monthYear(d.end)}`,
      })),
  }));
}

// Each award with its OWN amount, ready to print. The one-pager and the biosketch both use
// it, so neither can print the funding total (the \funding macro) beside a single award.
// `inKindText` follows the amount (" in Google Cloud Platform credits"); it is empty for cash.
export function awardsView(awards) {
  return (awards ?? []).map((a) => ({
    ...a,
    amountText: (a.amount?.value ?? 0).toLocaleString('en-US'),
    inKindText: a.amount?.inKind && !a.text ? ` in ${a.amount.inKind}` : '',
  }));
}

// The awards an application names in its manifest. An entry is an award id, or
// `{ "id": ..., "text": ... }` to put the last part of the line in words for that reader. The
// title, amount, year and role still come from data/awards.json; `text` replaces the place, what
// the money is held as and the project, so verify-application.js requires it to say when an
// amount is not cash.
export const awardEntries = (manifest) =>
  (manifest.awards ?? []).map((e) => (typeof e === 'string' ? { id: e } : e));

// The one-pager's partials, split by who renders them in a tailored build (scripts/tailor.js):
// TAILORED blocks are chosen per application from its manifest; SHARED blocks are the same for
// every reader and are rendered from the canonical jobs below. metrics.tex is copied from
// `npm run build`. test/shells.test.js checks that these cover every \input in ONE-PAGE.tex.
export const TAILORED_BLOCKS = ['tagline', 'skills', 'experience', 'publications', 'awards', 'collaborations'];
export const SHARED_BLOCKS = ['header', 'education', 'links'];

export function sharedJobs(data, outDir) {
  return SHARED_BLOCKS.map((block) => {
    const job = canonicalJobs(data).find((j) => j.out === `cv/onepage/generated/${block}.tex`);
    return { ...job, out: `${outDir}/${block}.tex` };
  });
}

const INVITED_PREFIX = { talk: 'Invited talk: ', panel: 'Invited panel: ', participant: 'Invited: ' };

// Talks entries newest first by their latest year; Array.prototype.sort is stable, so ties
// keep data/talks.json's order. validateTalks() guarantees one invited flag (and, for invited
// entries, one role) per entry, so one prefix per line is enough.
export function talksView(talks) {
  const latest = (e) => Math.max(...e.occurrences.map((o) => o.year));
  return [...(talks.entries ?? [])]
    .sort((a, b) => latest(b) - latest(a))
    .map((e) => {
      const first = e.occurrences[0];
      return {
        ...e,
        prefix: first.role === 'interview' ? 'Interview: ' : first.invited ? INVITED_PREFIX[first.role] : '',
        placeText: e.place ? `, ${e.place}` : '',
        years: e.occurrences
          .map((o) => o.year)
          .sort((a, b) => a - b)
          .join(', '),
      };
    });
}

// `extras` (names from CV_EXTRAS in applications.js) switches on details that the website CV
// leaves out. render-cv.js passes none; tailor.js passes the application's manifest.cvExtras.
export function canonicalJobs(data, { extras = [] } = {}) {
  const { experience, skills, awards, collaborations, taglines, profile, education } = data;
  const bio = (name, src, context) => ({
    template: `biosketch-${name}.tex.njk`,
    out: `cv/biosketch/generated/${name}.tex`,
    src,
    context,
  });

  // The default tagline is `null` in data/taglines.json, so the one-pager renders none —
  // matching the CV as it stood before the tagline became a tailoring lever.
  const defaultTagline =
    (taglines.options ?? []).find((t) => t.id === taglines.default) ?? null;

  return [
    {
      template: 'onepage-header.tex.njk',
      out: 'cv/onepage/generated/header.tex',
      src: 'data/profile.json',
      context: { profile },
    },
    {
      template: 'onepage-tagline.tex.njk',
      out: 'cv/onepage/generated/tagline.tex',
      src: 'data/taglines.json',
      context: { tagline: defaultTagline },
    },
    {
      template: 'onepage-skills.tex.njk',
      out: 'cv/onepage/generated/skills.tex',
      src: 'data/skills.json',
      context: { skills },
    },
    {
      template: 'onepage-education.tex.njk',
      out: 'cv/onepage/generated/education.tex',
      src: 'data/education.json',
      context: { institutions: educationView(education) },
    },
    {
      template: 'onepage-links.tex.njk',
      out: 'cv/onepage/generated/links.tex',
      src: 'data/profile.json',
      context: { profile },
    },
    {
      template: 'onepage-experience.tex.njk',
      out: 'cv/onepage/generated/experience.tex',
      src: 'data/experience.json',
      context: { experience },
    },
    {
      // Deliberately empty on the canonical CV: the one-pager reports publication COUNTS
      // (\journalpapers etc.) and has no room for a list too. Tailored variants select a few.
      template: 'onepage-publications.tex.njk',
      out: 'cv/onepage/generated/publications.tex',
      src: 'cv/publications.bib',
      context: { publications: [] },
    },
    {
      template: 'onepage-awards.tex.njk',
      out: 'cv/onepage/generated/awards.tex',
      src: 'data/awards.json',
      context: { awards: awardsView(awards.awards) },
    },
    {
      template: 'onepage-collaborations.tex.njk',
      out: 'cv/onepage/generated/collaborations.tex',
      src: 'data/collaborations.json',
      context: { collaborations },
    },
    bio('header', 'data/profile.json', { profile }),
    bio('scope', 'data/profile.json', { profile }),
    bio('education', 'data/education.json', { institutions: educationView(education) }),
    bio('experience', 'data/experience.json', { experience }),
    bio('nocite', 'cv/publications.bib', {
      keys: sortPublications(data.publications).map((p) => p.key),
    }),
    bio('ongoing', 'data/collaborations.json', {
      manuscripts: data.collaborations?.manuscripts ?? [],
    }),
    bio('funding', 'data/awards.json', { awards: awardsView(awards.awards) }),
    bio('initiatives', 'data/initiatives.json', { initiatives: data.initiatives.initiatives }),
    bio('teaching', 'data/teaching.json', { entries: data.teaching?.entries ?? [] }),
    bio('mentorship', 'data/mentorship.json', {
      projects: data.mentorship.projects.map((p) => ({
        ...p,
        mentees: p.mentees.map((m, i) => ({
          name: m.name,
          year: m.year,
          ...(extras.includes('mentee-details') ? { role: m.role, next: m.next } : {}),
          end: i < p.mentees.length - 1 ? '\\\\' : '',
        })),
      })),
    }),
    bio('services', 'data/talks.json + data/service.json + data/peer-reviews.json', {
      talks: talksView(data.talks),
    }),
  ];
}
