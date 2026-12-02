// SOURCE — you own this file. Edit freely, by hand or by agent.
// Tests for the counting rules in scripts/lib/derive.js and the data checks loadData() runs.
// Run: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, sortPublications, validateData } from '../scripts/lib/data.js';
import {
  menteeCount,
  talkCounts,
  fundingDisplay,
  compactAmount,
  derivedFacts,
  validateMentorship,
  validateTalks,
  validateAwards,
  validateEducation,
  validatePeerReviews,
  peerReviewCount,
  peerReviewJournals,
  assertNoBareSpecials,
} from '../scripts/lib/derive.js';

const entry = (id, occurrences) => ({ id, name: 'E', place: 'X', kind: 'conference', occurrences });
const talks = (...entries) => ({ entries });
const projects = (...mentees) => ({
  projects: mentees.map((names, i) => ({
    id: `p${i}`,
    title: 'T',
    mentees: names.map((name) => ({ name, year: 2025 })),
  })),
});

test('real data: the counts the CV and the site print', () => {
  const data = loadData();
  const f = derivedFacts(data);
  assert.equal(f.peerReviewCount, 9);
  assert.equal(f.menteeCount, 8);
  assert.equal(f.invitedTalksPanels, 5);
  assert.equal(f.conferenceEvents, 15);
  assert.equal(f.conferences, undefined, 'the abstract count is \\conferences; this one is conferenceEvents');
  assert.equal(f.invitedCount, 7);
  // FCS $99,749 in cash, plus $70,000 of Google Cloud credits that the total counts too.
  assert.equal(f.fundingTotal, 169749);
  assert.equal(f.fundingDisplay, '~$170K');
  assert.equal(f.fundingCash, 99749);
  assert.equal(f.fundingInKind, 70000);
  assert.equal(talkCounts(data.talks).occurrences, 20);
});

const award = (id, amount) => ({ id, ...(amount && { amount: { currency: 'USD', ...amount } }) });

test('the funding total counts every award; the split keeps cash apart from in-kind', () => {
  const awards = {
    awards: [
      award('cash', { value: 100000 }),
      award('credits', { value: 70000, inKind: 'Cloud credits' }),
      award('no-amount'),
    ],
  };
  const f = derivedFacts({ ...loadData(), awards });
  assert.equal(f.fundingTotal, 170000);
  assert.equal(f.fundingCash, 100000);
  assert.equal(f.fundingInKind, 70000);
});

test('with no in-kind award the in-kind sum is 0 and the total is all cash', () => {
  const f = derivedFacts({ ...loadData(), awards: { awards: [award('cash', { value: 5000 })] } });
  assert.deepEqual([f.fundingTotal, f.fundingCash, f.fundingInKind], [5000, 5000, 0]);
});

test('compactAmount writes "$70K", and adds "~" only when rounding changed the value', () => {
  assert.equal(compactAmount(70000), '$70K');
  assert.equal(compactAmount(72500), '~$73K');
  assert.equal(compactAmount(2000000), '$2M');
  assert.equal(compactAmount(1250000), '~$1.3M');
  assert.equal(compactAmount(0), null);
});

test('inKind and role, when present, must be non-empty text', () => {
  const ok = { id: 'x', amount: { value: 1, currency: 'USD', inKind: 'credits' }, role: 'Collaborator' };
  assert.doesNotThrow(() => validateAwards({ awards: [ok] }));
  assert.throws(() => validateAwards({ awards: [{ ...ok, amount: { ...ok.amount, inKind: '' } }] }), /"x".*inKind/);
  assert.throws(() => validateAwards({ awards: [{ ...ok, amount: { ...ok.amount, inKind: 5 } }] }), /"x".*inKind/);
  assert.throws(() => validateAwards({ awards: [{ ...ok, amount: { ...ok.amount, inKindShort: ' ' } }] }), /"x".*inKindShort/);
  assert.throws(() => validateAwards({ awards: [{ ...ok, role: '' }] }), /"x".*role/);
});

test('a person mentored on two projects counts once', () => {
  assert.equal(menteeCount(projects(['X Y'], ['X Y', 'Z W'])), 2);
});

test('one person spelled two ways fails the check', () => {
  assert.throws(
    () => validateMentorship(projects(['Marly Bartkus'], ['marly  bartkus'])),
    /Marly Bartkus.*marly {2}bartkus/,
  );
});

test('invited talks and panels exclude invited participation and uninvited talks', () => {
  const t = talks(
    entry('a', [{ year: 2024, role: 'talk', invited: true }]),
    entry('b', [{ year: 2024, role: 'panel', invited: true }]),
    entry('c', [{ year: 2026, role: 'participant', invited: true }]),
    entry('d', [
      { year: 2023, role: 'talk', invited: false },
      { year: 2024, role: 'participant', invited: false },
    ]),
  );
  assert.deepEqual(talkCounts(t), { occurrences: 5, invited: 3, invitedTalksPanels: 2, conferenceEvents: 3 });
});

test('an entry whose years disagree on invited fails the check', () => {
  const t = talks(
    entry('e1', [
      { year: 2023, role: 'talk', invited: true },
      { year: 2024, role: 'talk', invited: false },
    ]),
  );
  assert.throws(() => validateTalks(t), /e1/);
});

test('an invited entry with mixed roles fails the check', () => {
  const t = talks(
    entry('e2', [
      { year: 2023, role: 'talk', invited: true },
      { year: 2024, role: 'panel', invited: true },
    ]),
  );
  assert.throws(() => validateTalks(t), /e2/);
});

