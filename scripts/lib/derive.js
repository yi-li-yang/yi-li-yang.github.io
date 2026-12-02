// SOURCE — you own this file. Edit freely, by hand or by agent.
//
// scripts/lib/derive.js
//
// PURE, OFFLINE. Every count that summarises a list lives here, once (mentees, talks, funding,
// manuscript peer reviews). The CV macros
// (emit-metrics-tex.js), the citation resolver (lib/tokens.js) and the site's derived file
// (build-site-json.js) all read derivedFacts(), so the PDFs, the site and the applications
// cannot disagree about a number.
//
// The rule behind it: a number is either typed alone (data/service.json, when no list of the
// counted things exists) or counted from a list here. Never both.
//
// The validators run inside loadData(), so a malformed list stops every build with a message
// that names the entry, before LaTeX or the browser meets it.

const ROLES = new Set(['talk', 'panel', 'participant']);

// One person, however their name is spaced or capitalised.
const personKey = (name) => String(name).trim().replace(/\s+/g, ' ').toLowerCase();

export function validateMentorship(mentorship) {
  const spelling = new Map();
  for (const project of mentorship.projects ?? []) {
    for (const { name } of project.mentees ?? []) {
      const key = personKey(name);
      const seen = spelling.get(key);
      if (seen !== undefined && seen !== name) {
        throw new Error(
          `data/mentorship.json: one person is spelled two ways: "${seen}" and "${name}" ` +
            `(project ${project.id}). Use one spelling.`,
        );
      }
      spelling.set(key, name);
    }
  }
}

export function menteeCount(mentorship) {
  const people = new Set();
  for (const project of mentorship.projects ?? []) {
    for (const { name } of project.mentees ?? []) people.add(personKey(name));
  }
  return people.size;
}

export function validateTalks(talks) {
  for (const e of talks.entries ?? []) {
    const where = `data/talks.json entry "${e.id}"`;
    const occ = e.occurrences ?? [];
    if (!occ.length) throw new Error(`${where} has no occurrences.`);
    const years = new Set();
    for (const o of occ) {
      if (!Number.isInteger(o.year)) throw new Error(`${where}: year must be an integer.`);
      if (years.has(o.year)) throw new Error(`${where}: ${o.year} appears twice.`);
      years.add(o.year);
      if (!ROLES.has(o.role)) throw new Error(`${where}: unknown role "${o.role}".`);
      if (typeof o.invited !== 'boolean') throw new Error(`${where}: invited must be true or false.`);
    }
    if (new Set(occ.map((o) => o.invited)).size > 1) {
      throw new Error(`${where}: its years disagree on "invited". Split it into two entries.`);
    }
    if (occ[0].invited && new Set(occ.map((o) => o.role)).size > 1) {
      throw new Error(`${where}: an invited entry must keep one role. Split it into two entries.`);
    }
  }
}

export function talkCounts(talks) {
  const all = (talks.entries ?? []).flatMap((e) => e.occurrences ?? []);
  const invitedTalksPanels = all.filter((o) => o.invited && (o.role === 'talk' || o.role === 'panel')).length;
  // "conferenceEvents", never "conferences": \conferences and pubCounts().conferences already
  // name the count of conference ABSTRACTS in the .bib, a different number.
  return {
    occurrences: all.length,
    invited: all.filter((o) => o.invited).length,
    invitedTalksPanels,
    conferenceEvents: all.length - invitedTalksPanels,
  };
}

// Three optional fields say what an award is, so a reader cannot take credits for cash or a
// collaborator for a PI: `role`, `amount.inKind` (what the money is held as, printed after the
// amount) and `amount.inKindShort` (the same, short enough for a website card).
const optionalText = (a, path, value) => {
  if (value === undefined) return;
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`data/awards.json award "${a.id}": ${path} must be non-empty text when present.`);
  }
};

// Every award's amount is printed with a $ and summed into one total, so a second currency
// would be both mislabelled and added to dollars. Refuse it until currencies are designed.
export function validateAwards(awards) {
  for (const a of awards.awards ?? []) {
    optionalText(a, 'role', a.role);
    if (!a.amount) continue;
    if (typeof a.amount.value !== 'number') {
      throw new Error(`data/awards.json award "${a.id}": amount.value must be a number.`);
    }
    if (a.amount.currency !== 'USD') {
      throw new Error(
        `data/awards.json award "${a.id}": currency "${a.amount.currency}" is not supported; ` +
          'the CVs and the site print every amount in USD.',
      );
    }
    optionalText(a, 'amount.inKind', a.amount.inKind);
    optionalText(a, 'amount.inKindShort', a.amount.inKindShort);
  }
}

// A degree whose institution is unknown would vanish from both CVs, and one with no end date
// would crash the date formatting. Name the degree instead.
const YEAR_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function validateEducation(education) {
  const institutions = new Set((education.institutions ?? []).map((i) => i.id));
  for (const d of education.degrees ?? []) {
    const where = `data/education.json degree "${d.id}"`;
    if (!institutions.has(d.institution)) {
      throw new Error(`${where}: institution "${d.institution}" is not in "institutions".`);
    }
    for (const field of ['start', 'end']) {
      if (!YEAR_MONTH.test(d[field] ?? '')) {
        throw new Error(`${where}: ${field} must be YYYY-MM (got ${JSON.stringify(d[field])}).`);
      }
    }
  }
}

