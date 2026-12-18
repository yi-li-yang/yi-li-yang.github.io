// SOURCE — you own this file. Edit freely, by hand or by agent.
// js/modules/github-activity.js
//
// The GitHub panel at the foot of the Projects section, drawn from data/stats.json, which
// scripts/update-stats.js writes monthly. On the left: the headline counts, the last year day
// by day (a calendar), and the commits in each year beside the last year's work by kind. On the
// right, smaller: the language breakdown across all repos.
//
// Every part draws only if its data is there. The calendar, the years and the last-year
// figures came later than the counts and the languages, so a stats.json from before them still
// draws a panel with the counts and the donut. Counts only: no repository is named here, so a
// private repository's work is counted but never shown.

import { flipIn } from './flip.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

function svgEl(tag, attrs = {}) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}

const fmt = (n) => Number(n).toLocaleString('en-GB');

// ── Languages ─────────────────────────────────────────────
// Languages are groups, so they take the visual system's group colours, in order of size:
// Earth 6 for up to six languages, Earth 8 for seven or eight. The values are custom
// properties from css/visual-preference/tokens.css, so the chart follows the theme. More than
// eight named languages are folded into "Other", which stays neutral.
const EARTH_6 = ['sky', 'rust', 'spruce', 'sand', 'dusk', 'ochre'];
const EARTH_8 = ['glacier', 'rust', 'spruce', 'sand', 'dusk', 'rose', 'olive', 'sky'];
const OTHER_COLOR = 'var(--edge)';

// Notebooks are Python, so the two count as one language.
export function normalizeLangs(languages) {
  if (!languages?.length) return [];
  const merged = languages.reduce((acc, lang) => {
    const key = lang.name === 'Jupyter Notebook' ? 'Python' : lang.name;
    if (!acc[key]) acc[key] = { name: key, bytes: 0 };
    acc[key].bytes += lang.bytes;
    return acc;
  }, {});
  const total = Object.values(merged).reduce((s, l) => s + l.bytes, 0);
  return Object.values(merged)
    .map(l => ({ ...l, percent: (l.bytes / total) * 100 }))
    .sort((a, b) => b.bytes - a.bytes);
}

function colourLangs(languages) {
  const named = languages.filter(l => l.name !== 'Other');
  const rest = languages.filter(l => l.name === 'Other');
  const kept = named.slice(0, EARTH_8.length);
  const folded = named.slice(EARTH_8.length).concat(rest);
  const palette = kept.length <= EARTH_6.length ? EARTH_6 : EARTH_8;
  const out = kept.map((l, i) => ({ ...l, color: `var(--data-${palette[i]})` }));
  if (folded.length) {
    const bytes = folded.reduce((s, l) => s + l.bytes, 0);
    const percent = folded.reduce((s, l) => s + l.percent, 0);
    out.push({ name: 'Other', bytes, percent, color: OTHER_COLOR });
  }
  return out;
}

function donutPath(cx, cy, outerR, innerR, a0, a1) {
  const largeArc = a1 - a0 > Math.PI ? 1 : 0;
  const cos0 = Math.cos(a0), sin0 = Math.sin(a0);
  const cos1 = Math.cos(a1), sin1 = Math.sin(a1);
  return [
    `M ${cx + outerR * cos0} ${cy + outerR * sin0}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${cx + outerR * cos1} ${cy + outerR * sin1}`,
    `L ${cx + innerR * cos1} ${cy + innerR * sin1}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${cx + innerR * cos0} ${cy + innerR * sin0}`,
    'Z'
  ].join(' ');
}

function renderLanguages(languages) {
  if (!languages.length) return null;
  const SIZE = 120, C = 60, OUTER = 56, INNER = 38, GAP = 0.02;
  let angle = -Math.PI / 2;
  const segments = colourLangs(languages).map(lang => {
    const sweep = (lang.percent / 100) * 2 * Math.PI;
    const a0 = angle + GAP / 2;
    const a1 = angle + sweep - GAP / 2;
    angle += sweep;
    return { ...lang, path: donutPath(C, C, OUTER, INNER, a0, a1) };
  });

  const box = el('div', 'gh-langs');
  box.append(el('p', 'gh-label', 'Languages'));

  const svg = svgEl('svg', { class: 'gh-donut', viewBox: `0 0 ${SIZE} ${SIZE}`, role: 'img',
    'aria-label': 'Language breakdown across all repositories' });
  const legend = el('ul', 'gh-lang-legend');

  // Hovering a slice or its legend row lights both and dims the rest.
  const paths = [], rows = [];
  const focus = (i) => {
    paths.forEach((p, j) => p.classList.toggle('is-dim', i != null && j !== i));
    rows.forEach((r, j) => r.classList.toggle('is-dim', i != null && j !== i));
  };
  segments.forEach((s, i) => {
    const path = svgEl('path', { d: s.path });
    path.style.fill = s.color;
    path.append(svgEl('title'));
    path.firstChild.textContent = `${s.name}: ${s.percent.toFixed(1)}%`;
    path.addEventListener('mouseenter', () => focus(i));
    path.addEventListener('mouseleave', () => focus(null));
    svg.append(path);
    paths.push(path);

    const row = el('li', 'gh-lang');
    const dot = el('span', 'gh-lang-dot');
    dot.style.background = s.color;
    row.append(dot, el('span', 'gh-lang-name', s.name), el('span', 'gh-lang-pct', `${s.percent.toFixed(1)}%`));
    row.addEventListener('mouseenter', () => focus(i));
    row.addEventListener('mouseleave', () => focus(null));
    legend.append(row);
    rows.push(row);
  });

  box.append(svg, legend);
  return box;
}

