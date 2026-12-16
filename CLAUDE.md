# CLAUDE.md

Always-loaded context for Claude Code in the `yi-li-yang.github.io` repo.
**This supersedes the previous CLAUDE.md.(deleted)** See "What changed and why" at the bottom.
Reference docs: `docs/`. Executable stages: `tasks/`.

---

## What this project is

A **single-source-of-truth (SSOT)** system for one person's career materials.
One body of facts produces **two PDF CVs** and **this website**.
Owner: **Yili Yang, PhD** — AI Scientist, Geospatial & Remote Sensing.
Purpose: career **records**, **career exploration**, **visualisation**, **demonstration**

Today there are **two separate repos**:
- **this repo** — the website (vanilla static site) + a working stats pipeline,
- a **separate Overleaf-synced LaTeX repo** — `ONE-PAGE.tex`, `BIOSKETCH.tex`, their `.cls`, and `my_publication.bib`.

The goal is to bring the LaTeX into *this* repo (flat, no submodule) so both outputs
derive from one set of facts. The CV's numbers stop being hand-typed; logging happens once.

---

## ⚠️ Ground truth about the ACTUAL stack (read before doing anything)

The real, implemented site is **vanilla**:
- `index.html` at root is **DERIVED**: `scripts/render-site.js` renders it from `site/index.njk`
  (the file you edit) and `data/`, as the last step of `npm run build`. It carries, in plain HTML,
  what search engines and AI crawlers need without running JavaScript: the head tags, a
  schema.org ProfilePage/Person, the job title, logos, contact links, and a plain copy of each
  JS-drawn section (`data-fallback-for`, see `js/modules/fallback.js`). After editing the
  template, run `npm run build` (or `npm run site`) before you preview,
- `css/visual-preference/{fonts,tokens}.css` (Yili's visual system, copied
  at a stated version — never edit) + `css/variables.css` + `base.css` + `components.css`,
- ES modules: `js/main.js` → `js/modules/{nav,links,contact,stats,flagships,thoughts,skills,tools,publications,play}.js`,
  plus `card-row.js`, the sideways card row that `flagships`, `thoughts` and `publications` share,
  `flip.js`, which flips every number in the first time it scrolls into view,
  and `motion.js` with `motion-timeline.js`, which move each Featured image through a stack of
  still frames (a zoom, a dissolve),
- data fetched at runtime from `data/*.json`,
- design: Yili's visual system 1.0.0, lichen accent. `DESIGN.md` (root) is the system's record;
  `docs/DESIGN.md` says how the site applies it. Use the tokens (`var(--ink)`, `var(--space-4)`);
  never type a colour, size or font into the site's CSS or JS.

There is **no** Next.js, React, Tailwind, or map library in this repo, despite what the
old CLAUDE.md's "Project Scaffolding" section claimed. **Do not introduce them.** Treat
that prior section as aspirational fiction; this file replaces it. If a framework is ever
wanted, it's a separate explicit decision — never an incidental scaffolding step.

---

## The one idea

Facts flow one direction: `data → outputs`. Nothing flows back. Every output is derived;
no output contains a hand-typed fact (the CV's "20 journal papers" becomes a value read
from data, not a literal).

---

## Invariants — never violate

1. **One authoritative location per fact.** Nothing is typed in two places.
2. **Disjoint writers.** Script-written files are never hand-edited; human-written files are
   never script-written. No byte has two authors. (Your repo already half-does this:
   `data/stats.json` is script-written — `js`/agents must not hand-edit it.)
3. **Ingest is the only impure (networked) step; rendering is pure/offline.** Rendering must
   still work when a fetch fails.
4. **Outputs are 100% derived.** A hand-typed fact in an output is a bug.
5. **Ingest fails safe.** On fetch error, keep last-known-good; never write a zero/null over a
   good value. (`update-stats.js` already does this — preserve that behavior.)
6. **The LLM never writes to the data layer.** It selects/rephrases verified facts into a
   tailored output, or *proposes* a `.bib` entry for human acceptance. Never mints facts.

---

## Decisions already made — do not re-litigate

- **Node is the engine.** Do not add Python. Reuse/extend `scripts/update-stats.js`. For LaTeX
  templating use **Nunjucks** with LaTeX-safe delimiters. NOTE: the originally-planned
  `\VAR{}`/`\BLOCK{}` recipe is **Jinja2-only and does not work in Nunjucks** (Nunjucks cannot use
  `}` as a tag terminator). The implementation uses `<< >>` for variables and `<% %>` for blocks
  (see `scripts/render-cv.js`) — same intent, working tool. Do not revert to `\VAR{}`.
- **Flat single repo, NO git submodules.** The LaTeX folders become plain directories here.
- **Overleaf is unplugged from git** — an optional, unsynced scratchpad for eyeballing layout,
  not part of the pipeline.
