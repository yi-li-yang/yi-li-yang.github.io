// SOURCE — you own this file. Edit freely, by hand or by agent.
//
// scripts/tailor.js
//
// PURE, OFFLINE. Renders ONE job application into build/<slug>/: a tailored one-pager plus its
// cover letter in both LaTeX and plain text.
//
//   npm run tailor -- <slug>
//
// Verification runs FIRST, here, not as a separate step you have to remember. A dangling
// citation aborts before a single file is written. The firewall can be declined deliberately
// (--skip-verify) but never skipped by forgetting.
//
// The manifest SELECTS facts by id from the data layer and may compress the wording of an
// experience bullet. It cannot introduce a fact: skills, awards, collaborations, taglines and
// publications are chosen by id and their text comes from data/, never from the manifest.
//
// build/<slug>/ is SELF-CONTAINED: the .cls, fonts/ and the two style files are copied in, because
// fontspec resolves `Path = fonts/...` (vp-brand-fonts.sty) against the compile working
// directory rather than against itself. Copying them is what lets the directory compile
// standalone — in CI, or locally if a TeX toolchain ever gets installed.

import { readFileSync, existsSync, writeFileSync, cpSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadData, indexSkills, indexCollaborations, ROOT } from './lib/data.js';
import { requireApplication, letterContext, cvKinds, cvExtras } from './lib/applications.js';
import { renderPartial, env } from './lib/render.js';
import {
  awardEntries,
  awardsView,
  sharedJobs,
  canonicalJobs,
  TAILORED_BLOCKS,
  SHARED_BLOCKS,
} from './lib/cv-jobs.js';
import { listStatements, statementContext } from './lib/statements.js';

const args = process.argv.slice(2);
const skipVerify = args.includes('--skip-verify');
const slug = args.find((a) => !a.startsWith('-'));

if (!slug) {
  console.error('usage: npm run tailor -- <slug> [--skip-verify]');
  console.error('       run `npm run apps` to list applications');
  process.exit(2);
}

const app = requireApplication(slug, 'npm run tailor -- <slug>');

// ── The firewall, folded in ──────────────────────────────────────────────────
// Runs as a child process so there is exactly one implementation of the checks and one
// report format, shared with `npm run verify:app`.
if (!skipVerify) {
  try {
    execFileSync(process.execPath, [join(ROOT, 'scripts/verify-application.js'), slug], {
      stdio: 'inherit',
    });
  } catch {
    console.error('\nverification failed — nothing was rendered. Fix the citations and retry.');
    process.exit(1);
  }
}

const manifest = JSON.parse(readFileSync(join(app.dir, 'manifest.json'), 'utf8'));
const letterPath = join(app.dir, 'letter.json');
const letterDoc = existsSync(letterPath) ? JSON.parse(readFileSync(letterPath, 'utf8')) : null;

const data = loadData();
const { profile } = data;
const skillById = indexSkills(data.skills);
const collabById = indexCollaborations(data.collaborations);
const pubByKey = new Map(data.publications.map((p) => [p.key, p]));
const awardById = new Map((data.awards.awards ?? []).map((a) => [a.id, a]));
const taglineById = new Map((data.taglines.options ?? []).map((t) => [t.id, t]));

// Belt-and-braces: verify-application.js reports unresolvable selections properly. This only
// fires if that was skipped.
const must = (value, token) => {
  if (value === undefined || value === null) {
    console.error(`unresolvable selection: ${token} — run \`npm run verify:app -- ${slug}\``);
    process.exit(1);
  }
  return value;
};

const outDir = `build/${slug}`;
const src = `${app.rel}/manifest.json`;
const cmd = `npm run tailor -- ${slug}`;
const kinds = cvKinds(manifest);
const wants = (k) => kinds.includes(k);
const abs = join(ROOT, outDir);
mkdirSync(abs, { recursive: true });