// ── Calendar ──────────────────────────────────────────────
// Day i of calendar.days is calendar.start + i days. Dates are handled in UTC throughout, so
// a reader's time zone never moves a day into the next column.

function dayDate(start, i) {
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + i);
  return d;
}

// Four steps above zero, cut at the quartiles of the days that had any work, as GitHub does,
// so one very busy day does not wash every other day out to the lowest step.
function levelsFor(days) {
  const busy = days.filter(n => n > 0).sort((a, b) => a - b);
  if (!busy.length) return () => 0;
  const q = (p) => busy[Math.min(busy.length - 1, Math.floor(p * busy.length))];
  const cuts = [q(0.25), q(0.5), q(0.75)];
  return (n) => (n <= 0 ? 0 : 1 + cuts.filter(c => n > c).length);
}

export function calendarFacts(calendar) {
  const { start, days } = calendar;
  let active = 0, longest = 0, run = 0;
  const byWeekday = new Array(7).fill(0);
  days.forEach((n, i) => {
    if (n > 0) { active += 1; run += 1; longest = Math.max(longest, run); } else run = 0;
    byWeekday[dayDate(start, i).getUTCDay()] += n;
  });
  const top = byWeekday.indexOf(Math.max(...byWeekday));
  return { active, longest, busiest: byWeekday[top] > 0 ? WEEKDAYS[top] : null };
}

