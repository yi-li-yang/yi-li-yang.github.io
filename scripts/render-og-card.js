#!/usr/bin/env node
// SOURCE — you own this file. Edit freely, by hand or by agent.

/**
 * Draws the share card: the 1200 x 630 picture that a link preview shows when someone shares
 * the site on LinkedIn, X or Slack (og:image). It is the name with its stop, the current job and
 * employer, the site and the location, over the contour lines of a made-up hillside.
 *
 *   site/og-card.njk           the layout (SOURCE)
 *   scripts/lib/contours.js    the contour lines, seeded with the name (SOURCE)
 *   data/profile.json          name, location, site
 *   data/experience.json       jobs[0]: the role and the employer
 *   assets/og-card.png         the picture (DERIVED: never edit it; run this again)
 *
 * Usage:
 *   node scripts/render-og-card.js   (npm run og-card)
 *
 * This is a manual step, like `npm run capture:featured`, because it needs a browser; nothing in
 * CI runs it. It borrows Playwright from the auto-generate-preview-image tool
 * (scripts/lib/preview-tool.js). The picture records a digest of its inputs in a PNG text chunk,
 * and test/og-card.test.js fails when the inputs have changed since, so a new job title cannot
 * leave an old one on the card.
 *
 * Fail-safe: when a face does not load (no network for Google Fonts), it stops before writing,
 * so the card on record is never replaced by one set in a fallback face.
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import nunjucks from 'nunjucks';
import { loadData, ROOT } from './lib/data.js';
import { untex } from './lib/text.js';
import { slopeSvg } from './lib/contours.js';
import { previewTool } from './lib/preview-tool.js';

export const OG_CARD = 'assets/og-card.png';
export const WIDTH = 1200;
export const HEIGHT = 630;
const TEMPLATE = 'site/og-card.njk';
const PAGE = 'build/og-card/card.html';
export const DERIVED_MARKER =
  'DERIVED — written by scripts/render-og-card.js (npm run og-card) from data/, site/og-card.njk ' +
  'and scripts/lib/contours.js. Never edit; run it again.';

// The files whose text shapes the picture besides the data. A change to any of them makes the
// card stale. Line endings are normalised, so a Windows checkout gives the same digest.
const INPUT_FILES = [TEMPLATE, 'scripts/lib/contours.js', 'css/visual-preference/tokens.css'];

export function cardFacts(data) {
  const job = data.experience[0] ?? {};
  return {
    name: untex(data.profile.name),
    role: untex(job.role ?? ''),
    employer: untex(job.org ?? ''),
    location: untex(data.profile.location ?? ''),
    site: data.profile.website.replace(/^https?:\/\//, '').replace(/\/$/, ''),
  };
}

// What the picture says, for og:image:alt.
export function ogCardAlt(data) {
  const f = cardFacts(data);
  return `${f.name}. ${f.role}, ${f.employer}. ${f.site}, ${f.location}. Contour lines behind the text.`;
}

export function cardInputsDigest(data) {
  const files = Object.fromEntries(
    INPUT_FILES.map((rel) => [rel, readFileSync(join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n')]),
  );
  return createHash('sha256')
    .update(JSON.stringify({ facts: cardFacts(data), size: [WIDTH, HEIGHT], files }))
    .digest('hex');
}

export function renderCardHtml(data, { root = '../../' } = {}) {
  const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(join(ROOT, 'site')), {
    autoescape: true,
    trimBlocks: true,
    lstripBlocks: true,
    tags: {
      variableStart: '<<',
      variableEnd: '>>',
      blockStart: '<%',
      blockEnd: '%>',
      commentStart: '<#',
      commentEnd: '#>',
    },
  });
  const facts = cardFacts(data);
  return env.render('og-card.njk', {
    ...facts,
    root,
    width: WIDTH,
    height: HEIGHT,
    art: slopeSvg(facts.name, { width: WIDTH, height: HEIGHT }),
  });
}

// ── PNG text chunks ─────────────────────────────────────
// A PNG cannot open with a SOURCE/DERIVED line, so the marker and the digest travel as tEXt
// chunks, right after the header.

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function textChunk(keyword, text) {
  const body = Buffer.concat([Buffer.from('tEXt', 'latin1'), Buffer.from(`${keyword}\0`, 'latin1'), Buffer.from(text, 'utf8')]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(body.length - 4, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

// The IHDR chunk is always first and always 13 bytes: 8 (signature) + 4 + 4 + 13 + 4.
const AFTER_IHDR = 33;

export function withPngText(png, entries) {
  const chunks = Object.entries(entries).map(([k, v]) => textChunk(k, v));
  return Buffer.concat([png.subarray(0, AFTER_IHDR), ...chunks, png.subarray(AFTER_IHDR)]);
}

export function readPngText(png) {
  const out = {};
  for (let at = 8; at + 8 <= png.length;) {
    const length = png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    if (type === 'tEXt') {
      const data = png.subarray(at + 8, at + 8 + length);
      const nul = data.indexOf(0);
      out[data.toString('latin1', 0, nul)] = data.toString('utf8', nul + 1);
    }
    if (type === 'IEND') break;
    at += length + 12;
  }
  return out;
}

export function pngSize(png) {
  if (png.toString('ascii', 1, 4) !== 'PNG') throw new Error('not a PNG');
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

// ── The picture ─────────────────────────────────────────

async function main() {
  const data = loadData();
  const page = join(ROOT, PAGE);
  mkdirSync(dirname(page), { recursive: true });
  writeFileSync(page, renderCardHtml(data), 'utf8');

  const { chromium } = previewTool();
  const browser = await chromium.launch();
  try {
    const tab = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
    await tab.goto(pathToFileURL(page).href, { waitUntil: 'networkidle', timeout: 60_000 });
    // Each face the card sets, loaded by name: an empty answer or a failed download means the
    // browser would draw that text in a fallback face.
    const missing = await tab.evaluate(async (fonts) => {
      const out = [];
      for (const font of fonts) {
        const faces = await document.fonts.load(font).catch(() => []);
        if (!faces.length) out.push(font);
      }
      await document.fonts.ready;
      return out;
    }, ['600 128px "Albert Sans"', '500 44px "Albert Sans"', '400 28px "IBM Plex Mono"']);
    if (missing.length) throw new Error(`these faces did not load, so the card was not written: ${missing.join(', ')}`);
    const shot = await tab.locator('.card').screenshot({ type: 'png' });
    const png = withPngText(shot, { Comment: DERIVED_MARKER, Digest: cardInputsDigest(data) });
    const { width, height } = pngSize(png);
    if (width !== WIDTH || height !== HEIGHT) throw new Error(`the picture is ${width} x ${height}, not ${WIDTH} x ${HEIGHT}`);
    writeFileSync(join(ROOT, OG_CARD), png);
    console.log(`Wrote ${OG_CARD}: ${width} x ${height}, ${(png.length / 1024).toFixed(0)} KB. Look at it before you commit it.`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('Share card failed:', err.message);
    process.exitCode = 1;
  });
}
