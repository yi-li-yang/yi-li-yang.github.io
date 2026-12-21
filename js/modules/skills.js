// SOURCE — you own this file. Edit freely, by hand or by agent.
import { flipIn } from './flip.js';
import { dropFallback, showFallback } from './fallback.js';

function renderPillCluster(container, tags) {
  if (!container || !Array.isArray(tags)) return;
  container.innerHTML = '';
  for (const tag of tags) {
    const pill = document.createElement('span');
    pill.className = 'pill-tag';
    pill.textContent = tag;
    container.appendChild(pill);
  }
}

// ── The Skills section ───────────────────────────────────
// data/pill-tags.json's skill groups, drawn as trees: each group is a root with a branch to
// each skill. The branches grow in, one after another, when the section first scrolls into
// view, and hovering a skill dims its siblings. The tree draws only what the data says: a
// group, its skills, and how many there are. Nothing is ranked or scored, because the data
// holds no level for a skill.

function node(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

function renderPillCategories(container, categories) {
  if (!container || !Array.isArray(categories)) return;
  container.replaceChildren();
  for (const category of categories) {
    const tree = node('div', 'skill-tree');
    const root = node('h3', 'skill-tree-root');
    root.append(node('span', null, category.title), node('span', 'skills-count', String(category.tags.length)));
    const branches = node('ul', 'skill-tree-branches');
    category.tags.forEach((tag, i) => {
      const leaf = node('li', 'skill-tree-leaf');
      leaf.style.setProperty('--i', i);
      leaf.appendChild(node('span', 'skill-tree-label', tag));
      branches.appendChild(leaf);
    });
    tree.append(root, branches);
    container.appendChild(tree);
  }

  flipIn(container.querySelectorAll('.skills-count'));

  const drawn = () => container.classList.add('is-drawn');
  if (!('IntersectionObserver' in window)) { drawn(); return; }
  const watch = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { drawn(); watch.disconnect(); }
  }, { threshold: 0.25 });
  watch.observe(container);
}

async function fetchPillTags() {
  try {
    const res = await fetch('data/pill-tags.json');
    if (!res.ok) throw new Error(`pill tags fetch: ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn('Could not load pill tags:', err.message);
    return null;
  }
}

// Each part of the page that pill-tags.json fills: the container, its list, how it is drawn.
const PILL_PARTS = [
  ['hero-pills-geoscience', (d) => d.hero?.geoscience, renderPillCluster],
  ['hero-pills-data-science', (d) => d.hero?.dataScience, renderPillCluster],
  ['capabilities-skills', (d) => d.skillSections, renderPillCategories],
];

// A part with no list, or one that fails to draw, shows the page's plain copy instead
// (scripts/render-site.js), so the hero never loses its pills.
function renderPillTags(tagData) {
  for (const [id, pick, render] of PILL_PARTS) {
    const container = document.getElementById(id);
    const items = tagData ? pick(tagData) : null;
    if (!container) continue;
    try {
      if (!Array.isArray(items)) throw new Error(`no list for #${id}`);
      render(container, items);
      dropFallback(id);
    } catch (err) {
      console.warn('Pills not drawn:', err.message);
      container.replaceChildren();
      showFallback(id);
    }
  }
}

// The GitHub counts and the language chart moved to the Projects section:
// js/modules/github-activity.js.
export function initSkills() {
  fetchPillTags().then(renderPillTags);
}
