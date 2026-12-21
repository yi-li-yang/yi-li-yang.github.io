// SOURCE — you own this file. Edit freely, by hand or by agent.
//
// scripts/lib/statements.js
//
// PURE. Statements are the documents an academic application asks for beside the CV: a
// research plan, a teaching statement, an equality, diversity and inclusion (EDI) statement, a
// page of key papers. They are cover letters in all but name, so they follow the letter's rules:
// every paragraph carries `src` tokens, scripts/verify-application.js checks them before
// anything renders, and the prose lives in one JSON file per document.
//
//   applications/<status>/<slug>/statements/<name>.json
//
//   {
//     "title": "Research plan",          printed as the document heading
//     "pageLimit": 3,                    CI rejects the PDF if it runs longer
//     "sections": [
//       { "heading": "…",                optional
//         "pub": "<bib key>",            optional: prints the full reference from the .bib,
//                                        so a paper is chosen by key and never retyped
//         "maxWords": 100,               optional: verify fails if the paragraphs run longer
//         "paragraphs": [ { "text": "…", "src": ["exp:…"], "criterion": "…" } ] }
//     ]
//   }
//
// `criterion` names what a paragraph is there to answer and appears only in the review notes
// of the markdown twin, exactly as in letter.json.

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { untex } from './text.js';

export const STATEMENTS_DIR = 'statements';

/** Every statement in an application directory, in file-name order. */
export function listStatements(appDir) {
  const dir = join(appDir, STATEMENTS_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => ({
      name: f.replace(/\.json$/, ''),
      file: `${STATEMENTS_DIR}/${f}`,
      doc: JSON.parse(readFileSync(join(dir, f), 'utf8').replace(/\r\n?/g, '\n')),
    }));
}

/** Words as a reader counts them: LaTeX unwound first, so `\&` or `---` is not a word. */
export function wordCount(text) {
  return untex(String(text ?? ''))
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

// "Y. Yang, B. M. Rogers, …" is not how the .bib spells names, and initials would need a
// second spelling of every author. So the reference uses the names as the .bib has them and
// marks the owner, which is what a panel looks for.
//
// Statements have page limits, so a long list is cut to the first three authors and "et al.";
// the owner is always kept, after an ellipsis when they come later in the list, because the
// panel reads the reference to see where the candidate stands.
export function shortAuthors(authors) {
  const real = authors.filter((a) => !a.etAl);
  if (real.length <= 4 && real.length === authors.length) return authors;
  const head = real.slice(0, 3);
  const owner = real.find((a) => a.isOwner);
  if (!owner || head.includes(owner)) return [...head, { name: 'et al.', etAl: true }];
  const tail = real.at(-1) === owner && authors.at(-1) === owner;
  return [...head, { name: '\u2026', etAl: true }, owner, ...(tail ? [] : [{ name: 'et al.', etAl: true }])];
}

function authorList(authors) {
  return shortAuthors(authors).map((a) => (a.isOwner ? `\\textbf{${a.name}}` : a.name)).join(', ');
}

/**
 * The reference of one publication (authors shortened by shortAuthors), as LaTeX. `texesc` is the template filter for text
 * that arrives from the .bib; it is passed in so this module needs no Nunjucks.
 */
export function referenceOf(pub, texesc) {
  const parts = [
    `${authorList(pub.authors)} (${pub.year}).`,
    `${texesc(pub.title)}.`,
    `\\textit{${texesc(pub.venue)}}.`,
  ];
  // \nolinkurl lets a long DOI break across lines (xurl is loaded by the template).
  if (pub.doi) parts.push(`\\href{https://doi.org/${pub.doi}}{\\nolinkurl{doi:${pub.doi}}}`);
  return parts.join(' ');
}

/** The same reference as plain text, for the markdown twin. */
export function referenceText(pub) {
  const names = shortAuthors(pub.authors).map((a) => (a.isOwner ? `**${a.name}**` : a.name)).join(', ');
  return `${names} (${pub.year}). ${pub.title}. *${pub.venue}*.${pub.doi ? ` doi:${pub.doi}` : ''}`;
}

/**
 * Everything a statement template needs. Throws on a `pub` key the .bib does not hold;
 * verify-application.js reports that properly first, so this only fires when it was skipped.
 */
export function statementContext(doc, data, texesc) {
  const pubByKey = new Map(data.publications.map((p) => [p.key, p]));
  return {
    title: doc.title,
    author: `${data.profile.name}, ${data.profile.credentials}`,
    sections: (doc.sections ?? []).map((s) => {
      const pub = s.pub ? pubByKey.get(s.pub) : null;
      if (s.pub && !pub) throw new Error(`statement cites pub "${s.pub}", which is not in the .bib`);
      return {
        ...s,
        reference: pub ? referenceOf(pub, texesc) : '',
        referenceText: pub ? referenceText(pub) : '',
        words: (s.paragraphs ?? []).reduce((n, p) => n + wordCount(p.text), 0),
      };
    }),
  };
}
