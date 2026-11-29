// SOURCE — you own this file. Edit freely, by hand or by agent.
// The share card (assets/og-card.png, scripts/render-og-card.js) and the tags that point a link
// preview at it. Run: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadData, ROOT } from '../scripts/lib/data.js';
import { slopeSvg } from '../scripts/lib/contours.js';
import {
  OG_CARD, WIDTH, HEIGHT, DERIVED_MARKER,
  cardFacts, cardInputsDigest, ogCardAlt, pngSize, readPngText, renderCardHtml, withPngText,
} from '../scripts/render-og-card.js';

const data = loadData();
const png = readFileSync(join(ROOT, OG_CARD));
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const meta = (html, property) => {
  const m = html.match(new RegExp(`<meta property="${property}" content="([^"]*)">`));
  return m ? decode(m[1]) : null;
};

test('the share card is a 1200 x 630 PNG', () => {
  assert.deepEqual(pngSize(png), { width: WIDTH, height: HEIGHT });
  assert.ok(png.length < 1024 * 1024, `${OG_CARD} is ${png.length} bytes; a preview should load fast`);
});

test('the share card says it is derived', () => {
  assert.equal(readPngText(png).Comment, DERIVED_MARKER);
});

test('the share card is not older than its inputs', () => {
  assert.equal(
    readPngText(png).Digest,
    cardInputsDigest(data),
    `${OG_CARD} was drawn from other facts, another template or other art than the ones now in the ` +
      'repo. Run `npm run og-card`, look at the picture, and commit it.',
  );
});

test('the card shows the current job, from the data', () => {
  const facts = cardFacts(data);
  assert.equal(facts.role, 'AI Scientist – Geospatial & Remote Sensing');
  assert.equal(facts.employer, 'Woodwell Climate Research Center');
  assert.equal(facts.site, 'yi-li-yang.github.io');
  const html = renderCardHtml(data);
  for (const text of [facts.name, facts.employer, facts.location, facts.site]) assert.ok(html.includes(text), text);
  assert.ok(html.includes('AI Scientist – Geospatial &amp; Remote Sensing'), 'the role, escaped for HTML');
});

test('the card types no colour: the tokens set them all', () => {
  const template = read('site/og-card.njk');
  assert.doesNotMatch(template, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  assert.doesNotMatch(slopeSvg('any seed'), /fill="(?!none)|stroke="|style=/);
});

test('the contour drawing is the same for the same seed, and different for another', () => {
  assert.equal(slopeSvg('Yili Yang'), slopeSvg('Yili Yang'));
  assert.notEqual(slopeSvg('Yili Yang'), slopeSvg('Someone Else'));
  assert.match(slopeSvg('Yili Yang'), /class="index"/);
});

test('PNG text chunks survive a round trip', () => {
  const again = withPngText(png, { Extra: 'x — y' });
  assert.equal(readPngText(again).Extra, 'x — y');
  assert.deepEqual(pngSize(again), { width: WIDTH, height: HEIGHT });
});

test('index.html points link previews at the share card', () => {
  const html = read('index.html');
  assert.equal(meta(html, 'og:image'), `${data.profile.website}${OG_CARD}`);
  assert.equal(meta(html, 'og:image:width'), String(WIDTH));
  assert.equal(meta(html, 'og:image:height'), String(HEIGHT));
  assert.equal(meta(html, 'og:image:alt'), ogCardAlt(data));
});