test('an unknown role fails the check', () => {
  assert.throws(() => validateTalks(talks(entry('e3', [{ year: 2024, role: 'keynote', invited: false }]))), /e3/);
});

test('the same year twice in one entry fails the check', () => {
  const t = talks(
    entry('e4', [
      { year: 2024, role: 'talk', invited: false },
      { year: 2024, role: 'participant', invited: false },
    ]),
  );
  assert.throws(() => validateTalks(t), /e4/);
});

test('the bare-special check names the path, skips ids, and checks printed emails', () => {
  assert.throws(
    () => assertNoBareSpecials({ entries: [{ id: 'a_b', name: 'ok' }, { id: 'c', name: 'A & B' }] }, 't.json'),
    /t\.json.*entries\[1\]\.name/,
  );
  assert.doesNotThrow(() => assertNoBareSpecials({ entries: [{ id: 'a_b', name: 'ok' }] }, 't.json'));
  assert.throws(() => assertNoBareSpecials({ email: 'first_last@x.org' }, 'p.json'), /p\.json.*email/);
});

test('award prose is checked like the other data files', () => {
  const data = loadData();
  const awards = { awards: [{ ...data.awards.awards[0], objectives: 'An R&D programme' }] };
  assert.throws(() => validateData({ ...data, awards }), /awards\.json.*objectives/);
});

test('an award in a currency other than USD fails the check', () => {
  assert.throws(
    () => validateAwards({ awards: [{ id: 'gbp-grant', amount: { value: 1000, currency: 'GBP' } }] }),
    /gbp-grant/,
  );
  assert.doesNotThrow(() => validateAwards({ awards: [{ id: 'usd', amount: { value: 1000, currency: 'USD' } }] }));
});

test('a degree at an unknown institution, or with no end date, fails the check', () => {
  const institutions = [{ id: 'edinburgh', name: 'U' }];
  const degree = { id: 'msc', institution: 'edinburgh', level: 'MSc', subject: 'S', start: '2015-08', end: '2016-08' };
  assert.doesNotThrow(() => validateEducation({ institutions, degrees: [degree] }));
  assert.throws(() => validateEducation({ institutions, degrees: [{ ...degree, institution: 'oxford' }] }), /msc/);
  const { end, ...noEnd } = degree;
  assert.throws(() => validateEducation({ institutions, degrees: [noEnd] }), /msc/);
});

test('a bare LaTeX special in prose fails, URLs and escaped forms pass', () => {
  assert.throws(() => assertNoBareSpecials({ text: 'A & B' }, 'x.json'), /x\.json.*text/);
  assert.throws(() => assertNoBareSpecials({ list: [{ title: '50% done' }] }, 'y.json'), /y\.json.*title/);
  assert.doesNotThrow(() =>
    assertNoBareSpecials({ text: 'A \\& B, 50\\%', url: 'https://a.b/c_d#e', logo: { src: 'a_b.png' } }, 'x.json'),
  );
});

test('fundingDisplay rounds to two significant figures', () => {
  assert.equal(fundingDisplay(0), null);
  assert.equal(fundingDisplay(45000), '~$45K');
  assert.equal(fundingDisplay(99749), '~$100K');
  assert.equal(fundingDisplay(1250000), '~$1.3M');
});

test('sortPublications puts undated work first, then newest first, keeping file order on ties', () => {
  const pubs = [
    { key: 'old', year: 2018 },
    { key: 'new-a', year: 2025 },
    { key: 'undated', year: null },
    { key: 'new-b', year: 2025 },
  ];
  assert.deepEqual(sortPublications(pubs).map((p) => p.key), ['undated', 'new-a', 'new-b', 'old']);
});

const reviews = (...rows) => ({ reviews: rows.map(([journal, year, status]) => ({ journal, year, ...(status ? { status } : {}) })) });

test('peer reviews: every report counts, an in-progress one too', () => {
  const r = reviews(['A', 2024], ['A', 2025], ['A', 2025], ['B', 2026, 'in progress']);
  assert.equal(peerReviewCount(r), 4);
});

test('peer reviews: one row per journal, most recent journal first, each year once', () => {
  const r = reviews(['Old', 2022], ['Twice', 2023], ['Twice', 2025], ['Twice', 2025], ['Alpha', 2025]);
  assert.deepEqual(peerReviewJournals(r), [
    { journal: 'Alpha', count: 1, years: [2025] },
    { journal: 'Twice', count: 3, years: [2023, 2025] },
    { journal: 'Old', count: 1, years: [2022] },
  ]);
});

test('peer reviews: a malformed entry names itself', () => {
  assert.throws(() => validatePeerReviews({}), /must be a list/);
  assert.throws(() => validatePeerReviews(reviews(['', 2025])), /reviews\[0\]: journal/);
  assert.throws(() => validatePeerReviews(reviews(['A', '2025'])), /\(A\): year must be an integer/);
  assert.throws(() => validatePeerReviews(reviews(['A', 2025, 'done'])), /unknown status "done"/);
});

test('peer reviews: a title or manuscript ID is refused, because the list is public', () => {
  for (const field of ['title', 'manuscript', 'authors']) {
    const bad = { reviews: [{ journal: 'A', year: 2025, [field]: 'x' }] };
    assert.throws(() => validatePeerReviews(bad), new RegExp(`unknown field "${field}"`));
  }
});