if (wants('onepage')) {

// ── Skills ───────────────────────────────────────────────────────────────────
// Tailored lines always use `break` (\\) rather than the canonical CV's mix of break and
// paragraph styles — it is the more compact of the two, and fitting one page matters more on
// a variant than matching the original's vertical rhythm.
const skills = {
  groups: (manifest.skills ?? []).map((g) => ({
    id: g.group,
    title:
      g.title ??
      must(data.skills.groups.find((x) => x.id === g.group), `skill group ${g.group}`).title,
    lines: g.lines.map((ids, i) => ({
      id: `${g.group}-${i}`,
      after: i === g.lines.length - 1 ? undefined : 'break',
      items: ids.map((id) => must(skillById.get(id), `skill:${id}`)),
    })),
  })),
};

const publications = (manifest.publications ?? []).map((key) =>
  must(pubByKey.get(key), `pub:${key}`),
);
// Each with its own amount (awardsView), never the funding total.
const awards = awardsView(
  awardEntries(manifest).map(({ id, text }) => ({ ...must(awardById.get(id), `award:${id}`), text })),
);

// Academic ids arrive flat and are chunked three per line, matching the canonical layout.
const chunk = (arr, n) =>
  arr.reduce((rows, x, i) => (i % n ? rows[rows.length - 1].push(x) : rows.push([x]), rows), []);
const collaborations = {
  industry: (manifest.collaborations?.industry ?? []).map((id) =>
    must(collabById.get(id), `collab:${id}`),
  ),
  academic: chunk(
    (manifest.collaborations?.academic ?? []).map((id) => must(collabById.get(id), `collab:${id}`)),
    3,
  ),
};

const tagline = manifest.tagline
  ? must(taglineById.get(manifest.tagline), `tagline:${manifest.tagline}`)
  : null;

// ── Render the tailored partials ─────────────────────────────────────────────
// TAILORED_BLOCKS are chosen from the manifest; SHARED_BLOCKS (header, education, links) are
// the same for every reader. Both lists live in lib/cv-jobs.js, where a test checks that
// together they cover every \input in ONE-PAGE.tex.

const emit = (block, context) =>
  renderPartial({
    script: 'tailor.js',
    cmd,
    template: `onepage-${block}.tex.njk`,
    out: `${outDir}/${block}.tex`,
    src,
    context,
  });

emit('tagline', { tagline });
emit('skills', { skills });
emit('experience', { experience: manifest.experience ?? [] });
emit('publications', { publications });
emit('awards', { awards });
emit('collaborations', { collaborations });

// Rendered fresh from the data, not copied from cv/onepage/generated/, so a profile or
// education change shows up without a separate `npm run build`.
for (const job of sharedJobs(data, outDir)) renderPartial({ ...job, script: 'tailor.js', cmd });
} // wants('onepage')

// ── Self-contained compile context ───────────────────────────────────────────
// The class, the fonts and the two style files must sit beside the shell, since fontspec
// resolves `Path = fonts/...` against the compile working directory. Copied every run, so a
// change to the class, the fonts or the visual system reaches an existing build directory.
// visual-preference.sty is copied verbatim from the visual-preference skill; vp-brand-fonts.sty
// loads the brand fonts from fonts/ (see cv/visual-preference/).
for (const asset of ['deedy-resume-openfont.cls', 'fonts']) {
  cpSync(join(ROOT, 'cv/onepage', asset), join(abs, asset), { recursive: true });
}
const VP_STYLES = ['visual-preference.sty', 'vp-brand-fonts.sty'];
for (const f of VP_STYLES) cpSync(join(ROOT, 'cv/visual-preference', f), join(abs, f));

// ── The shell (one-pager) ────────────────────────────────────────────────────────────────
// A copy of ONE-PAGE.tex whose \input paths point at this application's partials, which now
// sit beside it — so the redirect is simply dropping the `generated/` prefix.
// metrics.tex is the one partial copied in: the derived counts are identical for every reader
// and come from scripts/emit-metrics-tex.js (`npm run build`).
if (wants('onepage')) {
let shell = readFileSync(join(ROOT, 'cv/onepage/ONE-PAGE.tex'), 'utf8');
for (const b of [...TAILORED_BLOCKS, ...SHARED_BLOCKS, 'metrics']) {
  shell = shell.replace(`\\input{generated/${b}.tex}`, `\\input{${b}.tex}`);
}
const metrics = join(ROOT, 'cv/onepage/generated/metrics.tex');
if (!existsSync(metrics)) {
  console.error('missing cv/onepage/generated/metrics.tex — run `npm run build` first.');
  process.exit(1);
}
cpSync(metrics, join(abs, 'metrics.tex'));

writeFileSync(join(abs, 'cv.tex'), shell, 'utf8');
console.log(`wrote ${outDir}/cv.tex  (compile this for the tailored one-pager)`);
}

