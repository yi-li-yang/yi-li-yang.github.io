// SOURCE — you own this file. Edit freely, by hand or by agent.
// The site's derived data/site.json, the LaTeX-to-text converter it uses, the rendered page
// (index.html, from scripts/render-site.js) that crawlers read, and robots.txt. Run: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadData, pubCounts, ROOT } from '../scripts/lib/data.js';
import { untex } from '../scripts/lib/text.js';
import { buildSiteJson } from '../scripts/build-site-json.js';
import { renderSite, DERIVED_MARKER } from '../scripts/render-site.js';
import { categoryOf } from '../js/modules/pub-category.js';

const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const data = loadData();
const site = buildSiteJson(data);

test('site.json carries the plain-text job title', () => {
  assert.equal(site.role, 'AI Scientist – Geospatial & Remote Sensing');
});

test('site.json service counts match the CV', () => {
  const s = site.service;
  assert.deepEqual(
    { peer: s.peerReviews, nsf: s.nsfProposalReviews, mentees: s.mentees, invited: s.invitedTalksPanels,
      conferences: s.conferenceEvents, anyInvited: s.invited, funding: s.funding },
    { peer: 9, nsf: 1, mentees: 8, invited: 5, conferences: 15, anyInvited: 7,
      funding: { value: 169749, display: '~$170K', inKind: { value: 70000, display: '$70K', label: 'GCP credits' } } },
  );
});

test('site.json funding has no in-kind part when no award is in-kind', () => {
  const cashOnly = { ...data, awards: { awards: data.awards.awards.filter((a) => !a.amount?.inKind) } };
  const { funding } = buildSiteJson(cashOnly).service;
  assert.deepEqual(funding, { value: 99749, display: '~$100K', inKind: null });
});

test('site.json logo walls: education first, then jobs; partners with a logo only', () => {
  assert.deepEqual(
    site.logoWalls.experience.map((l) => l.name),
    ['University of Edinburgh', 'Faculty.ai', 'Woodwell Climate Research Center'],
  );
  assert.deepEqual(site.logoWalls.collaborations.map((l) => l.name), ['Petrobras', 'Google', 'Esri']);
  assert.deepEqual(site.logoWalls.experience[0], {
    name: 'University of Edinburgh',
    url: 'https://www.ed.ac.uk',
    src: 'assets/logos/edinburgh.png',
    width: 831,
    height: 199,
  });
});

test('site.json says it is derived', () => {
  assert.match(site._edit, /^DERIVED/);
});

test('untex turns LaTeX dashes and escapes into plain text', () => {
  assert.equal(untex('a -- b --- c'), 'a – b — c');
  assert.equal(untex('Geospatial \\& Remote Sensing'), 'Geospatial & Remote Sensing');
  assert.equal(untex('\\$99,749'), '$99,749');
});

test('the site publication chips count what the CV counts', () => {
  // From the .bib in memory, not the derived data/publications.json, which a checkout can
  // hold stale until `npm run build` runs.
  const pubs = data.publications;
  const n = (c) => pubs.filter((p) => categoryOf(p) === c).length;
  const cv = pubCounts(data.publications);
  assert.deepEqual(
    { journal: n('journal'), conference: n('conference'), dataset: n('dataset') },
    { journal: cv.journalPapers, conference: cv.conferences, dataset: cv.datasets },
  );
});

// ── The rendered page (scripts/render-site.js) ───────────────────────────────
// Checked in memory, like site.json above: the index.html on disk can be one build behind.

const page = renderSite(data);
const escaped = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

test('the page names the role and the employer in its head', () => {
  const role = escaped(site.role);
  const employer = escaped('Woodwell Climate Research Center');
  for (const meta of ['name="description"', 'property="og:description"']) {
    const content = page.match(new RegExp(`<meta ${meta} content="([^"]+)"`))[1];
    assert.ok(content.includes(role), `${meta} names the current role`);
    assert.ok(content.includes(employer), `${meta} names the employer`);
  }
  assert.match(page, /<title>Yili Yang, PhD \| AI Scientist – Geospatial &amp; Remote Sensing<\/title>/);
  assert.ok(page.includes(`<p class="hero-eyebrow" id="hero-role">${role}</p>`), 'hero job title');
  assert.ok(page.includes('<link rel="canonical" href="https://yi-li-yang.github.io/">'));
});

test('the page links every profile and the email from data/profile.json', () => {
  const p = data.profile;
  for (const href of [
    `mailto:${p.email}`,
    `https://www.linkedin.com/in/${p.profiles.linkedin}`,
    `https://github.com/${p.profiles.github}`,
    `https://scholar.google.com/citations?user=${p.profiles.scholar}`,
    `https://orcid.org/${p.profiles.orcid}`,
  ]) {
    assert.ok(page.includes(`href="${href}"`), href);
  }
});

test('the page carries a ProfilePage about the Person, which cannot end its script', () => {
  const raw = page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
  assert.doesNotMatch(raw, /[<>]/);
  const ld = JSON.parse(raw);
  assert.equal(ld['@type'], 'ProfilePage');
  const person = ld.mainEntity;
  assert.equal(person['@type'], 'Person');
  assert.equal(person.name, 'Yili Yang');
  assert.equal(person.jobTitle, site.role);
  assert.equal(person.worksFor.name, 'Woodwell Climate Research Center');
  assert.deepEqual(person.alumniOf.map((a) => a.name), ['University of Edinburgh']);
  assert.equal(person.sameAs.length, 4);
});

