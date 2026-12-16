// SOURCE — you own this file. Edit freely, by hand or by agent.
//
// scripts/preview-pdf.js — `npm run pdf -- <slug>`
//
// Compiles an application's tailored CV, cover letter and statements LOCALLY with Tectonic, so you can
// look at the layout without a push-and-wait cycle. Roughly one second once Tectonic has
// cached its package bundle.
//
// It writes ONLY into build/<slug>/, which is gitignored. It deliberately does NOT put a PDF
// next to the manifest, because CI writes those and invariant 2 says no byte has two authors:
// a locally-built cv.pdf sitting in applications/ would be indistinguishable from the one an
// employer actually received, and the two would silently disagree about the date stamp.
//
// So: this is a preview. CI remains the only thing that produces a document of record.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/data.js';
import { requireApplication } from './lib/applications.js';

const slug = process.argv[2];
if (!slug) {
  console.error('usage: npm run pdf -- <slug>');
  console.error('       run `npm run apps` to list them');
  process.exit(2);
}
requireApplication(slug, 'npm run pdf -- <slug>');

const dir = join(ROOT, 'build', slug);
const docsFile = join(dir, 'documents.json');
if (!existsSync(docsFile)) {
  console.error(`no build/${slug}/documents.json — run \`npm run tailor -- ${slug}\` first.`);
  process.exit(1);
}
// What tailor.js rendered: which CV, whether a letter, and each statement's page limit.
const docs = JSON.parse(readFileSync(docsFile, 'utf8'));

// Tectonic is a single binary and may well not be on PATH; say how to get it rather than
// letting node throw ENOENT at someone who has never heard of it.
try {
  execFileSync('tectonic', ['--version'], { stdio: 'ignore', windowsHide: true });
} catch {
  console.error('tectonic not found on PATH.');
  console.error('  Get the single binary from https://github.com/tectonic-typesetting/tectonic/releases');
  console.error('  (CI installs the same version — see TECTONIC_VERSION in tailor-cv.yml.)');
  process.exit(1);
}

const compile = (doc) =>
  execFileSync('tectonic', ['--keep-logs', doc], { cwd: dir, stdio: 'inherit', windowsHide: true });

// Pages from the log rather than the PDF, so no PDF tooling is needed.
const pagesOf = (name) => {
  const log = join(dir, `${name}.log`);
  if (!existsSync(log)) return null;
  const m = [...readFileSync(log, 'utf8').matchAll(/Output written on \S+ \((\d+) pages?,/g)].pop();
  return m ? Number(m[1]) : null;
};

let failed = false;

if (docs.cv === 'onepage') {
  compile('cv.tex');
  // The one-page rule is asserted in CI, but finding out here costs nothing and saves a round trip.
  const pages = pagesOf('cv');
  if (pages && pages !== 1) {
    console.error(`\n  ${pages} pages — CI will reject this. Trim the manifest:`);
    console.error('    fewer experience bullets, fewer skill lines, fewer publications,');
    console.error('    or drop the academic collaborations block.');
    failed = true;
  } else {
    console.log(`\n  one page ✓   build/${slug}/cv.pdf`);
  }
} else {
  // The full academic CV is pdfLaTeX + bibtex (see build-cv.yml), not Tectonic.
  console.log(`\n  full CV: compile build/${slug}/biosketch/BIOSKETCH.tex with pdfLaTeX + bibtex`);
  console.log("    (openin_any=a BIBINPUTS='.:..:'), or read the CI artifact.");
}

if (docs.letter) compile('letter.tex');

for (const { name, pageLimit } of docs.statements ?? []) {
  compile(`${name}.tex`);
  const pages = pagesOf(name);
  const over = pageLimit && pages > pageLimit;
  console.log(`  ${over ? '✗' : '✓'} ${name}: ${pages ?? '?'} page(s)${pageLimit ? `, limit ${pageLimit}` : ''}`);
  if (over) failed = true;
}

process.exit(failed ? 1 : 0);