// The total counts every award. An in-kind award (credits, an allocation) is money you got and
// used, so it is in the total; the two sums below keep the total from being read as all cash.
const sumAmounts = (awards, keep) =>
  (awards.awards ?? []).filter(keep).reduce((sum, a) => sum + (a.amount?.value ?? 0), 0);

export const fundingTotal = (awards) => sumAmounts(awards, () => true);
export const fundingCash = (awards) => sumAmounts(awards, (a) => !a.amount?.inKind);
export const fundingInKind = (awards) => sumAmounts(awards, (a) => Boolean(a.amount?.inKind));

// Two significant figures, K below a million, M from a million: "$100K" for 99,749.
function compact(value) {
  const rounded = Number(value.toPrecision(2)); // 999,999 rounds to 1,000,000, so pick the unit after
  const [unit, div] = rounded >= 1e6 ? ['M', 1e6] : ['K', 1e3];
  return { text: `$${Number((rounded / div).toPrecision(2))}${unit}`, exact: rounded === value };
}

// "~$100K" for 99,749. Always approximate: the site's headline total.
export function fundingDisplay(value) {
  return value ? `~${compact(value).text}` : null;
}

// "$70K" for 70,000, "~$73K" for 72,500: the "~" only when rounding changed the number.
export function compactAmount(value) {
  if (!value) return null;
  const { text, exact } = compact(value);
  return exact ? text : `~${text}`;
}

// Manuscript peer reviews: one entry per review report, journal and year only (the list is
// public, and peer review is confidential). `status: "in progress"` marks an accepted review
// that is not yet submitted; it is counted and never printed.
const REVIEW_STATUSES = new Set(['in progress']);

export function validatePeerReviews(peerReviews) {
  const reviews = peerReviews.reviews;
  if (!Array.isArray(reviews)) throw new Error('data/peer-reviews.json: "reviews" must be a list.');
  reviews.forEach((r, i) => {
    const where = `data/peer-reviews.json reviews[${i}]`;
    if (typeof r.journal !== 'string' || !r.journal.trim()) {
      throw new Error(`${where}: journal must be non-empty text.`);
    }
    if (!Number.isInteger(r.year)) throw new Error(`${where} (${r.journal}): year must be an integer.`);
    if (r.status !== undefined && !REVIEW_STATUSES.has(r.status)) {
      throw new Error(`${where} (${r.journal}): unknown status "${r.status}". Use "in progress" or leave it out.`);
    }
    for (const key of Object.keys(r)) {
      if (!['journal', 'year', 'status'].includes(key)) {
        throw new Error(
          `${where} (${r.journal}): unknown field "${key}". Record the journal and the year only; ` +
            'a title, manuscript ID or author name must not be published.',
        );
      }
    }
  });
}

export const peerReviewCount = (peerReviews) => (peerReviews.reviews ?? []).length;

// One row per journal, the journal reviewed for most recently first (ties by name):
// [{ journal, count, years: [2023, 2024] }]. `years` lists each year once.
export function peerReviewJournals(peerReviews) {
  const byJournal = new Map();
  for (const { journal, year } of peerReviews.reviews ?? []) {
    const row = byJournal.get(journal) ?? { journal, count: 0, years: [] };
    row.count += 1;
    if (!row.years.includes(year)) row.years.push(year);
    byJournal.set(journal, row);
  }
  const rows = [...byJournal.values()];
  for (const row of rows) row.years.sort((a, b) => a - b);
  const latest = (row) => row.years[row.years.length - 1];
  return rows.sort((a, b) => latest(b) - latest(a) || a.journal.localeCompare(b.journal));
}

export function derivedFacts(data) {
  const talks = talkCounts(data.talks);
  const total = fundingTotal(data.awards);
  return {
    peerReviewCount: peerReviewCount(data.peerReviews),
    menteeCount: menteeCount(data.mentorship),
    invitedTalksPanels: talks.invitedTalksPanels,
    conferenceEvents: talks.conferenceEvents,
    invitedCount: talks.invited,
    fundingTotal: total,
    fundingDisplay: fundingDisplay(total),
    fundingCash: fundingCash(data.awards),
    fundingInKind: fundingInKind(data.awards),
  };
}

// Prose in the data layer is LaTeX, so a bare &, %, # or _ breaks the PDF build with an error
// that points at a generated file. Catch it here instead, naming the source file and the path
// to the value (e.g. `entries[6].name`). Skipped: keys that are never printed as text (ids,
// URLs, file paths, profile ids) and comment keys. Emails ARE printed as text, so they are
// checked.
const NOT_PROSE = new Set(['id', 'url', 'src', 'website', 'logo', 'profiles']);
const BARE = /(^|[^\\])[&%#_]/;

export function assertNoBareSpecials(value, file, path = '') {
  if (typeof value === 'string') {
    if (BARE.test(value)) {
      throw new Error(`${file}: "${path}" has a bare LaTeX special (& % # _); escape it with \\.`);
    }
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => assertNoBareSpecials(v, file, `${path}[${i}]`));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (!NOT_PROSE.has(k) && !k.startsWith('_')) assertNoBareSpecials(v, file, path ? `${path}.${k}` : k);
    }
  }
}
