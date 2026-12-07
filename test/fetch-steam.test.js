// SOURCE — you own this file. Edit freely, by hand or by agent.
// Tests for scripts/fetch-steam.js. Run: npm test
//
// A local server stands in for the Steam Web API and its image CDN, so the tests run offline.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { buildPlay, isAdult, profileOf, rarestOf, run, OTHER } from '../scripts/fetch-steam.js';

const KEY = 'test-key-never-logged-0123456789';
const quiet = () => {};

const CONFIG = {
  steamId: '1234',
  minHours: 10,
  topTags: 12,
  groups: [
    { name: 'Wuxia', tags: ['Wuxia'] },
    { name: 'Cards', tags: ['Card Game'] },
    { name: 'Strategy', topTags: 1, tags: ['Strategy'] },
  ],
  overrides: { 40: 'Cards' },
  hide: [70],
};

const TAGS = [
  { tagid: 1, name: 'Wuxia' },
  { tagid: 2, name: 'Strategy' },
  { tagid: 3, name: 'Co-op' },
  { tagid: 4, name: 'Sexual Content' },
  { tagid: 5, name: 'Card Game' },
];

// Playtime is in minutes, as Steam gives it.
const OWNED = [
  { appid: 10, name: 'Big Game', playtime_forever: 600000 },
  { appid: 20, name: 'Sword Story', playtime_forever: 3000 },
  { appid: 30, name: 'Wallpaper Tool', playtime_forever: 90000 },
  { appid: 40, name: 'Strategy Cards', playtime_forever: 1200 },
  { appid: 50, name: 'Adult Game', playtime_forever: 2000 },
  { appid: 60, name: 'Short Game', playtime_forever: 300 },
  { appid: 70, name: 'Hidden Game', playtime_forever: 5000 },
  { appid: 80, name: 'Unplayed', playtime_forever: 0 },
  { appid: 90, name: 'Delisted', playtime_forever: 900 },
  { appid: 100, name: 'Late Strategy', playtime_forever: 1500 },
];

const tagged = (...ids) => ids.map((tagid, i) => ({ tagid, weight: 100 - i }));
const item = (appid, type, tags, extra = {}) => ({
  appid,
  type,
  name: OWNED.find((g) => g.appid === appid).name,
  tags,
  assets: { asset_url_format: `steam/apps/${appid}/h4sh/\${FILENAME}`, library_capsule_2x: 'library_600x900_2x.jpg' },
  ...extra,
});

// No item for 90: the store no longer lists it.
const ITEMS = [
  item(10, 0, tagged(2, 3)),
  item(20, 0, tagged(1)),
  item(30, 6, tagged(2)),
  item(40, 0, tagged(2)),
  item(50, 0, tagged(4, 2), { content_descriptorids: [1, 5] }),
  item(60, 0, tagged(1)),
  item(70, 0, tagged(1)),
  item(80, 0, tagged(1)),
  item(100, 0, tagged(3, 2)),
];

const ACHIEVEMENTS = {
  10: [
    { apiname: 'A', achieved: 1, name: 'First Steps' },
    { apiname: 'B', achieved: 1, name: 'Rare One ' },
    { apiname: 'C', achieved: 0, name: 'Never' },
  ],
  20: [
    { apiname: 'A', achieved: 1, name: 'Opening' },
    { apiname: 'B', achieved: 0, name: 'Later' },
  ],
  50: [
    { apiname: 'A', achieved: 1, name: 'x' },
    { apiname: 'B', achieved: 1, name: 'y' },
    { apiname: 'C', achieved: 1, name: 'z' },
  ],
};
const PERCENTS = {
  10: [{ name: 'A', percent: '50.0' }, { name: 'B', percent: '1.26' }, { name: 'C', percent: '0.01' }],
  20: [{ name: 'A', percent: 12.34 }, { name: 'B', percent: 3 }],
};

// What the server does wrong, set per test: { owned, empty, achievements: appid, cover: appid }.
let fail = {};
let JPEG;
let server;
let origin;

