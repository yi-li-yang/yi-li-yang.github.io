// SOURCE — you own this file. Edit freely, by hand or by agent.
// Application statements (scripts/lib/statements.js), the `teach:` and `find:` tokens and CV kinds.
// Run: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, validateData } from '../scripts/lib/data.js';
import { makeResolver, teachingLine } from '../scripts/lib/tokens.js';
import { wordCount, referenceText, statementContext } from '../scripts/lib/statements.js';
import { cvKind, cvKinds, CV_KINDS } from '../scripts/lib/applications.js';
import { env } from '../scripts/lib/render.js';

const data = loadData();
const texesc = env.getFilter('texesc');

const entry = {
  id: 'field-course',
  role: 'Demonstrator',
  course: 'Field course',
  institution: 'Somewhere University',
  level: 'Undergraduate',
  students: 24,
  dates: 'Apr 2019',
};

test('a teaching entry resolves by id, and only when the data layer holds it', () => {
  const withEntry = makeResolver({ ...data, teaching: { entries: [entry] } });
  const r = withEntry('teach:field-course');
  assert.equal(r.kind, 'teaching');
  assert.match(r.text, /Demonstrator, Field course/);
  assert.match(r.text, /24 students/);
  const without = makeResolver({ ...data, teaching: { entries: [] } });
  assert.equal(without('teach:field-course'), null);
});

test('a finding resolves to its text and its paper, and only when the data layer holds it', () => {
  const pub = data.publications[0];
  const finding = { id: 'x', pub: pub.key, text: 'Precision 0.9', source: 'abstract' };
  const r = makeResolver({ ...data, findings: { entries: [finding] } })('find:x');
  assert.equal(r.kind, 'finding');
  assert.match(r.text, /Precision 0\.9/);
  assert.ok(r.text.includes(pub.title));
  assert.equal(makeResolver({ ...data, findings: { entries: [] } })('find:x'), null);
});

test('a finding whose paper is not in the .bib fails the build', () => {
  const bad = { id: 'y', pub: 'nosuchpaper2099', text: 't', source: 's' };
  assert.throws(() => validateData({ ...data, findings: { entries: [bad] } }), /not in cv\/publications\.bib/);
});

test('every finding in data/findings.json names a paper in the .bib', () => {
  const keys = new Set(data.publications.map((p) => p.key));
  for (const f of data.findings.entries) assert.ok(keys.has(f.pub), f.id);
});

test('a teaching line leaves out a class size nobody recorded', () => {
  const line = teachingLine({ ...entry, students: null });
  assert.doesNotMatch(line, /students/);
  assert.match(line, /Apr 2019$/);
});

test('word counts ignore LaTeX markup and punctuation', () => {
  assert.equal(wordCount('\\textbf{Theme 1.} Watching thaw, as it happens.'), 7);
  assert.equal(wordCount('529.7 km$^2$ in 2025'), 4);
  assert.equal(wordCount(''), 0);
});

test('a key-paper section carries the full reference from the bib', () => {
  const doc = {
    title: 'Key papers',
    sections: [{ heading: 'One', pub: 'yang2023mappingb', maxWords: 100, paragraphs: [{ text: 'Short.', src: 'none' }] }],
  };
  const ctx = statementContext(doc, data, texesc);
  const [s] = ctx.sections;
  assert.match(s.reference, /Remote Sensing of Environment/);
  assert.match(s.reference, /10\.1016\/j\.rse\.2023\.113495/);
  assert.match(s.referenceText, /Mapping retrogressive thaw slumps/);
  assert.equal(s.words, 1);
});

test('a section naming a publication the bib lacks is refused', () => {
  const doc = { title: 'x', sections: [{ pub: 'no-such-key', paragraphs: [] }] };
  assert.throws(() => statementContext(doc, data, texesc));
});

test('the reference text has no LaTeX left in it', () => {
  const pub = data.publications.find((p) => p.key === 'yang2025collaborative');
  assert.doesNotMatch(referenceText(pub), /\\textbf|\\href|[{}]/);
});

test('an application sends the one-pager unless it asks for the full CV', () => {
  assert.deepEqual(CV_KINDS, ['onepage', 'biosketch']);
  assert.equal(cvKind({}), 'onepage');
  assert.equal(cvKind({ cv: 'biosketch' }), 'biosketch');
  assert.deepEqual(cvKinds({}), ['onepage']);
  assert.deepEqual(cvKinds({ cv: ['biosketch', 'onepage'] }), ['biosketch', 'onepage']);
  assert.equal(cvKind({ cv: ['biosketch', 'onepage'] }), 'biosketch');
});

test('a long author list is cut to three authors and keeps the owner', async () => {
  const { shortAuthors } = await import('../scripts/lib/statements.js');
  const a = (name, isOwner = false) => ({ name, isOwner });
  const names = (list) => shortAuthors(list).map((x) => x.name).join(', ');
  assert.equal(names([a('Y', true), a('B'), a('C'), a('D'), a('E')]), 'Y, B, C, et al.');
  assert.equal(names([a('P'), a('Q'), a('R'), a('S'), a('Y', true)]), 'P, Q, R, …, Y');
  assert.equal(names([a('P'), a('Q'), a('R'), a('Y', true), a('Z')]), 'P, Q, R, …, Y, et al.');
  assert.equal(names([a('P'), a('Y', true)]), 'P, Y');
});
