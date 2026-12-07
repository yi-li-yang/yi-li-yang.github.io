// SOURCE — you own this file. Edit freely, by hand or by agent.
// js/modules/play.js
//
// The Play section: Yili's Steam games, from data/steam.json (scripts/fetch-steam.js writes it
// daily). It says that a lot has been played, seriously, across many kinds of game:
//
//   - the most played game stands large on the left;
//   - the totals are readouts, as in Academic metrics: hours on Steam, games played,
//     achievements, and the games that count (at least `minHours`) with how many kinds;
//   - every other game that counts is a cover on a wall, most played first. Hover or focus a
//     cover for its achievements and the rarest one unlocked;
//   - the kinds are filter chips: pressing one dims the covers of every other kind.
//
// No game shows its own hours, and the page shows nothing about when a game was played: only
// the total hours. data/steam.json holds no more than that.
//
// The section is folded: only its heading, "Off the clock: I play", shows until the reader opens
// it with the button the heading holds. The games are fetched and drawn on the first opening, so
// a reader who never opens it loads nothing. A link to #play (the nav item, a shared URL) opens it.

import { dropFallback, showFallback } from './fallback.js';
import { flipIn } from './flip.js';

const number = new Intl.NumberFormat('en-GB');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

// Every game with its kind, most played first.
function allGames(groups) {
  return groups
    .flatMap((g) => g.games.map((game) => ({ ...game, kind: g.name })))
    .sort((a, b) => a.rank - b.rank);
}

function readouts(profile, games, kinds) {
  const items = [
    { value: profile.hours, label: 'Hours on Steam', note: profile.since ? `since ${profile.since}` : '' },
    { value: profile.gamesPlayed, label: 'Games played', note: profile.gamesOwned ? `of ${number.format(profile.gamesOwned)} owned` : '' },
    { value: profile.achievements, label: 'Achievements', note: 'unlocked' },
    { value: games.length, label: `Games over ${profile.minHours} h`, note: `in ${kinds} kinds` },
  ];
  const grid = el('div', 'play-readouts');
  for (const item of items.filter((i) => i.value != null)) {
    const card = el('div', 'stat-card');
    card.append(
      el('span', 'stat-value', number.format(item.value)),
      el('span', 'stat-label', item.label),
      el('span', 'stat-source', item.note),
    );
    grid.append(card);
  }
  return grid;
}

function coverImage(src, className) {
  if (!src) {
    const blank = el('span', `${className} is-blank`);
    blank.setAttribute('aria-hidden', 'true');
    return blank;
  }
  const img = el('img', className);
  img.src = src;
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  return img;
}

// The most played game, large: its cover, and what it is. No figure: the hours are a total.
function mainGame(game) {
  const main = el('figure', 'player-main');
  main.append(coverImage(game.coverLarge ?? game.cover, 'player-main-cover'));
  const caption = el('figcaption');
  caption.append(el('p', 'stat-label', 'Most played'), el('p', 'player-main-name', game.name));
  main.append(caption);
  return main;
}

// ── The card a cover opens on hover or focus ─────────────────

// A thin bar and "35 / 50": the share of a game's achievements unlocked.
function achievementBar({ earned, total }) {
  const wrap = el('span', 'play-ach');
  const bar = el('span', 'play-ach-bar');
  const fill = el('span', 'play-ach-fill');
  fill.style.width = `${(100 * earned) / total}%`;
  bar.append(fill);
  wrap.append(bar, el('span', 'play-ach-count', `${earned} / ${total}`));
  return wrap;
}

function fillTip(tip, game) {
  tip.replaceChildren(el('p', 'play-tip-name', game.name), el('p', 'play-tip-kind', game.kind));
  if (game.achievements) {
    tip.append(el('p', 'play-tip-label', 'Achievements'), achievementBar(game.achievements));
  }
  // The rarest one unlocked, when it is rare at all: fewer than half of all players have it.
  if (game.rarest && game.rarest.percent < 50) {
    const rare = el('p', 'play-tip-rare');
    rare.append(el('span', 'play-tip-rare-name', `“${game.rarest.name}”`), `, unlocked by ${game.rarest.percent}% of players`);
    tip.append(rare);
  }
}

