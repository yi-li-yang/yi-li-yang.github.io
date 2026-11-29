// SOURCE — you own this file. Edit freely, by hand or by agent.
// js/modules/facts.js
//
// The site's view of the CV facts: data/site.json, which `npm run build` derives from the same
// data files that both PDFs read (scripts/build-site-json.js). One fetch, shared by every
// module that asks. It resolves to null when the file is missing or broken, so each caller
// can leave its part empty and the rest of the page still renders.
//
// The hero job title and the two logo walls are no longer drawn here: scripts/render-site.js
// writes them into index.html at build time, so crawlers read them without JavaScript.

let pending = null;

export function loadSiteFacts() {
  pending ??= fetch('data/site.json')
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null);
  return pending;
}