- **Two LaTeX engines, and they are not interchangeable.** CI compiles the *canonical* PDFs with
  `latexmk` in a TeX Live container (`build-cv.yml` — XeLaTeX for the one-pager, pdfLaTeX + bibtex
  for the biosketch) and the *tailored* PDFs with **Tectonic** (`build.yml` in the private job-applications repo). Locally, Tectonic
  is the only engine: `npm run pdf -- <slug>` (`scripts/preview-pdf.js`). Two consequences worth
  remembering. First, a dev machine will not have `latexmk` or `pdflatex` — probe for `tectonic`
  before concluding there is no toolchain. Second, Tectonic is XeTeX-based, so compiling the
  biosketch locally emits missing-character warnings that CI's pdfLaTeX run does not; that is
  engine noise, not a regression. A local build is a PREVIEW — CI stays the only producer of a
  document of record (invariant 2). CI commits derived bytes (PDFs, `generated/`,
  `publications.json`, tailored documents) **only on main**; other branches build, verify and
  offer the PDFs as artifacts, so a pull request never conflicts with main over them.
- **Keep the `data/` directory and the existing JSON contract.** The site already reads it; do
  not relocate to `web/data/` or rename keys without updating `js/modules/*`.
- **Unpublished work is `@misc`, never `@article`.** `pubCounts()` in `scripts/lib/data.js` derives
  "Journal Papers" from `type === 'article'`, so an in-preparation manuscript typed as `@article`
  silently inflates a number printed on the CV — invariant 4 with extra steps. Use `@misc` with
  `howpublished = {In preparation for <journal>}` (or `{Submitted to <journal>}`) and an empty
  `year = {}`; the null year sorts the entry to the top of the website list as current work.
  Examples: `clelland2025machine`, `potter2026abzbam`, `yang2026circumpolarrts`. Promote it to
  `@article` with a real year on acceptance and every count moves on its own.
- **Adding a publication is one edit.** `cv/publications.bib` feeds the website, every derived
  count and the biosketch: `cv/biosketch/generated/nocite.tex` cites every entry, in the
  website's order (`sortPublications()` in `scripts/lib/data.js`: undated first, then newest).
  Never type a `\nocite` into `BIOSKETCH.tex`; `test/shells.test.js` fails if one appears.
- **Every other CV fact is one edit too.** Education, mentorship, talks, initiatives, the research
  scope and contact details live in `data/*.json`; both `.tex` shells hold layout and `\input`s
  only. A count is never typed beside its list: mentees, talks, funding and manuscript peer reviews are counted by
  `scripts/lib/derive.js`, and `data/service.json` keeps only numbers no list stands behind.

---

## Current vs. target layout

```
yi-li-yang.github.io/                 CURRENT (keep)
├── site/index.njk                    the page template (SOURCE) -> index.html (DERIVED, `npm run build`)
├── index.html  css/  js/modules/     vanilla site
├── robots.txt                        keeps crawlers off applications/, docs/, cv/, … (never data/ js/ css/ assets/)
├── data/ stats.json claude-skills.json livability-atlas.json previews.json steam.json  (script-written)
│         pill-tags.json show_repo.json flagships.json play.json  (hand-written)
│         education.json mentorship.json talks.json peer-reviews.json initiatives.json profile.json
│         experience.json awards.json service.json skills.json …  (hand-written CV facts)
│         publications.json site.json                            (script-written by `npm run build`)
├── scripts/lib/derive.js             every count that summarises a list (mentees, talks, funding, peer reviews)
├── assets/previews/                  (script-written) each opted-in repo's own preview image
├── assets/steam/                     (script-written) a small cover for each game the Play section shows
├── scripts/update-stats.js           working ingest (ORCID/GitHub/Scholar, fail-safe)
├── scripts/fetch-skills.js           ingest: skills in yi-li-yang/skills -> data/claude-skills.json (fail-safe)
├── scripts/fetch-atlas.js            ingest: the Livability Atlas's live data bundle -> data/livability-atlas.json (fail-safe)
├── scripts/fetch-previews.js         ingest: each `preview: true` repo's docs/preview.webp -> assets/previews/ + data/previews.json (fail-safe)
├── scripts/fetch-steam.js            ingest: the Steam library, as data/play.json chooses -> data/steam.json + assets/steam/ (fail-safe;
│                                     no game's own hours are written, only the library total)
├── scripts/capture-featured.js       by hand (`npm run capture:featured`): the frames of the Featured images' motion, from the two live apps
│                                     -> assets/showcase/{rts-zoom,atlas-presets}/ + assets/showcase/featured-record.json (script-written)
├── scripts/render-og-card.js         by hand (`npm run og-card`): the share card, site/og-card.njk + data/ -> assets/og-card.png
│                                     (script-written; test/og-card.test.js fails when it is older than its inputs)
├── test/                             `npm test` (node --test)
├── .github/workflows/update-stats.yml monthly cron
├── .github/workflows/update-previews.yml daily cron: previews, the skills list and Steam, then re-renders index.html;
│                                     commits on main only, starts no CV build
├── docs/  CLAUDE.md  README.md
│
│                                     TARGET ADDITIONS
├── cv/                               ② CV GENERATOR — the general CV only
│   ├── templates/*.njk               data → LaTeX (incl. coverletter.{tex,txt}.njk)
│   ├── onepage/  ONE-PAGE.tex  deedy-resume-openfont.cls  fonts/  generated/
│   ├── biosketch/ BIOSKETCH.tex  resume.cls  generated/
│   └── publications.bib              SSOT for publications
├── (applications/)                   ③ TAILORED — NOT here: private repo yi-li-yang/job-applications,
│                                     found through $APPLICATIONS_DIR; gitignored in this public repo
│   └── {drafting,submitted,closed}/<slug>/  job.md manifest.json letter.json statements/
├── build/<slug>/                     tailored compile context. gitignored, self-contained
│                                     (PDFs: run artifacts there; submitted ones as releases)
├── scripts/
│   ├── lib/  data.js  render.js  applications.js
│   ├── update-stats.js  bib-to-json.js  emit-metrics-tex.js  render-cv.js
│   └── tailor.js  verify-application.js  apps.js  app-status.js  fetch-pdfs.js
└── .github/workflows/  build-cv.yml  update-stats.yml  update-previews.yml
```

