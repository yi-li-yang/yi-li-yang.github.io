#!/usr/bin/env node
// SOURCE — you own this file. Edit freely, by hand or by agent.

/**
 * Reads Yili's Steam library and writes data/steam.json, which the website's Play section
 * draws (js/modules/play.js), plus a small cover for each game shown, in assets/steam/. What to
 * show is decided in data/play.json, which you own: the Steam account, the hours a game needs
 * to count, the kinds games are sorted into, and any game to hide or to place by hand.
 *
 * Usage: node scripts/fetch-steam.js   (npm run ingest:steam)
 *
 * Env vars:
 *   STEAM_API_KEY — required. The library, each game's achievements and the account's age need
 *                   it. Without it the script changes nothing. The store calls (tags, content
 *                   descriptors, covers) and the global achievement rates need no key.
 *
 * What data/steam.json holds:
 *   profile — totals over every game in the library: hours, games played, games owned,
 *             achievements unlocked, the year the account was made, and `minHours` from
 *             data/play.json, so the page can say what "counts" means.
 *   groups  — the games that count (at least `minHours`), sorted into kinds, each with its rank
 *             by playtime, its cover, its achievements unlocked out of the total, and the
 *             rarest one unlocked with the share of players who have it.
 * No game's own hours are written, and nothing about when a game was played: the page shows
 * one total, and data/steam.json is public.
 *
 * Fails safe, like update-stats.js. With no key, a failed library call, or an empty library,
 * the last good data/steam.json and covers stay as they are and the run exits 0. A call that
 * fails for one game keeps that game's last good figures; a total that cannot be summed in
 * full keeps its last good value. A cover that fails to download keeps its last good file, and
 * old covers are removed only after a run in which every cover arrived. Nothing is written when
 * the bytes are unchanged, and the file holds no timestamp, so a day with no change makes no
 * commit.
 *
 * The key travels in a query string, so no log line here ever prints a request URL.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';

const TIMEOUT_MS = 20000;
const OUT_DIR = 'assets/steam';
const COVER_LIMIT = 2_000_000;
const BATCH = 50;
const PARALLEL = 4;

// Covers are re-encoded to WebP at the size the page draws them, twice over for sharp
// screens: the wall shows covers about 60 px wide, the most played game 200 px.
const COVER = { width: 120, height: 180, quality: 80 };
const COVER_LARGE = { width: 400, height: 600, quality: 82 };

// IStoreBrowseService item types: 0 is a game. Software (6), tools, videos and DLC never count.
const GAME = 0;

// Steam content descriptors: 3 is "Adults Only Sexual Content", 4 "Frequent Nudity or Sexual
// Content". Descriptor 1 ("Some Nudity or Sexual Content") is not on the list: Cyberpunk 2077
// and The Witcher 3 carry it. The tags catch the small games that carry only 1 and 5, where
// "Sexual Content" is what players vote first. Only the top few tags count: far down the list
// the same tag turns up on The Witcher 3 (19th), GWENT (13th) and Gujian 3 (20th).
const ADULT_DESCRIPTORS = new Set([3, 4]);
const ADULT_TAGS = new Set(['Sexual Content', 'Hentai', 'NSFW']);
const ADULT_TAG_RANK = 3;
// "Hentai" and "NSFW" are not voted onto a mainstream game at all, so anywhere in the top 12
// they mark one: VPet-Simulator (7th) and Muse Dash (11th), whose "Sexual Content" sits 4th and
// 5th. None of the shown games with "Sexual Content" or "Nudity" lower down carries either.
const EXPLICIT_TAGS = new Set(['Hentai', 'NSFW']);
const EXPLICIT_TAG_RANK = 12;

export const OTHER = 'Other';

const MARKER =
  'DERIVED — written by scripts/fetch-steam.js (npm run ingest:steam) from the Steam library ' +
  'and the choices in data/play.json. Never edit; the next run reverts you.';

const minutes = (hours) => hours * 60;

// A game's tag names, most-voted first.
function tagsOf(item, tagNames) {
  return [...(item?.tags ?? [])]
    .sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))
    .map((t) => tagNames.get(t.tagid))
    .filter(Boolean);
}

export function isAdult(item, tags) {
  return (item?.content_descriptorids ?? []).some((id) => ADULT_DESCRIPTORS.has(id))
    || tags.slice(0, ADULT_TAG_RANK).some((tag) => ADULT_TAGS.has(tag))
    || tags.slice(0, EXPLICIT_TAG_RANK).some((tag) => EXPLICIT_TAGS.has(tag));
}

// A store item that says it is something other than a game: software, a tool, a video. A game
// the store does not list any more has no item and no type, and still counts as a game.
const notAGame = (item) => item?.type != null && item.type !== GAME;

// The kind a game belongs to. A hand placement in data/play.json wins. Otherwise the kinds are
// tried in their order there, and a game joins the first kind that names one of its most-voted
// tags: its top `topTags`, which a kind may narrow for broad tags like "Co-op" that many games
// carry far down their lists. A game no kind claims goes to "Other".
export function groupOf(appid, tags, config) {
  const placed = config.overrides?.[String(appid)];
  if (placed) return placed;
  for (const group of config.groups) {
    const top = tags.slice(0, group.topTags ?? config.topTags ?? 12);
    if (top.some((tag) => group.tags.includes(tag))) return group.name;
  }
  return OTHER;
}

// Which games show, in which kind, in which order. Pure, so the tests can run it on any
// library. Each game carries `coverUrl`, the store's address for its cover, which run()
// replaces with the local file.
export function buildPlay({ owned, items, tagNames, config }) {
  const byId = new Map(items.map((item) => [item.appid, item]));
  const hidden = new Set((config.hide ?? []).map(Number));

  const shown = owned
    .filter((game) => !hidden.has(game.appid) && game.playtime_forever >= minutes(config.minHours ?? 10))
    .map((game) => {
      const item = byId.get(game.appid);
      return { game, item, tags: tagsOf(item, tagNames) };
    })
    .filter(({ item }) => !notAGame(item))
    .filter(({ item, tags }) => !isAdult(item, tags))
    // Rank by all-time playtime, ties by appid, so the order never depends on how Steam
    // happened to list the library that day.
    .sort((a, b) => b.game.playtime_forever - a.game.playtime_forever || a.game.appid - b.game.appid);

  const names = [...config.groups.map((g) => g.name), OTHER];
  const groups = new Map(names.map((name) => [name, []]));
  shown.forEach(({ game, item, tags }, i) => {
    const name = groupOf(game.appid, tags, config);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push({
      appid: game.appid,
      name: item?.name ?? game.name,
      rank: i + 1,
      coverUrl: coverUrl(item, game.appid),
    });
  });
  return [...groups].filter(([, games]) => games.length).map(([name, games]) => ({ name, games }));
}

// The library's games: every owned title the store does not call something else.
export function libraryGames(owned, items) {
  const byId = new Map(items.map((item) => [item.appid, item]));
  return owned.filter((game) => !notAGame(byId.get(game.appid)));
}

// Totals over the whole library. `achievements` is the sum over every played game, or null
// when a game's count could not be read (run() then keeps the last good total).
export function profileOf({ games, achievementsByApp, since, minHours }) {
  const played = games.filter((g) => g.playtime_forever > 0);
  const counts = played.map((g) => achievementsByApp.get(g.appid));
  return {
    since,
    hours: Math.round(games.reduce((sum, g) => sum + g.playtime_forever, 0) / 60),
    gamesPlayed: played.length,
    gamesOwned: games.length,
    achievements: counts.includes(undefined) ? null : counts.reduce((sum, a) => sum + (a?.earned ?? 0), 0),
    minHours,
  };
}

// The rarest achievement unlocked: the one the smallest share of all players has. Shares are
// rounded to a tenth of a percent, and never shown as 0.
export function rarestOf(achievements, percents) {
  let rarest = null;
  for (const a of achievements ?? []) {
    if (!a.achieved) continue;
    const percent = Number(percents.get(a.apiname));
    if (!Number.isFinite(percent)) continue;
    if (!rarest || percent < rarest.percent) rarest = { name: (a.name || a.apiname).trim(), percent };
  }
  if (!rarest) return null;
  return { name: rarest.name, percent: Math.max(0.1, Math.round(rarest.percent * 10) / 10) };
}

// The store's portrait cover. Newer games keep it under a hashed folder, which is why the
// address is built from the item's own asset names when the store has them. A game the store
// no longer lists has no asset names, but its cover usually still sits at the classic address.
function coverUrl(item, appid) {
  const assets = item?.assets;
  const file = assets?.library_capsule_2x ?? assets?.library_capsule;
  if (assets?.asset_url_format && file) return assets.asset_url_format.replace('${FILENAME}', file);
  return `steam/apps/${appid}/library_600x900.jpg`;
}

function isImage(bytes) {
  const jpeg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.length > 8 && bytes.toString('latin1', 1, 4) === 'PNG';
  return jpeg || png;
}

// Writes through a temp file and a rename, and only when the bytes changed.
function writeIfChanged(path, bytes) {
  if (existsSync(path) && readFileSync(path).equals(bytes)) return false;
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.tmp`;
  writeFileSync(temp, bytes);
  renameSync(temp, path);
  return true;
}

// Runs fn over items, a few at a time, in order of the results.
async function pool(items, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, items.length) }, worker));
  return out;
}

// Errors name the endpoint and the status only: the request URL may hold the key.
async function getJson(url, label) {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) {
    const error = new Error(`${label} -> ${res.status}`);
    error.status = res.status;
    error.body = await res.text().catch(() => '');
    throw error;
  }
  return res.json();
}

// Free games count too: a free-to-play game once played (include_played_free_games), and a game
// held on a free licence, such as a Friend's Pass (include_free_sub), which Steam otherwise
// leaves out. A game played through family sharing is not owned, and is not listed.
async function ownedGames({ apiOrigin, key, steamId }) {
  const query = new URLSearchParams({
    key,
    steamid: steamId,
    include_appinfo: '1',
    include_played_free_games: '1',
    include_free_sub: '1',
    skip_unvetted_apps: '0',
    format: 'json',
  });
  const json = await getJson(`${apiOrigin}/IPlayerService/GetOwnedGames/v1/?${query}`, 'GetOwnedGames');
  return json.response?.games ?? [];
}

async function storeItems({ apiOrigin, appids }) {
  const items = [];
  for (let i = 0; i < appids.length; i += BATCH) {
    const input = {
      ids: appids.slice(i, i + BATCH).map((appid) => ({ appid })),
      context: { language: 'english', country_code: 'GB' },
      data_request: { include_tag_count: 20, include_assets: true },
    };
    const query = new URLSearchParams({ input_json: JSON.stringify(input) });
    const json = await getJson(`${apiOrigin}/IStoreBrowseService/GetItems/v1/?${query}`, 'GetItems');
    items.push(...(json.response?.store_items ?? []));
  }
  return items;
}

async function tagList({ apiOrigin }) {
  const json = await getJson(`${apiOrigin}/IStoreService/GetTagList/v1/?language=english`, 'GetTagList');
  const tags = json.response?.tags ?? [];
  if (!tags.length) throw new Error('GetTagList returned no tags');
  return new Map(tags.map((t) => [t.tagid, t.name]));
}

// The year the account was made. Soft: null when the call fails, and run() keeps the last one.
async function accountYear({ apiOrigin, key, steamId, log }) {
  try {
    const query = new URLSearchParams({ key, steamids: steamId });
    const json = await getJson(`${apiOrigin}/ISteamUser/GetPlayerSummaries/v2/?${query}`, 'GetPlayerSummaries');
    const created = json.response?.players?.[0]?.timecreated;
    return created ? new Date(created * 1000).getUTCFullYear() : null;
  } catch (err) {
    log(err.message);
    return null;
  }
}

// One game's achievements, with their English names: an array (empty when the game has stats
// but no achievements), null when the game has no stats at all, or undefined when the call
// failed. Steam answers a game without stats with a 400 that says so.
async function playerAchievements({ apiOrigin, key, steamId, appid, log }) {
  const query = new URLSearchParams({ key, steamid: steamId, appid: String(appid), l: 'english' });
  try {
    const json = await getJson(`${apiOrigin}/ISteamUserStats/GetPlayerAchievements/v1/?${query}`, `GetPlayerAchievements ${appid}`);
    return json.playerstats?.achievements ?? [];
  } catch (err) {
    if (err.status === 400 && /no stats/i.test(err.body)) return null;
    log(err.message);
    return undefined;
  }
}

// The share of all players who have each achievement, by its API name. Null when the call fails.
async function globalPercents({ apiOrigin, appid, log }) {
  try {
    const json = await getJson(
      `${apiOrigin}/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/?gameid=${appid}`,
      `GlobalAchievementPercentages ${appid}`,
    );
    return new Map((json.achievementpercentages?.achievements ?? []).map((a) => [a.name, a.percent]));
  } catch (err) {
    log(err.message);
    return null;
  }
}

async function downloadCover(url, label) {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`${label} cover -> ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (!isImage(bytes)) throw new Error(`${label} cover is not a JPEG or PNG`);
  if (bytes.length > COVER_LIMIT) throw new Error(`${label} cover is ${bytes.length} bytes, over the limit`);
  return bytes;
}

const encode = (bytes, { width, height, quality }) =>
  sharp(bytes).resize(width, height, { fit: 'cover' }).webp({ quality }).toBuffer();

export async function run({
  root,
  key = null,
  apiOrigin = 'https://api.steampowered.com',
  cdnOrigin = 'https://shared.akamai.steamstatic.com/store_item_assets/',
  log = console.log,
}) {
  const config = JSON.parse(readFileSync(join(root, 'data', 'play.json'), 'utf8'));
  const outPath = join(root, 'data', 'steam.json');
  const before = existsSync(outPath) ? readFileSync(outPath, 'utf8') : null;
  if (!key) {
    log('STEAM_API_KEY is not set; data/steam.json left as it was.');
    return null;
  }
  const last = before ? JSON.parse(before) : {};
  const lastGames = new Map((last.groups ?? []).flatMap((g) => g.games).map((g) => [g.appid, g]));
  const steamId = config.steamId;

  const owned = await ownedGames({ apiOrigin, key, steamId });
  // A private profile, or a hiccup, answers with an empty library: never write that over a good one.
  if (!owned.length) throw new Error('GetOwnedGames returned no games (is "Game details" public?)');
  const [items, tagNames, year] = await Promise.all([
    storeItems({ apiOrigin, appids: owned.map((g) => g.appid) }),
    tagList({ apiOrigin }),
    accountYear({ apiOrigin, key, steamId, log }),
  ]);
  const groups = buildPlay({ owned, items, tagNames, config });
  if (!groups.length) throw new Error('no game qualifies; check minHours in data/play.json');
  const shown = groups.flatMap((g) => g.games);

  // Achievements for every played game: the total needs them all, the shown games their own.
  const games = libraryGames(owned, items);
  const played = games.filter((g) => g.playtime_forever > 0).map((g) => g.appid);
  // Counts only, never names: the log of a public repository's workflow is public.
  log(`Library from Steam: ${owned.length} titles, ${games.length} of them games `
    + `(${owned.length - games.length} software, demos or tools left out), ${played.length} games played.`);
  const lists = await pool(played, (appid) => playerAchievements({ apiOrigin, key, steamId, appid, log }));
  const listByApp = new Map(played.map((appid, i) => [appid, lists[i]]));
  const achievementsByApp = new Map(played.map((appid, i) => {
    const list = lists[i];
    if (list === undefined) return [appid, undefined];
    return [appid, list?.length ? { earned: list.filter((a) => a.achieved).length, total: list.length } : null];
  }));

  const profile = profileOf({ games, achievementsByApp, since: year ?? last.profile?.since ?? null, minHours: config.minHours ?? 10 });
  if (profile.achievements == null) profile.achievements = last.profile?.achievements ?? null;

  // Each shown game's achievements and the rarest one unlocked. A failed call keeps the last.
  const percents = await pool(shown, (game) => (listByApp.get(game.appid)?.some((a) => a.achieved)
    ? globalPercents({ apiOrigin, appid: game.appid, log })
    : Promise.resolve(new Map())));
  shown.forEach((game, i) => {
    const before = lastGames.get(game.appid);
    const counted = achievementsByApp.get(game.appid);
    const achievements = counted === undefined ? before?.achievements ?? null : counted;
    const rarest = percents[i] && listByApp.get(game.appid) !== undefined
      ? rarestOf(listByApp.get(game.appid), percents[i])
      : before?.rarest ?? null;
    if (achievements) game.achievements = achievements;
    if (rarest) game.rarest = rarest;
  });

  // Each cover lands at assets/steam/<appid>.webp; the most played game also gets a large one,
  // <appid>-large.webp. One that fails keeps the file it had.
  let coversFailed = 0;
  for (const game of shown) {
    const url = game.coverUrl;
    delete game.coverUrl;
    const sizes = game.rank === 1 ? { cover: COVER, coverLarge: COVER_LARGE } : { cover: COVER };
    let bytes = null;
    try {
      bytes = await downloadCover(`${cdnOrigin}${url}`, game.name);
    } catch (err) {
      coversFailed += 1;
      log(`${err.message}; keeping the last good cover`);
    }
    for (const [field, size] of Object.entries(sizes)) {
      const path = `${OUT_DIR}/${game.appid}${field === 'coverLarge' ? '-large' : ''}.webp`;
      if (bytes) writeIfChanged(join(root, path), await encode(bytes, size));
      game[field] = existsSync(join(root, path)) ? path : null;
    }
  }

  const text = `${JSON.stringify({ _edit: MARKER, profile, groups }, null, 2)}\n`;
  if (text === before) {
    log(`data/steam.json unchanged (${shown.length} games).`);
  } else {
    writeIfChanged(outPath, Buffer.from(text));
    log(`Wrote data/steam.json: ${shown.length} games in ${groups.length} kinds, ${profile.gamesOwned} owned.`);
  }

  // The folder is this script's alone. After a run with every cover in hand, a file no game
  // names any more is a game that left the wall.
  if (!coversFailed) {
    const named = new Set(shown.flatMap((g) => [g.cover, g.coverLarge]).filter(Boolean));
    const dir = join(root, OUT_DIR);
    for (const file of existsSync(dir) ? readdirSync(dir) : []) {
      if (!named.has(`${OUT_DIR}/${file}`)) rmSync(join(dir, file));
    }
  }
  return { profile, groups };
}

async function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  await run({ root, key: process.env.STEAM_API_KEY || null });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('Steam fetch failed, keeping the last good data/steam.json:', err.message);
  });
}