// ── The full academic CV ─────────────────────────────────────────────────────
// manifest.cv = "biosketch": the canonical biosketch, plus any details manifest.cvExtras switches
// on, rendered fresh from the data
// into build/<slug>/biosketch/ so the document of record matches this commit. The shell
// reaches the bib as ../publications, so the bib sits one level up, beside it.
if (wants('biosketch')) {
  const bdir = join(abs, 'biosketch');
  rmSync(bdir, { recursive: true, force: true });
  mkdirSync(join(bdir, 'generated'), { recursive: true });
  for (const job of canonicalJobs(data, { extras: cvExtras(manifest) }).filter((j) =>
    j.out.startsWith('cv/biosketch/generated/'),
  )) {
    renderPartial({
      ...job,
      out: job.out.replace('cv/biosketch/', `${outDir}/biosketch/`),
      script: 'tailor.js',
      cmd,
    });
  }
  const bmetrics = join(ROOT, 'cv/biosketch/generated/metrics.tex');
  if (!existsSync(bmetrics)) {
    console.error('missing cv/biosketch/generated/metrics.tex — run `npm run build` first.');
    process.exit(1);
  }
  cpSync(bmetrics, join(bdir, 'generated/metrics.tex'));
  for (const f of ['BIOSKETCH.tex', 'resume.cls']) cpSync(join(ROOT, 'cv/biosketch', f), join(bdir, f));
  // The full CV uses the same visual system; it finds the fonts at ../fonts/.
  for (const f of VP_STYLES) {
    cpSync(join(ROOT, 'cv/visual-preference', f), join(bdir, f));
  }
  cpSync(join(ROOT, 'cv/publications.bib'), join(abs, 'publications.bib'));
  console.log(`wrote ${outDir}/biosketch/BIOSKETCH.tex  (the full CV; XeLaTeX + bibtex)`);
}

// ── Cover letter ─────────────────────────────────────────────────────────────
if (letterDoc) {
  // The sender (name, email, phone, city) comes from data/profile.json, never letter.json.
  const context = letterContext(letterDoc, profile);
  const lsrc = `${app.rel}/letter.json`;
  renderPartial({
    template: 'coverletter.tex.njk',
    out: `${outDir}/letter.tex`,
    src: lsrc,
    context,
    script: 'tailor.js',
    cmd,
  });
  // No banner: this file gets pasted into application forms verbatim.
  renderPartial({
    template: 'coverletter.txt.njk',
    out: `${outDir}/letter.txt`,
    src: lsrc,
    context,
    banner: false,
  });
  // The markdown twin, for review by someone who is not going to read letter.json — pasted
  // into a Google Doc, marked up, exported as a PDF from there.
  //
  // It lands in the APPLICATION directory, not build/, and it is the only output that does.
  // Everything else here needs LaTeX, so it has to wait for CI; markdown does not, and making
  // someone push and wait to read their own letter would be silly. It is still DERIVED — the
  // template says so in its first line, and the next run of this script overwrites it.
  //
  // banner: false for the same reason as the .txt — the provenance header is a LaTeX `%`
  // comment, and this file gets pasted somewhere. The template carries its own warning.
  renderPartial({
    template: 'coverletter.md.njk',
    out: `${app.rel}/letter.md`,
    src: lsrc,
    context,
    banner: false,
  });
} else {
  console.log(`no ${app.rel}/letter.json — skipped the cover letter`);
}

// ── Statements ───────────────────────────────────────────────────────────────
// One whole document per statements/<name>.json, beside a markdown twin in the application
// directory (statements/<name>.md) for review, as the letter has letter.md.
const texesc = env.getFilter('texesc');
const statements = listStatements(app.dir);
for (const { name, file, doc } of statements) {
  const context = { ...statementContext(doc, data, texesc), file, pageLimit: doc.pageLimit };
  const ssrc = `${app.rel}/${file}`;
  renderPartial({ template: 'statement.tex.njk', out: `${outDir}/${name}.tex`, src: ssrc, context, script: 'tailor.js', cmd });
  renderPartial({ template: 'statement.md.njk', out: `${app.rel}/statements/${name}.md`, src: ssrc, context, banner: false });
}

// What CI compiles and how: which CVs (cv is the CV of record, cvs every CV to build), and each
// statement with its page limit.
writeFileSync(
  join(abs, 'documents.json'),
  JSON.stringify(
    {
      cv: kinds[0],
      cvs: kinds,
      letter: Boolean(letterDoc),
      statements: statements.map(({ name, doc }) => ({ name, pageLimit: doc.pageLimit ?? null })),
    },
    null,
    2,
  ) + '\n',
);

console.log(`\n${app.status}/${slug} → ${outDir}/`);
