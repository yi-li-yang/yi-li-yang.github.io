// SOURCE — you own this file. Edit freely, by hand or by agent.
// js/modules/fallback.js
//
// index.html carries a plain copy of each JS-drawn section, written at build time by
// scripts/render-site.js, directly after the container the module fills:
//
//   <div id="publications-grid"></div>
//   <div data-fallback-for="publications-grid">…every paper as plain HTML…</div>
//
// Crawlers that run no JavaScript read the copy. With JavaScript on, css/base.css hides it from
// the first paint (`.js [data-fallback-for]`), and the container stays :empty, so its load
// placeholder (css/components.css) keeps the page from jumping. Then the module calls one of:

const fallbackFor = (id) => document.querySelector(`[data-fallback-for="${id}"]`);

// The section rendered: the copy has done its job, so it leaves the page.
export function dropFallback(id) {
  fallbackFor(id)?.remove();
}

// The section could not render (a fetch or the render failed): show the copy in its place, and
// hide the empty container, whose load placeholder would otherwise hold a blank space above it.
export function showFallback(id) {
  const copy = fallbackFor(id);
  if (!copy) return;
  copy.classList.add('is-shown');
  const container = document.getElementById(id);
  if (container) container.hidden = true;
}
