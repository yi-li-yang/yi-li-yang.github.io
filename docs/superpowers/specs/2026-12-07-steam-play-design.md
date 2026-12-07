<!-- SOURCE — you own this file. Edit freely, by hand or by agent. -->
# Play: a Steam section for the website — design

Date: 2026-12-07. Status: approved by the owner on 2026-12-07, after two rounds of v0 drawings.
Owner: Yili Yang. Author: Claude (Opus 5.5), in a design conversation with the owner.

## Intent

The owner wants a hobby section on the website from their Steam data. It must sync by itself
and need almost no upkeep. It has three purposes, all wanted: to show the person outside work,
to be a small data-visualisation piece built from their own data, and to show their taste in
games. After the first drawings the owner sharpened it: the section must show that they have
played a lot and are a serious player; every game must have its cover; the section must not
be large; it must show range and depth.

## Goals, non-goals, anti-goals

- Goal: updated daily from Steam with no hand step; a new game appears on its own once it
  passes the threshold.
- Goal: every game shown has its cover; the totals read as serious (hours, achievements).
- Goal: small: about one screen high on a desktop.
- Non-goal: a full library browser, reviews or a "now playing" feed.
- Anti-goal: any game's own hours on the page or in the public data. Dota 2 has over 12,000
  hours and most games tens to hundreds, so any per-game scale shows only Dota. Only the
  library total is shown.
- Anti-goal: "played in the last two weeks", and the Dota rank medal: the owner removed both
  ("people don't know what it is").
- Anti-goal: adult games or software (Wallpaper Engine) on the wall.

## What the research found

- The library, as the Web API gives it (2026-12-07): 116 games owned, 84 played, 47 with at
  least 10 hours. The v0 drawings used this PC's local Steam files, which list more (105
  played), because they also record games played through family sharing; the API lists only
  the account's own games, which is what the section shows. By Steam's
  user tags the taste falls into seven kinds: Wuxia, cards and roguelikes, competitive,
  strategy and systems, action and Souls-likes, with friends, stories and open worlds.
- The owned-games list needs a Web API key (`IPlayerService/GetOwnedGames`); the old keyless
  XML list now redirects to a sign-in. Tags, content descriptors, store type and cover asset
  names come keyless from `IStoreBrowseService/GetItems`; tag names from
  `IStoreService/GetTagList`. Newer games keep their portrait cover under a hashed folder, so
  the address must be built from the item's asset names; a delisted game still has its cover
  at the classic `steam/apps/<appid>/library_600x900.jpg`.
- "Sexual Content" sits far down the tag lists of The Witcher 3, GWENT and Gujian 3, and
  Cyberpunk 2077 carries content descriptor 1. So a game is treated as adult only for
  descriptor 3 or 4, or an adult tag in its top three.
- Per-game achievements need the key (`ISteamUserStats/GetPlayerAchievements`, with English
  names); a game without stats answers 400 "Requested app has no stats". The share of players
  for each achievement is keyless (`GetGlobalAchievementPercentagesForApp`).

## Approaches

First round (rejected by the owner): **a** a shelf of spines, one per game, grouped by kind;
**b** the top eight covers over a bar of kinds; **c** a map of kinds, one row of small covers
each. None said "serious player", and two hid the covers.

Second round: **d** a player profile (the most played game large, the totals as readouts, a
wall of every other cover, kinds as filters) and **e** a ranked board (twelve rows with hours
and achievements, then the rest as a strip). The owner chose **d**, without the two-week marker,
the Dota rank, or any game's hours. e needed per-game hours to read as a board.

## The design (as built)

- `data/play.json` (SOURCE, the owner's): the SteamID64, `minHours` (10), the kinds in order
  of priority with their tags, a per-kind `topTags` for broad tags, `overrides` (appid → kind)
  and `hide`.
- `scripts/fetch-steam.js` (daily in `update-previews.yml`, `STEAM_API_KEY` secret) writes
  `data/steam.json` (DERIVED): `profile` (total hours, games played and owned, achievements,
  the year the account was made, `minHours`) and the kinds, each game with its rank by
  playtime, its cover, achievements unlocked of total, and the rarest one unlocked. Covers are
  re-encoded with sharp to WebP at 120 × 180, plus 400 × 600 for the most played game, in
  `assets/steam/`.
- Fail-safe as the other ingests: no key, a failed or empty library → nothing written; a
  failed call for one game keeps that game's last figures; a total that cannot be summed in
  full keeps its last value; old covers are removed only after a run in which every cover
  arrived. No timestamp in the file. No log line prints a request URL, since the key is in
  the query string.
- `js/modules/play.js` draws the profile into `#play-shelf`. `site/index.njk` adds the section
  and a nav item only when `data/steam.json` exists, with a plain copy (kinds and game names,
  nothing that changes daily) for crawlers. The workflow re-renders `index.html`, because a
  push made with GITHUB_TOKEN starts no Build CV run.
- The threshold is 2 hours, Steam's refund window (the owner's call after the first real data,
  replacing 10 hours): a game played past it was kept, however long it was played after. With
  it the wall holds 70 games. Getting Over It, Besiege, Goose Goose Duck and theHunter are
  placed by hand, since their tags put them in the wrong kind. A game with "Hentai" or "NSFW"
  in its top 12 tags is treated as adult too (VPet-Simulator, Muse Dash).
- Folded by default (the owner's call after the first real data): only the heading "Off the
  clock: I play" and a + / – button show; the games are fetched on the first opening. The nav
  item and a link to `#play` open it.
- The look is judgement 17 in `docs/DESIGN.md`.

## Left to the builder (calls made)

- The kinds, their tags, and the two overrides (Tale of Immortal → Wuxia; The Invisible
  Guardian, delisted and so without tags → stories) were set by Claude from the real library; the owner can edit `data/play.json`.
- Hours and "games played/owned" count games only (store type 0, or delisted), not software;
  the adult and hidden games still count in the totals, which name no game.
- The rarest achievement's share is rounded to a tenth of a percent and never shown as 0.