const send = (res, status, body, type = 'application/json') => {
  res.writeHead(status, { 'content-type': type });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

before(async () => {
  JPEG = await sharp({ create: { width: 600, height: 900, channels: 3, background: '#7a8b6c' } }).jpeg().toBuffer();
  server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const q = url.searchParams;
    const path = url.pathname;
    if (path.startsWith('/cdn/')) {
      const appid = Number(path.split('/')[4]);
      return fail.cover === appid ? send(res, 404, 'gone', 'text/plain') : send(res, 200, JPEG, 'image/jpeg');
    }
    if (path === '/IPlayerService/GetOwnedGames/v1/') {
      if (q.get('key') !== KEY) return send(res, 403, 'forbidden', 'text/plain');
      if (fail.owned) return send(res, 500, 'oops', 'text/plain');
      return send(res, 200, { response: fail.empty ? {} : { game_count: OWNED.length, games: OWNED } });
    }
    if (path === '/IStoreBrowseService/GetItems/v1/') {
      const ids = JSON.parse(q.get('input_json')).ids.map((i) => i.appid);
      return send(res, 200, { response: { store_items: ITEMS.filter((i) => ids.includes(i.appid)) } });
    }
    if (path === '/IStoreService/GetTagList/v1/') return send(res, 200, { response: { tags: TAGS } });
    if (path === '/ISteamUser/GetPlayerSummaries/v2/') {
      return send(res, 200, { response: { players: [{ steamid: '1234', timecreated: 1400000000 }] } });
    }
    if (path === '/ISteamUserStats/GetPlayerAchievements/v1/') {
      const appid = Number(q.get('appid'));
      if (fail.achievements === appid) return send(res, 500, 'oops', 'text/plain');
      const list = ACHIEVEMENTS[appid];
      if (!list) return send(res, 400, { playerstats: { error: 'Requested app has no stats', success: false } });
      return send(res, 200, { playerstats: { steamID: '1234', achievements: list, success: true } });
    }
    if (path === '/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/') {
      const list = PERCENTS[Number(q.get('gameid'))] ?? [];
      return send(res, 200, { achievementpercentages: { achievements: list } });
    }
    return send(res, 404, 'not found', 'text/plain');
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

function newSite() {
  const root = mkdtempSync(join(tmpdir(), 'steam-site-'));
  mkdirSync(join(root, 'data'));
  writeFileSync(join(root, 'data', 'play.json'), JSON.stringify(CONFIG));
  return root;
}

// Runs the ingest against the local server, collecting every log line.
async function ingest(root, lines = []) {
  return run({ root, key: KEY, apiOrigin: origin, cdnOrigin: `${origin}/cdn/`, log: (line) => lines.push(line) });
}

const read = (root) => JSON.parse(readFileSync(join(root, 'data', 'steam.json'), 'utf8'));
const tagNames = new Map(TAGS.map((t) => [t.tagid, t.name]));

test('buildPlay keeps games over the threshold, drops software, adult games and hidden ones, and ranks by playtime', () => {
  const groups = buildPlay({ owned: OWNED, items: ITEMS, tagNames, config: CONFIG });
  const shown = groups.flatMap((g) => g.games).sort((a, b) => a.rank - b.rank);
  assert.deepEqual(shown.map((g) => [g.appid, g.rank]), [[10, 1], [20, 2], [100, 3], [40, 4], [90, 5]]);
});

test('buildPlay sorts games into kinds: hand placements first, then kind order and each kind\'s top tags', () => {
  const groups = buildPlay({ owned: OWNED, items: ITEMS, tagNames, config: CONFIG });
  assert.deepEqual(
    groups.map((g) => [g.name, g.games.map((game) => game.appid)]),
    [['Wuxia', [20]], ['Cards', [40]], ['Strategy', [10]], [OTHER, [100, 90]]],
  );
});

test('a delisted game keeps the classic cover address; a listed one uses its own asset name', () => {
  const games = buildPlay({ owned: OWNED, items: ITEMS, tagNames, config: CONFIG }).flatMap((g) => g.games);
  assert.equal(games.find((g) => g.appid === 90).coverUrl, 'steam/apps/90/library_600x900.jpg');
  assert.equal(games.find((g) => g.appid === 10).coverUrl, 'steam/apps/10/h4sh/library_600x900_2x.jpg');
});

test('isAdult: an adult tag in the top three, or Hentai or NSFW anywhere in the top twelve', () => {
  const pet = ['Free to Play', 'Cute', 'Anime', 'Sexual Content', 'Casual', 'Relaxing', 'Hentai'];
  assert.equal(isAdult({}, pet), true);
  const rpg = ['RPG', 'Open World', 'Story Rich', 'Fantasy', 'Mature', 'Choices Matter', 'Atmospheric', 'Nudity',
    'Great Soundtrack', 'Singleplayer', 'Action', 'Third Person', 'Sexual Content', 'Hentai'];
  assert.equal(isAdult({ content_descriptorids: [1, 5] }, rpg), false, 'lower down, the tags say nothing');
  assert.equal(isAdult({ content_descriptorids: [3] }, ['Puzzle']), true);
});

test('rarestOf picks the unlocked achievement the fewest players have, to a tenth of a percent, never 0', () => {
  const list = ACHIEVEMENTS[10];
  assert.deepEqual(rarestOf(list, new Map([['A', '50'], ['B', '1.26'], ['C', '0.01']])), { name: 'Rare One', percent: 1.3 });
  assert.deepEqual(rarestOf(list, new Map([['A', '50'], ['B', '0.02']])), { name: 'Rare One', percent: 0.1 });
  assert.equal(rarestOf([{ apiname: 'C', achieved: 0 }], new Map([['C', '1']])), null);
});

test('profileOf leaves the achievement total out when one game could not be read', () => {
  const games = [{ appid: 1, playtime_forever: 120 }, { appid: 2, playtime_forever: 60 }];
  const whole = profileOf({ games, achievementsByApp: new Map([[1, { earned: 3, total: 5 }], [2, null]]), since: 2014, minHours: 10 });
  assert.deepEqual(whole, { since: 2014, hours: 3, gamesPlayed: 2, gamesOwned: 2, achievements: 3, minHours: 10 });
  const partial = profileOf({ games, achievementsByApp: new Map([[1, { earned: 3, total: 5 }], [2, undefined]]), since: 2014, minHours: 10 });
  assert.equal(partial.achievements, null);
});

test('a run writes the profile, the kinds and small WebP covers, and no game\'s hours', async () => {
  const root = newSite();
  await ingest(root);
  const data = read(root);
  assert.match(data._edit, /^DERIVED — written by scripts\/fetch-steam\.js/);
  // Software (30) is out of every total; the adult and hidden games still count in them.
  assert.deepEqual(data.profile, {
    since: 2014,
    hours: Math.round((600000 + 3000 + 1200 + 2000 + 300 + 5000 + 900 + 1500) / 60),
    gamesPlayed: 8,
    gamesOwned: 9,
    achievements: 6,
    minHours: 10,
  });
  const games = data.groups.flatMap((g) => g.games);
  const big = games.find((g) => g.appid === 10);
  assert.deepEqual(big, {
    appid: 10,
    name: 'Big Game',
    rank: 1,
    achievements: { earned: 2, total: 3 },
    rarest: { name: 'Rare One', percent: 1.3 },
    cover: 'assets/steam/10.webp',
    coverLarge: 'assets/steam/10-large.webp',
  });
  assert.equal(games.find((g) => g.appid === 90).achievements, undefined);
  for (const game of games) {
    assert.deepEqual(Object.keys(game).filter((k) => /hour|playtime|last/i.test(k)), [], `${game.name} carries a time field`);
  }
  const small = await sharp(join(root, big.cover)).metadata();
  const large = await sharp(join(root, big.coverLarge)).metadata();
  assert.deepEqual([small.format, small.width, small.height], ['webp', 120, 180]);
  assert.deepEqual([large.format, large.width, large.height], ['webp', 400, 600]);
  assert.equal(existsSync(join(root, 'assets/steam/20-large.webp')), false);
});

test('a second run with nothing new writes nothing', async () => {
  const root = newSite();
  await ingest(root);
  const lines = [];
  await ingest(root, lines);
  assert.ok(lines.some((l) => /unchanged/.test(l)), lines.join('\n'));
});

test('with no key nothing is written', async () => {
  const root = newSite();
  writeFileSync(join(root, 'data', 'steam.json'), 'last good\n');
  const result = await run({ root, key: null, apiOrigin: origin, log: quiet });
  assert.equal(result, null);
  assert.equal(readFileSync(join(root, 'data', 'steam.json'), 'utf8'), 'last good\n');
});

test('a failed or empty library keeps the last good file, and the error never shows the key', async (t) => {
  t.after(() => { fail = {}; });
  for (const how of [{ owned: true }, { empty: true }]) {
    fail = how;
    const root = newSite();
    writeFileSync(join(root, 'data', 'steam.json'), 'last good\n');
    const lines = [];
    await assert.rejects(ingest(root, lines), (err) => !err.message.includes(KEY));
    assert.equal(readFileSync(join(root, 'data', 'steam.json'), 'utf8'), 'last good\n');
    assert.ok(lines.every((l) => !l.includes(KEY)));
  }
});

test('a game whose achievements fail keeps its last figures, and the total keeps its last value', async (t) => {
  t.after(() => { fail = {}; });
  const root = newSite();
  await ingest(root);
  fail = { achievements: 10 };
  const lines = [];
  await ingest(root, lines);
  const data = read(root);
  const big = data.groups.flatMap((g) => g.games).find((g) => g.appid === 10);
  assert.deepEqual(big.achievements, { earned: 2, total: 3 });
  assert.deepEqual(big.rarest, { name: 'Rare One', percent: 1.3 });
  assert.equal(data.profile.achievements, 6);
  assert.ok(lines.some((l) => /GetPlayerAchievements 10 -> 500/.test(l)), lines.join('\n'));
  assert.ok(lines.every((l) => !l.includes(KEY)));
});

test('a failed cover keeps its last file and stops the clean-up; a full run removes covers no game names', async (t) => {
  t.after(() => { fail = {}; });
  const root = newSite();
  await ingest(root);
  writeFileSync(join(root, 'assets/steam/999.webp'), 'a game that left');
  fail = { cover: 20 };
  await ingest(root);
  const sword = read(root).groups.flatMap((g) => g.games).find((g) => g.appid === 20);
  assert.equal(sword.cover, 'assets/steam/20.webp');
  assert.ok(existsSync(join(root, 'assets/steam/999.webp')));
  fail = {};
  await ingest(root);
  assert.equal(existsSync(join(root, 'assets/steam/999.webp')), false);
  assert.ok(existsSync(join(root, 'assets/steam/20.webp')));
});
