// SOURCE — you own this file. Edit freely, by hand or by agent.
// js/modules/fill-tokens.js
//
// Numbers that another project owns are tokens in the data, such as {atlas.cells}, filled from
// data/livability-atlas.json (written by scripts/fetch-atlas.js). Pure, with no DOM, so the
// browser (flagships.js) and the static page (scripts/render-site.js) fill them the same way.

// Fills {source.key} tokens from `sources` (e.g. { atlas: {...} }). Returns null when a token
// has no number, so the caller can leave that line out.
export function fill(text, sources) {
  let missing = false;
  const out = String(text).replace(/\{(\w+)\.(\w+)\}/g, (_, source, key) => {
    const value = sources[source]?.[key];
    if (typeof value !== 'number') { missing = true; return ''; }
    return value.toLocaleString('en-GB');
  });
  return missing ? null : out;
}

// Body text reads fine without a missing number ("fetches public datasets"), so drop just the token.
export const fillLoose = (text, sources) => fill(text, sources) ?? String(text).replace(/\{\w+\.\w+\}\s?/g, '');