function placeTip(tip, anchor, container) {
  tip.hidden = false;
  const box = container.getBoundingClientRect();
  const at = anchor.getBoundingClientRect();
  const width = tip.offsetWidth;
  const left = Math.min(Math.max(at.left + at.width / 2 - width / 2 - box.left, 0), box.width - width);
  const above = at.top - box.top - tip.offsetHeight - 8;
  tip.style.left = `${left}px`;
  tip.style.top = `${above < 0 ? at.bottom - box.top + 8 : above}px`;
}

function wireTip(container, wall, games) {
  const tip = el('div', 'play-tip');
  tip.setAttribute('role', 'tooltip');
  tip.id = 'play-tip';
  tip.hidden = true;
  container.append(tip);
  const byId = new Map(games.map((g) => [String(g.appid), g]));
  const show = (target) => {
    const node = target.closest('[data-appid]');
    if (!node || !wall.contains(node)) return;
    fillTip(tip, byId.get(node.dataset.appid));
    placeTip(tip, node, container);
  };
  const hide = () => { tip.hidden = true; };
  wall.addEventListener('pointerover', (e) => show(e.target));
  wall.addEventListener('pointerleave', hide);
  wall.addEventListener('focusin', (e) => show(e.target));
  wall.addEventListener('focusout', hide);
}

// ── The wall and its kinds ───────────────────────────────────

function wallOf(games) {
  const wall = el('ul', 'player-wall');
  wall.setAttribute('aria-label', 'Other games, most played first');
  for (const game of games) {
    const li = el('li');
    li.dataset.kind = game.kind;
    const button = el('button', 'player-wall-item');
    button.type = 'button';
    button.dataset.appid = game.appid;
    button.setAttribute('aria-label', game.name);
    button.setAttribute('aria-describedby', 'play-tip');
    button.append(coverImage(game.cover, 'player-wall-cover'));
    li.append(button);
    wall.append(li);
  }
  return wall;
}

// One chip per kind. Pressing one dims every cover of another kind; pressing it again, or
// another chip, moves or clears the filter. No colour swatch: nothing on the wall is coloured
// by kind, so a swatch would mean nothing.
function kindChips(groups, wall) {
  const chips = el('div', 'filter-chips play-kinds');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Show one kind of game');
  const select = (kind) => {
    for (const chip of chips.children) chip.setAttribute('aria-pressed', String(chip.dataset.kind === kind));
    for (const li of wall.children) li.classList.toggle('is-dim', Boolean(kind) && li.dataset.kind !== kind);
  };
  for (const group of groups) {
    const chip = el('button', 'filter-chip');
    chip.type = 'button';
    chip.dataset.kind = group.name;
    chip.setAttribute('aria-pressed', 'false');
    chip.append(group.name, ' ', el('span', 'filter-chip-count', String(group.games.length)));
    chip.addEventListener('click', () => select(chip.getAttribute('aria-pressed') === 'true' ? null : group.name));
    chips.append(chip);
  }
  return chips;
}

async function drawPlay() {
  const container = document.getElementById('play-shelf');
  if (!container) return;
  try {
    const res = await fetch('data/steam.json');
    if (!res.ok) throw new Error(`steam.json: ${res.status}`);
    const { profile, groups } = await res.json();
    if (!groups?.length) throw new Error('steam.json has no games');
    const games = allGames(groups);
    const [first, ...rest] = games;

    const wall = wallOf(rest);
    const body = el('div', 'player-body');
    body.append(readouts(profile, games, groups.length), wall, kindChips(groups, wall));
    const player = el('div', 'player');
    player.append(mainGame(first), body);
    container.append(player);
    wireTip(container, wall, games);
    flipIn(container.querySelectorAll('.stat-value'));
    dropFallback('play-shelf');
  } catch (err) {
    console.error('Failed to load the Play section:', err);
    showFallback('play-shelf');
  }
}

export function initPlay() {
  const toggle = document.querySelector('.play-toggle');
  const body = document.getElementById('play-body');
  if (!toggle || !body) return;
  let drawn = false;
  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    body.classList.toggle('is-open', open);
    if (open && !drawn) {
      drawn = true;
      drawPlay();
    }
  };
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('click', (e) => {
    if (e.target.closest?.('a[href="#play"]')) setOpen(true);
  });
  window.addEventListener('hashchange', () => {
    if (location.hash === '#play') setOpen(true);
  });
  if (location.hash === '#play') setOpen(true);
}
