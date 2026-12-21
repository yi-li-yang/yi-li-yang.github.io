// SOURCE — you own this file. Edit freely, by hand or by agent.
//
// scripts/lib/applications.js
//
// An application's STATUS is its directory: applications/{drafting,submitted,closed}/<slug>/.
// The directory tree is the record — there is no index file to drift out of sync with it.
//
// The sources of an application (job.md, manifest.json, letter.json, statements/*.json) are
// committed here; its PDFs are not. CI builds them as artifacts, and a submission tag
// (submitted/<slug>-YYYYMMDD) attaches them to a release (.github/workflows/tailor-cv.yml).
// APPLICATIONS_DIR can point the commands at an applications/ folder elsewhere; by default it
// is this repository's own.
//
// That layout has exactly one hazard: an application's path changes when its status does. If
// commands took paths, every status change would break muscle memory and half the docs. So no
// command ever takes a status — they take a slug, and this module finds it. Promoting an
// application from drafting to submitted changes nothing about how you build it.

import { readdirSync, existsSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { ROOT } from './data.js';

export const STATUSES = ['drafting', 'submitted', 'closed'];

// What `npm run tailor -- <slug>` will render locally. `closed` is excluded: a closed
// application is finished, and rebuilding it is almost always a mistake.
//
// CI is stricter still — it rebuilds only `drafting`, because a submitted application's PDFs
// are the record of what was actually sent and must stop moving. See .github/workflows/
// tailor-cv.yml. Local and CI scope differ on purpose; this constant is the local one.
export const BUILDABLE = ['drafting', 'submitted'];

// Which CV an application sends, named by manifest.cv:
//   onepage    (the default) a one-pager tailored from the manifest's selections
//   biosketch  the full academic CV, cv/biosketch/BIOSKETCH.tex, rendered from the data.
//              Never re-selected or reworded: a faculty post asks for the whole record. It
//              may only add the details manifest.cvExtras switches on (CV_EXTRAS below).
// manifest.cv may also be a list, such as ["biosketch", "onepage"]: the first is the CV of
// record (cv.pdf); each other is built beside it as cv-<kind>.pdf.
export const CV_KINDS = ['onepage', 'biosketch'];

// Extra details an application's full CV may show beyond the website CV, named by
// manifest.cvExtras. The website CV is the general version; an application's CV is a
// tailored version, so a fact that suits one application can be shown there alone. The
// facts themselves live once, in data/**; an extra only switches on printing them.
export const CV_EXTRAS = {
  'mentee-details': "each mentee's role and where they went next (data/mentorship.json role, next)",
};
export const cvExtras = (manifest) => manifest.cvExtras ?? [];
export const cvKinds = (manifest) => {
  const v = manifest.cv ?? 'onepage';
  return Array.isArray(v) ? v : [v];
};
export const cvKind = (manifest) => cvKinds(manifest)[0];

export const APPS = process.env.APPLICATIONS_DIR
  ? resolve(process.env.APPLICATIONS_DIR)
  : join(ROOT, 'applications');

// Where an application lives, relative to ROOT and with forward slashes, because callers build
// output paths from it (`${app.rel}/letter.md`) and pass them to writers that join them to ROOT.
// When APPLICATIONS_DIR is outside ROOT this starts with `../`, which those joins handle.
export const appRel = (status, slug) =>
  relative(ROOT, join(APPS, status, slug)).split(sep).join('/');

const slugsIn = (status) => {
  const dir = join(APPS, status);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(
    (name) =>
      statSync(join(dir, name)).isDirectory() && existsSync(join(dir, name, 'manifest.json')),
  );
};

/**
 * Resolve a slug to wherever it currently lives.
 * Returns { slug, status, dir, rel } or null when there is no such application.
 *
 * Throws when the same slug exists under two statuses — the one way this layout can genuinely
 * go wrong, and silently building the wrong one would be worse than stopping.
 */
export function findApplication(slug) {
  const hits = STATUSES.filter((s) => slugsIn(s).includes(slug));

  if (hits.length > 1) {
    throw new Error(
      `"${slug}" exists under ${hits.length} statuses (${hits.join(', ')}). ` +
        `An application has one status. Delete the stale copy before continuing.`,
    );
  }
  if (!hits.length) return null;

  const status = hits[0];
  const rel = appRel(status, slug);
  return { slug, status, rel, dir: join(APPS, status, slug) };
}

/** Every application, newest-status-first, with its manifest.meta for display. */
export function listApplications() {
  const out = [];
  for (const status of STATUSES) {
    for (const slug of slugsIn(status).sort()) {
      const rel = appRel(status, slug);
      const dir = join(APPS, status, slug);
      let meta = {};
      try {
        meta = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')).meta ?? {};
      } catch {
        // A manifest that won't parse is still an application worth listing — `npm run apps`
        // should show it as broken rather than pretend it isn't there.
        meta = { note: '(manifest.json could not be parsed)' };
      }
      out.push({
        slug,
        status,
        rel,
        dir,
        meta,
        hasLetter: existsSync(join(dir, 'letter.json')),
        // PDFs are no longer committed anywhere: CI builds them, and a submitted version is
        // kept as a release of this repository. So this answers "is there a
        // local build to look at?", from build/<slug>/.
        hasPdf: existsSync(join(ROOT, 'build', slug, 'documents.json')),
      });
    }
  }
  return out;
}

/** Resolve or exit with a message naming what to run to see the valid slugs. */
export function requireApplication(slug, command) {
  const app = findApplication(slug);
  if (!app) {
    console.error(`no application "${slug}".  Run \`npm run apps\` to list them.`);
    if (command) console.error(`usage: ${command}`);
    process.exit(2);
  }
  return app;
}

// ── The cover letter's sender ────────────────────────────────────────────────
// Name and contact line come from data/profile.json, the one place they are typed. They used
// to be typed into each letter.json, a second copy that drifted (two email spellings).
const BAR = ' \\textbar{} ';

export function senderBlock(profile) {
  return {
    name: `${profile.name}, ${profile.credentials}`,
    contact: [profile.email, profile.phone, profile.location].join(BAR),
  };
}

/**
 * The context the three cover-letter templates render. A `sender` still present in an older
 * letter.json is ignored, and `warn` is told once, so nobody edits it expecting an effect.
 */
export function letterContext(letterDoc, profile, warn = console.warn) {
  if (letterDoc.sender) {
    warn('letter.json has a `sender` block; it is ignored. The sender comes from data/profile.json.');
  }
  return {
    sender: senderBlock(profile),
    recipient: letterDoc.recipient,
    date: letterDoc.date,
    letter: letterDoc.letter,
  };
}
