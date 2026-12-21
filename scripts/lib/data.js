// SOURCE — you own this file. Edit freely, by hand or by agent.
//
// scripts/lib/data.js
//
// The keystone "single load step" (CLAUDE.md / ARCHITECTURE.md): one place assembles
// the in-memory data object that every PURE render script reads. emit-metrics-tex.js,
// bib-to-json.js and render-cv.js all call loadData() so there is exactly one shape and
// one set of parsing rules. Malformed input fails loudly here, once, at build time.
//
// This module is OFFLINE and PURE: it only reads files already on disk
// (data/*.json written by the networked ingest, cv/publications.bib hand-curated).
// It never makes a network call — rendering must succeed when ORCID/Scholar are down.

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parse as parseBibtex } from '@retorquere/bibtex-parser';
import {
  validateMentorship,
  validateTalks,
  validateAwards,
  validateEducation,
  validatePeerReviews,
  assertNoBareSpecials,
} from './derive.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const readJson = (rel) => JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
const readJsonIfExists = (rel) =>
  existsSync(join(ROOT, rel)) ? readJson(rel) : null;

// The bibtex-parser decodes LaTeX accents to Unicode and renders \textbf{} as <b>..</b>.
// We strip those HTML-ish tags everywhere; the owner is flagged in data, never as markup.
const stripTags = (s) => String(s ?? '').replace(/<\/?[a-z]+>/gi, '').trim();

// `\textbf{Yang, Yili}` is how the owner marks themselves in the .bib. After parsing it
// arrives as a bolded chunk. The owner is flagged ONLY when the bolded surname is actually
// "Yang" — guarding against stray bolding (e.g. one entry bolds the "and others" et-al
// token, which must NOT become the owner). Genuine owner variants ("Yang, Y") canonicalize
// to "Yili Yang".
const OWNER_NAME = 'Yili Yang';

function formatAuthor(a) {
  const rawLast = a.lastName ?? '';
  const rawFirst = a.firstName ?? '';
  const bolded = /<b>/i.test(rawLast) || /<b>/i.test(rawFirst);
  const last = stripTags(rawLast);
  const first = stripTags(rawFirst);

  // BibTeX "and others" -> et al. (never a real author, never the owner).
  if (!first && /^others$/i.test(last)) {
    return { name: 'et al.', isOwner: false, etAl: true };
  }

  let name;
  if (last.includes(',') && !first) {
    // "Yang, Yili" (a single braced chunk) -> "Yili Yang"
    const [l, f] = last.split(',').map((x) => x.trim());
    name = (f ? `${f} ` : '') + l;
  } else {
    name = `${first ? `${first} ` : ''}${last}`;
  }
  name = name.trim();

  const isOwner = bolded && /\byang\b/i.test(last);
  return { name: isOwner ? OWNER_NAME : name, isOwner };
}

const DOI_RE = /10\.\d{4,9}\/[^\s,}]+/i;
function extractDoi(fields) {
  if (fields.doi) return String(fields.doi).replace(/^doi:/i, '').trim();
  for (const v of [fields.note, fields.url, fields.howpublished]) {
    const m = v && String(v).match(DOI_RE);
    if (m) return m[0];
  }
  return '';
}

function venueOf(entry) {
  const f = entry.fields;
  switch (entry.type) {
    case 'article':
      return stripTags(f.journal ?? '');
    case 'inproceedings':
      return stripTags(f.booktitle ?? f.journal ?? '');
    default:
      return stripTags(f.howpublished ?? f.journal ?? f.booktitle ?? '');
  }
}

// Normalize one raw bibtex entry into the shape outputs consume. No LaTeX/HTML markup
// survives into this object; the owner is a boolean per author.
function normalizeEntry(entry) {
  const f = entry.fields;
  const keywords = (Array.isArray(f.keywords) ? f.keywords : [f.keywords])
    .filter(Boolean)
    .map((k) => stripTags(k).toLowerCase());
  const doi = extractDoi(f);
  const yearNum = parseInt(f.year, 10);

  return {
    key: entry.key,
    type: entry.type,
    title: stripTags(f.title ?? '').replace(/\s+/g, ' '),
    authors: (f.author ?? []).map(formatAuthor),
    venue: venueOf(entry),
    year: Number.isFinite(yearNum) ? yearNum : null,
    doi,
    url: f.url ? stripTags(f.url) : doi ? `https://doi.org/${doi}` : '',
    dataset: keywords.includes('dataset'),
  };
}