function renderCalendar(calendar) {
  const { start, days } = calendar;
  if (!start || !Array.isArray(days) || !days.length) return null;

  const CELL = 11, STEP = 14, LEFT = 30, TOP = 18;
  const offset = dayDate(start, 0).getUTCDay();
  const weeks = Math.ceil((days.length + offset) / 7);
  const level = levelsFor(days);

  const svg = svgEl('svg', {
    class: 'gh-calendar-grid',
    viewBox: `0 0 ${LEFT + weeks * STEP} ${TOP + 7 * STEP}`,
    role: 'img',
    'aria-label': `${fmt(calendar.total ?? days.reduce((s, n) => s + n, 0))} contributions in the last year, one square per day`
  });

  // Weekday labels on Mon, Wed, Fri, as GitHub shows them.
  for (const [row, name] of [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']]) {
    const t = svgEl('text', { x: 0, y: TOP + row * STEP + CELL - 1, class: 'gh-axis' });
    t.textContent = name;
    svg.append(t);
  }

  let lastLabelCol = -4;
  days.forEach((n, i) => {
    const date = dayDate(start, i);
    const col = Math.floor((i + offset) / 7);
    const row = (i + offset) % 7;
    // A month's name sits over the week its first day falls in, unless it would crowd the last.
    if (date.getUTCDate() === 1 || i === 0) {
      if (col - lastLabelCol >= 3 && col < weeks - 1) {
        const t = svgEl('text', { x: LEFT + col * STEP, y: TOP - 6, class: 'gh-axis' });
        t.textContent = MONTHS[date.getUTCMonth()];
        svg.append(t);
        lastLabelCol = col;
      }
    }
    const rect = svgEl('rect', {
      x: LEFT + col * STEP, y: TOP + row * STEP, width: CELL, height: CELL,
      class: `gh-day gh-l${level(n)}`
    });
    const title = svgEl('title');
    const when = `${WEEKDAYS[date.getUTCDay()].slice(0, 3)} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
    title.textContent = `${n === 0 ? 'No' : fmt(n)} contribution${n === 1 ? '' : 's'} · ${when}`;
    rect.append(title);
    svg.append(rect);
  });

  const fig = el('figure', 'gh-calendar');
  const scroller = el('div', 'gh-calendar-scroll');
  scroller.append(svg);

  const foot = el('figcaption', 'gh-calendar-foot');
  const facts = calendarFacts(calendar);
  const notes = [
    `${fmt(facts.active)} active days`,
    `longest streak ${fmt(facts.longest)} day${facts.longest === 1 ? '' : 's'}`,
  ];
  if (facts.busiest) notes.push(`busiest on ${facts.busiest}s`);
  const note = el('span', 'gh-note', notes.join(' · '));

  const key = el('span', 'gh-key');
  key.append(el('span', null, 'Less'));
  for (let l = 0; l <= 4; l += 1) key.append(el('span', `gh-key-cell gh-l${l}`));
  key.append(el('span', null, 'More'));
  key.setAttribute('aria-hidden', 'true');

  foot.append(note, key);
  fig.append(scroller, foot);
  return { fig, scroller, note };
}

// ── Commits per year ──────────────────────────────────────

function renderYears(commitsByYear) {
  const years = (commitsByYear ?? []).filter(y => y && y.year != null && y.commits != null);
  // Leading years with nothing in them say only when the account was opened.
  while (years.length && years[0].commits === 0) years.shift();
  if (years.length < 2) return null;
  const max = Math.max(...years.map(y => y.commits)) || 1;

  const box = el('div', 'gh-years');
  box.append(el('p', 'gh-label', 'Commits per year'));
  const list = el('ul', 'gh-year-list');
  for (const y of years) {
    const row = el('li', 'gh-year');
    const bar = el('span', 'gh-year-bar');
    bar.style.setProperty('--share', (y.commits / max).toFixed(4));
    bar.append(el('span', 'gh-year-fill'));
    row.append(el('span', 'gh-year-name', String(y.year)), bar, el('span', 'gh-year-value', fmt(y.commits)));
    list.append(row);
  }
  box.append(list);
  return box;
}

// ── The last year, by kind ────────────────────────────────

function renderLastYear(lastYear) {
  if (!lastYear) return null;
  const items = [
    [lastYear.commits, 'Commits'],
    [lastYear.pullRequests, 'Pull requests'],
    [lastYear.reviews, 'Code reviews'],
    [lastYear.issues, 'Issues'],
    [lastYear.repositories, 'Repos committed to'],
  ].filter(([v]) => v != null);
  if (!items.length) return null;
  const box = el('div', 'gh-lastyear');
  box.append(el('p', 'gh-label', 'Last 12 months'));
  const list = el('dl', 'gh-lastyear-list');
  for (const [v, label] of items) {
    const row = el('div', 'gh-lastyear-row');
    row.append(el('dt', null, label), el('dd', 'gh-lastyear-value', fmt(v)));
    list.append(row);
  }
  box.append(list);
  return box;
}

// ── The panel ─────────────────────────────────────────────

function readout(value, label, href) {
  const card = el(href ? 'a' : 'div', 'gh-readout');
  if (href) {
    card.href = href;
    card.target = '_blank';
    card.rel = 'noopener noreferrer';
  }
  card.append(el('span', 'gh-readout-value', fmt(value)), el('span', 'gh-readout-label', label));
  return card;
}

export async function initGithubActivity() {
  const host = document.getElementById('github-activity');
  if (!host) return;

  let stats;
  try {
    const res = await fetch('data/stats.json');
    if (!res.ok) throw new Error(`stats fetch: ${res.status}`);
    stats = await res.json();
  } catch (err) {
    console.warn('GitHub activity not drawn:', err.message);
    host.remove();
    return;
  }

  const { profiles, github } = stats;
  if (!github) { host.remove(); return; }
  const link = `https://github.com/${profiles?.github ?? ''}`;

  const readouts = el('div', 'gh-readouts');
  const counts = [
    [github.repos, 'Repositories', link],
    [github.commits, 'Commits, all time', link],
    [github.calendar?.total, 'Contributions, last 12 months', link],
    [github.stars, 'Stars', `${link}?tab=repositories&sort=stargazers`],
  ].filter(([v]) => v != null);
  for (const [v, label, href] of counts) readouts.append(readout(v, label, href));

  const main = el('div', 'gh-main');
  if (counts.length) main.append(readouts);

  const calendar = github.calendar ? renderCalendar(github.calendar) : null;
  if (calendar) main.append(calendar.fig);

  const years = renderYears(github.commitsByYear);
  const lastYear = renderLastYear(github.lastYear);
  if (years || lastYear) {
    const pair = el('div', 'gh-pair');
    if (years) pair.append(years);
    if (lastYear) pair.append(lastYear);
    main.append(pair);
  }

  const langs = renderLanguages(normalizeLangs(github.languages));
  if (!main.childElementCount && !langs) { host.remove(); return; }

  const head = el('div', 'gh-head');
  const heading = el('h3', 'gh-title');
  const a = el('a', null, 'GitHub activity');
  a.href = link;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  heading.append(a);
  head.append(heading);

  const body = el('div', 'gh-body');
  if (main.childElementCount) body.append(main);
  if (langs) body.append(langs);
  host.append(head, body);

  // The newest weeks are on the right: on a narrow screen the calendar scrolls, so start it
  // at today rather than a year ago.
  if (calendar) calendar.scroller.scrollLeft = calendar.scroller.scrollWidth;

  flipIn(host.querySelectorAll('.gh-readout-value, .gh-year-value, .gh-lastyear-value, .gh-lang-pct'));
  if (calendar) flipIn([calendar.note]);
}