---

## Identifiers (already in `data/stats.json.profiles`)

ORCID `0000-0002-1791-3899` · GitHub `yi-li-yang` · Scholar `8I00DowAAAAJ` · LinkedIn `yiliyang`.
CI secrets already in use: `GH_PAT` (as `GH_USER_TOKEN`), `SERPAPI_KEY`, `STEAM_API_KEY`.
Steam account (in `data/play.json`): SteamID64 `76561198136434703`.

---

## Build stages (see tasks/)

The ingest arm ("fetch metrics") is **already done** — do not rebuild it.

**STATUS: Phases A, B, C, D are IMPLEMENTED.**

- **Phase A** ✅ — Overleaf LaTeX merged into `cv/` (flat, no submodule). `cv/onepage/`,
  `cv/biosketch/`, shared `cv/publications.bib`; biosketch bib path is `\bibliography{../publications}`.
- **Phase B** ✅ — `scripts/emit-metrics-tex.js` derives counts (by `.bib` entry type) + service/
  funding figures into `cv/**/generated/metrics.tex`; the `.tex` shells `\input` it. No hardcoded
  numbers remain. PDFs publish to `assets/cv.pdf` / `assets/biosketch.pdf` (hero links updated).
- **Phase C** ✅ — `scripts/bib-to-json.js` → `data/publications.json` (LaTeX-free, owner flagged
  per-author); `js/modules/publications.js` renders it on the site. Experience is single-sourced in
  `data/experience.json`, rendered by `scripts/render-cv.js` (Nunjucks, `<< >>`/`<% %>` tags) into
  `cv/**/generated/experience.tex`, which both shells `\input`. Shared keystone loader:
  `scripts/lib/data.js`. Build all: `npm run build`. CI: `.github/workflows/build-cv.yml`.
- **Phase D** ✅ — job applications. `applications/<status>/<slug>/{job.md,manifest.json,letter.json}` →
  tailored one-pager + cover letter (PDF **and** paste-ready `.txt`). The remaining hardcoded
  prose in `ONE-PAGE.tex` (skills, awards, collaborations) moved to `data/`, so every block is
  now both derived and tailorable; `data/taglines.json` is new. Every claim carries a `src`
  citation checked by `scripts/verify-application.js` — dangling token = build failure — which
  also prints a provenance report (each generated sentence beside its source), a smell test for
  unsourced numbers/proper nouns, and a **gap report** naming requirements the data cannot
  support. Front door: `/apply`. Commands: `npm run verify:app -- <slug>`, `npm run tailor --
  <slug>`. Applications moved to the private repo yi-li-yang/job-applications on 16 Dec 2026; its
  `build.yml` runs the `--strict` gate, compiles, and checks page limits. No PDF is committed.
  Reference: **`docs/APPLICATIONS.md`**.

**Ownership is declared in each file's first line, not in a list here.** Every file opens with
`SOURCE` (you own it — edit freely, by hand or by agent) or `DERIVED` (the build owns it — never
edit, by hand *or* by agent; the next build reverts you, and derived markers name the command that
regenerates them). `grep -rl DERIVED index.html data/ cv/ scripts/` enumerates the untouchable set (index.html
carries its marker on line 2, after the doctype).

A list in this file would rot the first time something moved; the marker travels with the file.

There is no longer a hand-authored island inside a script-written file: the old `static` block of
`data/stats.json` now lives in `data/service.json`, which you own outright. `stats.json` is 100%
machine-written, with no exception to remember.

Verification after any stage: the site still renders, both PDFs compile, and every shown fact
traces back to the data layer.

---

## What changed and why (vs. the previous CLAUDE.md)

- **Removed the Next.js/React/Tailwind "Project Scaffolding" section** — it described an app
  that doesn't exist and would mislead an agent into scaffolding the wrong stack.
- **Kept and elevated the Stats Pipeline docs** — they're accurate; that pipeline is the
  ingest arm of this SSOT design.
- **Added the SSOT architecture, invariants, and the LaTeX-merge plan** — the actual goal of
  unifying the CV and the website around one set of facts.