export function loadData() {
  const stats = readJson('data/stats.json');

  const parsed = parseBibtex(readFileSync(join(ROOT, 'cv/publications.bib'), 'utf8'));
  if (parsed.errors?.length) {
    throw new Error(
      `cv/publications.bib has ${parsed.errors.length} parse error(s): ` +
        JSON.stringify(parsed.errors.slice(0, 3)),
    );
  }
  const publications = parsed.entries.map(normalizeEntry);

  // Hand-authored prose sources (Phase C). Optional so Phase B works before they exist.
  // experience.json is wrapped in an object so it can carry its own `_edit` marker; a bare
  // top-level array has nowhere to put one.
  const experience = readJsonIfExists('data/experience.json')?.jobs ?? [];

  // Figures no API can supply. Split out of stats.json's old `static` block so that file
  // could become 100% machine-written — see data/service.json.
  const service = readJsonIfExists('data/service.json') ?? {};

  // Phase E: the remaining prose blocks, lifted out of ONE-PAGE.tex so no output holds a
  // hand-typed fact (invariant 4) and every block becomes selectable per application.
  // Same optional-with-default pattern as `experience` above.
  const skills = readJsonIfExists('data/skills.json') ?? { groups: [] };
  const awards = readJsonIfExists('data/awards.json') ?? { awards: [] };
  const collaborations =
    readJsonIfExists('data/collaborations.json') ?? { industry: [], academic: [] };
  const taglines = readJsonIfExists('data/taglines.json') ?? { default: null, options: [] };

  // Courses taught, demonstrated or designed, each with its level, dates and class size, the
  // record a faculty application asks for. Optional: without it the biosketch prints no
  // Teaching section. Cited from an application as `teach:<id>`.
  const teaching = readJsonIfExists('data/teaching.json') ?? { entries: [] };

  // Results of papers (a precision, an experiment count), each tied to one .bib entry, so a
  // statement cites a figure instead of typing it. Cited as `find:<id>`.
  const findings = readJsonIfExists('data/findings.json') ?? { entries: [] };

  // The lists behind the derived counts, and the facts that used to be typed into the .tex
  // shells (docs/superpowers/specs/2026-11-27-cv-site-ssot-design.md). Required: a CV built
  // without them would print empty sections, so a missing file fails here, loudly.
  const education = readJson('data/education.json');
  const mentorship = readJson('data/mentorship.json');
  const talks = readJson('data/talks.json');
  const peerReviews = readJson('data/peer-reviews.json');
  const initiatives = readJson('data/initiatives.json');
  const profile = readJson('data/profile.json');

  // What the website shows beyond the CV facts, for the static page that
  // scripts/render-site.js writes (index.html). The browser modules fetch the same files.
  // Optional: the CV builds never read them, and a missing file leaves that part of the page
  // to the browser. livability-atlas.json and steam.json are ingest-written and may be absent
  // in a checkout; without steam.json the page has no Play section.
  // A show_repo.json entry with `expand` names its own data file, which render-site.js reads.
  const pillTags = readJsonIfExists('data/pill-tags.json');
  const flagships = readJsonIfExists('data/flagships.json')?.flagships ?? [];
  const showRepo = readJsonIfExists('data/show_repo.json')?.repos ?? [];
  const atlas = readJsonIfExists('data/livability-atlas.json');
  const steam = readJsonIfExists('data/steam.json');

  return validateData({
    stats,
    service,
    publications,
    experience,
    skills,
    awards,
    collaborations,
    taglines,
    teaching,
    findings,
    education,
    mentorship,
    talks,
    peerReviews,
    initiatives,
    profile,
    pillTags,
    flagships,
    showRepo,
    atlas,
    steam,
  });
}

