// SOURCE — you own this file. Edit freely, by hand or by agent.
//
// scripts/render-site.js — the last step of `npm run build`
//
// PURE, OFFLINE. Renders site/index.njk into index.html, the website's one page. The browser
// still draws the interactive sections from data/*.json, but search engines and AI crawlers
// that run no JavaScript read only the HTML, so the facts they need are written into it here:
//
//   - the head: title, description, canonical link, Open Graph tags;
//   - structured data: a schema.org ProfilePage whose subject is a Person (job, employer,
//     education, topics, and the ORCID / Scholar / GitHub / LinkedIn profiles);
//   - the job title, the logo walls and the contact links, in their final form;
//   - a plain copy of each JS-drawn section (Featured, Skills, Projects, Publications, Play), which
//     js/modules/fallback.js removes once the section renders, or shows if it cannot.
//
// index.html is DERIVED: never edit it. Edit site/index.njk or data/. CI regenerates and
// commits it on main. Nothing time-dependent goes in, so a build with no data change writes
// the same bytes and CI has nothing to commit.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadData, sortPublications, ROOT } from './lib/data.js';
import { htmlEnv } from './lib/render.js';
import { untex } from './lib/text.js';
import { buildSiteJson } from './build-site-json.js';
import { categoryOf } from '../js/modules/pub-category.js';
import { fillLoose } from '../js/modules/fill-tokens.js';
// Importing runs nothing: the card script draws only when it runs as a script.
import { OG_CARD, ogCardAlt, pngSize } from './render-og-card.js';

const TEMPLATE = 'index.njk';
const OUT = 'index.html';

export const DERIVED_MARKER =
  '<!-- DERIVED — written by scripts/render-site.js from site/index.njk and data/. ' +
  'Never edit; edit those and run `npm run build`. -->';

// The picture a link preview shows (LinkedIn, Slack, X): the share card, drawn by
// `npm run og-card`. Its size is read from the file, so it can never disagree with the four
// og:image tags; test/og-card.test.js checks them against the card.
const ogImage = (data) => ({
  src: OG_CARD,
  alt: ogCardAlt(data),
  ...pngSize(readFileSync(join(ROOT, OG_CARD))),
});

const readJsonIfExists = (rel) =>
  existsSync(join(ROOT, rel)) ? JSON.parse(readFileSync(join(ROOT, rel), 'utf8')) : null;

// JSON inside <script> must not be able to end the script, whatever the data holds.
const scriptSafeJson = (value) =>
  JSON.stringify(value).replace(
    /[<>&\u2028\u2029]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );

function profileLinks({ profiles }) {
  return {
    github: `https://github.com/${profiles.github}`,
    linkedin: `https://www.linkedin.com/in/${profiles.linkedin}`,
    scholar: `https://scholar.google.com/citations?user=${profiles.scholar}`,
    orcid: `https://orcid.org/${profiles.orcid}`,
  };
}

// show_repo.json grouped into tracks, in order of first appearance, as js/modules/thoughts.js
// groups them. An `expand` entry stands for the items of the data file it names. A private
// repo is named but not linked, because the link would answer visitors with a 404.
function projectTracks(repos) {
  const tracks = new Map();
  const add = (group, item) => {
    const key = group ?? 'Projects';
    if (!tracks.has(key)) tracks.set(key, { name: key, items: [] });
    tracks.get(key).items.push(item);
  };
  for (const repo of repos) {
    if (repo.expand) {
      for (const item of readJsonIfExists(repo.expand)?.skills ?? []) {
        add(repo.group, { name: item.name, url: item.url || null, description: item.description });
      }
      continue;
    }
    add(repo.group, {
      name: repo.name ?? repo.url.split('/').pop(),
      url: repo.private ? null : repo.url,
      description: repo.description,
    });
  }
  return [...tracks.values()];
}

export function siteContext(data) {
  const site = buildSiteJson(data);
  const profile = {
    name: untex(data.profile.name),
    credentials: untex(data.profile.credentials),
    website: data.profile.website,
    email: data.profile.email,
    location: untex(data.profile.location),
    profiles: data.profile.profiles,
  };
  const job = data.experience[0] ?? {};
  const employer = untex(job.org ?? '');
  const links = profileLinks(profile);
  const hero = data.pillTags?.hero ?? {};

  const sorted = sortPublications(data.publications);
  const publications = [
    { label: 'In progress', items: sorted.filter((p) => categoryOf(p) === 'in-progress') },
    { label: 'Published', items: sorted.filter((p) => categoryOf(p) !== 'in-progress') },
  ].filter((group) => group.items.length);

  const person = {
    '@type': 'Person',
    '@id': `${profile.website}#person`,
    name: profile.name,
    honorificSuffix: profile.credentials,
    jobTitle: site.role,
    worksFor: employer ? { '@type': 'Organization', name: employer, url: job.logo?.url } : undefined,
    alumniOf: (data.education.institutions ?? []).map((inst) => ({
      '@type': 'CollegeOrUniversity',
      name: untex(inst.name),
      url: inst.logo?.url,
    })),
    homeLocation: profile.location ? { '@type': 'Place', name: profile.location } : undefined,
    knowsAbout: [...(hero.geoscience ?? []), ...(hero.dataScience ?? [])],
    url: profile.website,
    sameAs: Object.values(links),
  };

  return {
    profile,
    role: site.role,
    employer,
    links,
    ogImage: ogImage(data),
    jsonLd: scriptSafeJson({
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      url: profile.website,
      mainEntity: person,
    }),
    pills: {
      geoscience: hero.geoscience ?? [],
      dataScience: hero.dataScience ?? [],
      sections: data.pillTags?.skillSections ?? [],
    },
    flagships: data.flagships.map((item) => ({
      kicker: item.kicker,
      title: item.title,
      // As flagships.js draws it: a token whose number is missing is dropped from the text.
      summary: fillLoose(item.summary, { atlas: data.atlas }),
      href: item.live?.href,
    })),
    projects: projectTracks(data.showRepo),
    publications,
    // The Play section's plain copy: each kind and its games, by name only, in name order. No
    // figure and no rank, so index.html changes only when a game joins or leaves the wall.
    play: data.steam?.groups?.length
      ? data.steam.groups.map((group) => ({
        name: group.name,
        games: group.games.map((g) => g.name).sort((x, y) => x.localeCompare(y, 'en')),
      }))
      : null,
    logoWalls: site.logoWalls,
  };
}

export function renderSite(data) {
  // A template's own <# … #> header renders as blank lines; drop them, as render.js does.
  const html = htmlEnv.render(TEMPLATE, siteContext(data)).replace(/^\s*\n/, '');
  const [doctype, ...rest] = html.split('\n');
  if (!/^<!DOCTYPE html>$/i.test(doctype)) throw new Error(`${TEMPLATE} must start with <!DOCTYPE html>`);
  return [doctype, DERIVED_MARKER, ...rest].join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  writeFileSync(join(ROOT, OUT), renderSite(loadData()), 'utf8');
  console.log(`wrote ${OUT}`);
}