test('the page holds every publication title, for crawlers that run no JavaScript', () => {
  const copy = page.match(/data-fallback-for="publications-grid">([\s\S]*?)<\/section>/)[1];
  for (const pub of data.publications) {
    assert.ok(copy.includes(escaped(pub.title)), pub.title);
  }
});

test('the page holds a plain copy of each JS-drawn section, beside an empty container', () => {
  for (const id of ['flagships', 'capabilities-skills', 'hero-pills-geoscience', 'hero-pills-data-science', 'thoughts-grid', 'publications-grid']) {
    assert.match(page, new RegExp(`id="${id}"[^>]*></div>`), `#${id} stays empty, so its load placeholder holds`);
    assert.ok(page.includes(`data-fallback-for="${id}"`), `copy of #${id}`);
  }
  for (const item of data.flagships) assert.ok(page.includes(escaped(item.title)), item.title);
  for (const repo of data.showRepo.filter((r) => r.description)) {
    assert.ok(page.includes(escaped(repo.description)), repo.url);
  }
});

// data/steam.json is written by the daily ingest and is absent until its first run, so the Play
// section is checked with a stand-in, whatever the working copy holds.
const STEAM = {
  profile: { since: 2014, hours: 15000, gamesPlayed: 100, gamesOwned: 150, achievements: 800, minHours: 10 },
  groups: [
    { name: 'Wuxia', games: [{ appid: 2, name: 'Sword & Story', rank: 2, cover: 'assets/steam/2.webp' }] },
    { name: 'Competitive', games: [{ appid: 1, name: 'Big Game', rank: 1, cover: 'assets/steam/1.webp' }] },
  ],
};

test('the Play section and its nav item appear with Steam data, with a plain copy of every game', () => {
  const withPlay = renderSite({ ...data, steam: STEAM });
  assert.match(withPlay, /<section class="section play-section" id="play">/);
  assert.ok(withPlay.includes('<a href="#play">Play</a>'));
  // Folded: the heading is a closed button that controls the rest of the section.
  assert.match(withPlay, /<h2[^>]*><button class="play-toggle" type="button" aria-expanded="false" aria-controls="play-body">Off the clock: I play<\/button><\/h2>/);
  assert.match(withPlay, /id="play-body"[\s\S]*id="play-shelf"/, 'the games sit inside the folded body');
  assert.match(withPlay, /id="play-shelf"[^>]*><\/div>/, '#play-shelf stays empty, so its load placeholder holds');
  const copy = withPlay.match(/data-fallback-for="play-shelf">([\s\S]*?)<\/section>/)[1];
  for (const group of STEAM.groups) {
    assert.ok(copy.includes(escaped(group.name)), group.name);
    for (const game of group.games) assert.ok(copy.includes(escaped(game.name)), game.name);
  }
  assert.doesNotMatch(copy, /15000|15,000/, 'the copy carries no figure that changes every day');
});

test('without Steam data there is no Play section and no nav item', () => {
  const without = renderSite({ ...data, steam: null });
  assert.doesNotMatch(without, /id="play"/);
  assert.ok(!without.includes('href="#play"'));
});

test('the page is marked DERIVED, fully rendered, and the same on every build', () => {
  assert.equal(page.split('\n')[1], DERIVED_MARKER);
  assert.doesNotMatch(page, /<<|>>|<%|%>|<#|#>/);
  assert.equal(renderSite(loadData()), page);
  assert.doesNotMatch(page, /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, 'no timestamp');
});

test('the page never prints the phone number or the work email', () => {
  assert.ok(!page.includes(data.profile.phone));
  assert.ok(!page.includes(data.profile.workEmail));
});

test('the template types no fact that data/profile.json holds', () => {
  const template = read('site/index.njk');
  const p = data.profile;
  for (const fact of [p.name, p.email, p.website, ...Object.values(p.profiles)]) {
    assert.ok(!template.includes(fact), `site/index.njk types "${fact}"`);
  }
});

// ── robots.txt ───────────────────────────────────────────────────────────────

test('robots.txt blocks the build files but never what the page needs to render', () => {
  const blocked = [...read('robots.txt').matchAll(/^Disallow:\s*(\S*)/gm)].map((m) => m[1]);
  assert.ok(blocked.includes('/applications/'), 'job applications are blocked');
  assert.ok(!blocked.includes('/'), 'the site itself stays open');
  // LinkedInBot reads robots.txt before it fetches the share card.
  const needed = ['/index.html', '/css/base.css', '/js/main.js', '/assets/cv.pdf', '/assets/og-card.png'];
  // Every data file a browser module fetches.
  for (const file of readdirSync(join(ROOT, 'js/modules'))) {
    for (const [, path] of read(`js/modules/${file}`).matchAll(/['`](data\/[\w-]+\.json)['`]/g)) needed.push(`/${path}`);
  }
  for (const repo of data.showRepo.filter((r) => r.expand)) needed.push(`/${repo.expand}`);
  for (const path of needed) {
    const rule = blocked.find((b) => b && path.startsWith(b));
    assert.equal(rule, undefined, `${path} is blocked by "Disallow: ${rule}"`);
  }
});