// The checks every build runs on the hand-written lists, before LaTeX or the browser meets
// them. Each failure names the file and the entry. Returns the data unchanged.
export function validateData(data) {
  validateFindings(data.findings, data.publications);
  validateMentorship(data.mentorship);
  validateTalks(data.talks);
  validateAwards(data.awards);
  validateEducation(data.education);
  validatePeerReviews(data.peerReviews);
  for (const [file, value] of Object.entries({
    'data/education.json': data.education,
    'data/mentorship.json': data.mentorship,
    'data/talks.json': data.talks,
    'data/peer-reviews.json': data.peerReviews,
    'data/initiatives.json': data.initiatives,
    'data/profile.json': data.profile,
    'data/awards.json': data.awards,
  })) {
    assertNoBareSpecials(value, file);
  }
  return data;
}

// Each finding needs an id, text, a source, and a paper that is in cv/publications.bib.
function validateFindings(findings, publications) {
  if (!findings) return;
  const keys = new Set((publications ?? []).map((p) => p.key));
  const seen = new Set();
  for (const f of findings.entries ?? []) {
    const where = `data/findings.json "${f.id ?? '?'}"`;
    if (!f.id || !f.text || !f.source) throw new Error(`${where}: needs id, text and source.`);
    if (seen.has(f.id)) throw new Error(`${where}: id appears twice.`);
    seen.add(f.id);
    if (!keys.has(f.pub)) throw new Error(`${where}: pub "${f.pub}" is not in cv/publications.bib.`);
  }
}

// The one publication order: undated (in preparation, submitted) first as current work, then
// newest year first. Array.prototype.sort is stable, so ties keep the .bib's order. The
// website list (bib-to-json.js) and the biosketch's generated \nocite list both use it.
export function sortPublications(publications) {
  return [...publications].sort((a, b) => (b.year ?? Infinity) - (a.year ?? Infinity));
}

// ── Id lookup, for the application firewall ──────────────────────────────────
// scripts/verify-application.js resolves citation tokens (`skill:pytorch`,
// `exp:woodwell.b3`, …) against these. Built here rather than in the verifier so the
// index and the loader can never disagree about what an id means.

export function indexSkills(skills) {
  const byId = new Map();
  for (const g of skills.groups ?? []) {
    for (const line of g.lines ?? []) {
      for (const item of line.items ?? []) byId.set(item.id, { ...item, group: g.id });
    }
  }
  return byId;
}

export function indexExperienceBullets(experience) {
  const byId = new Map();
  for (const job of experience) {
    for (const target of ['onepage', 'biosketch']) {
      for (const b of job[target]?.bullets ?? []) {
        // `exp:<jobId>.<bulletId>` — unique because onepage ids are o*, biosketch b*.
        byId.set(`${job.id}.${b.id}`, { ...b, job: job.id, target });
      }
    }
  }
  return byId;
}

export function indexCollaborations(collaborations) {
  const byId = new Map();
  for (const c of collaborations.industry ?? []) byId.set(c.id, { ...c, kind: 'industry' });
  for (const line of collaborations.academic ?? []) {
    for (const c of line) byId.set(c.id, { ...c, kind: 'academic' });
  }
  return byId;
}

// Dotted path into a data object (stats.json, service.json, profile.json), e.g.
// `scholar.citations` or `profiles.orcid`.
// Returns undefined when any segment is missing — the caller reports the dangling token.
export function resolveStatsPath(stats, path) {
  return path.split('.').reduce((node, key) => (node == null ? undefined : node[key]), stats);
}

// Counts derived BY BIB TYPE (the chosen rule): each number means exactly what its label
// says, and stays consistent with the publication list it is counted from.
export function pubCounts(publications) {
  return {
    journalPapers: publications.filter((p) => p.type === 'article').length,
    conferences: publications.filter((p) => p.type === 'inproceedings').length,
    datasets: publications.filter((p) => p.dataset).length,
    total: publications.length,
  };
}
