# APPLICATIONS — job-tailored CVs and cover letters

Phase D of the SSOT pipeline. A job posting goes in; a tailored one-pager and a cover letter
come out, both assembled **only** from facts already in the data layer.

## Where the PDFs live

The sources of each application are committed under `applications/`; its PDFs are not, so the
repository does not grow with every rebuild. `tailor-cv.yml` builds the PDFs and keeps them as a
run artifact. When an application is submitted, a tag (`submitted/<slug>-YYYYMMDD`) makes CI build
it once more and attach the PDFs to a GitHub release: that release is the record of what was sent.

```text
applications/<status>/<slug>/          status is the DIRECTORY
  job.md         pasted posting, verbatim          (evidence; never edited to match the CV)
  manifest.json  CV tailoring: selection + cited rephrasings
  letter.json    cover letter: paragraphs, each cited
        │
        ├─ npm run verify:app -- <slug>    firewall + provenance + gap report
        └─ npm run tailor     -- <slug>    verifies, THEN renders
                 │
                 build/<slug>/       self-contained compile context (gitignored)
                   cv.tex  letter.tex  letter.txt
                   *.tex partials      .cls + fonts/ (copied in)
                          │
                  push → tailor-cv.yml → compiles:
                          │
                 run artifact  (a tag submitted/<slug>-YYYYMMDD → a release with the PDFs)
```

## Lifecycle

An application's **status is the folder it sits in** — `drafting`, `submitted`, or `closed`.
The tree is the record; there is no index file that could disagree with it.

```bash
npm run apps                                   # see everything, grouped by status
npm run app:status -- <slug> submitted         # git mv between folders
```

No **command** ever takes a status. Everything resolves an application by **slug**
(`scripts/lib/applications.js`), so `npm run tailor -- <slug>` behaves identically wherever the
application sits.

**CI is the exception, and deliberately so.** A push that changes an application, the data
layer, the templates or the scripts rebuilds every `drafting/` application. `submitted/` and
`closed/` never rebuild automatically: their record is the release made when they were
submitted. A manual run (blank slug rebuilds every draft, an explicit slug reaches any
application in any status) covers anything else.

## The documents of record are releases

CI builds the PDFs; nothing commits them. A push gives a run artifact for review. When you
submit, tag the commit you built from:

```bash
git tag submitted/<slug>-$(date +%Y%m%d) && git push origin --tags
```

CI builds that application from that commit and attaches the PDFs to a release named after the
tag. Upload those files to the employer, so the release and what they received are the same
bytes. Then `npm run app:status -- <slug> submitted` moves the folder.

A rebuild is **not** reproducible — the citation counts in `data/stats.json` move underneath it,
and the CV's `Last Updated` stamp changes — which is why the release, not a later rebuild, is the
record. Releases do not expire; run artifacts do.

The intermediate LaTeX in `build/` stays out of git — it is a compile context, reproducible from
the manifest at any time.

---

## Why the citations exist

Invariant 6: the LLM never mints facts. It **selects and rephrases**; it is not an authority
for any fact. The failure mode this guards against is not a typo — it is a clean-sounding
fabricated achievement that reads too well to catch on a review pass.

So the design removes the opportunity rather than relying on vigilance:

- **Skills, publications, awards, collaborations and taglines are chosen by id.** Their wording
  lives in `data/` and is copied, never retyped. A tailored CV cannot misstate them.
  An award may put the end of its line (place, project) in words for this reader; its title,
  amount, year and role are still copied, and the text must say so when the amount is credits.
- **Experience bullets and letter paragraphs are the other prose**, and each must carry `src`
  naming what it came from. `scripts/verify-application.js` resolves every token and fails on a
  dangling one.
- **Unsourced sentences get a smell test.** Numbers and unknown proper nouns in a `src: ["none"]`
  sentence are flagged, because that is the shape an invented claim arrives in.

## Citation tokens

| Token | Resolves against |
|-------|------------------|
| `exp:<jobId>.<bulletId>` | `data/experience.json` — e.g. `exp:woodwell.b3` (biosketch), `exp:woodwell.o2` (one-pager) |
| `pub:<bibkey>` | `cv/publications.bib` — e.g. `pub:li2024segment` |
| `skill:<id>` | `data/skills.json` |
| `award:<id>` | `data/awards.json` |
| `collab:<id>` | `data/collaborations.json` |
| `tagline:<id>` | `data/taglines.json` |
| `edu:<degreeId>` | `data/education.json` — e.g. `edu:phd` |
| `talk:<entryId>` | `data/talks.json` — e.g. `talk:esri-uc` (all its years, roles and invited flags) |
| `mentor:<projectId>` | `data/mentorship.json` — a project and the people mentored on it |
| `init:<id>` | `data/initiatives.json` |
| `teach:<id>` | `data/teaching.json` — a course taught, with role, level, class size and dates (optional file; absent means no teaching entries) |
| `find:<id>` | `data/findings.json`: a result of one paper in `cv/publications.bib` (a precision, an experiment count), with where it was read. A statement cites the figure instead of holding the only copy |
| `flagship:<id>`, `flagship:<id>.<kicker>` | `data/flagships.json`: what the site says about a featured project, its summary or one panel of its story, e.g. `flagship:rts.engineering` |
| `repo:<name>` | `data/show_repo.json`: what the site says about a featured repository, by the last part of its address, e.g. `repo:interactive-sam2` |
| `profile.<key>` | `data/profile.json` — e.g. `profile.location` |
| `stats.<dotted.path>` | `data/stats.json` — machine-written ingest figures |
| `service.<key>` | `data/service.json` — NSF proposal reviews and proposals written: numbers no list stands behind |
| `derived.<key>` | counted from a list by `scripts/lib/derive.js`: `peerReviewCount` (manuscript reviews, from `data/peer-reviews.json`), `menteeCount`, `invitedTalksPanels`, `conferenceEvents` (event-years, not abstracts), `invitedCount`, `fundingTotal`, `fundingDisplay`, `fundingCash`, `fundingInKind`. `fundingTotal` counts credits as well as cash: a sentence that says "cash", or "as PI", cites `derived.fundingCash` or the award itself (`award:<id>` shows the amount, what it is held as and your role), never the total |
| `job:<field>` | `job.md` — naming the company or role you are applying to is not a claim about yourself |
| `none` | connective or motivational prose asserting no fact; triggers the smell test |

`service.menteesSupervised`, `service.invitedTalks`, `service.fundingAwarded` and
`service.proposalFunders` no longer exist. The first three are now `derived.*` counts; the last
was removed. Only the submitted Woodwell letter still cites them, and `submitted/` is a frozen
record that is not re-verified. The count of conference abstracts has no token of its own:
cite the abstracts themselves with `pub:<bibkey>`.

## `manifest.json`

```jsonc
{
  "meta": { "company": "...", "role": "...", "source": "...", "date": "YYYY-MM-DD", "note": "..." },

  "tagline": "applied-ai-research",          // id from data/taglines.json, or omit

  "skills": [                                 // per group, ordered lines of skill ids
    { "group": "domains",   "lines": [["machine-learning", "time-series-modelling"], ["..."]] },
    { "group": "tech-stack","lines": [["python", "pytorch"]] }
  ],

  "publications": ["li2024segment", "..."],   // bib keys; 3-5 fits the page
  "awards": [
    "fcs-2025",                               // id from data/awards.json
    { "id": "gcp-rts-2026", "text": "..." }   // the same, with the end of the line in your words
  ],
  "collaborations": { "industry": ["esri-woodwell"], "academic": ["uconn", "uiuc", "asu"] },

  "experience": [                             // prose, each bullet with its src
    {
      "role": "Data Scientist",
      "onepage": {
        "descript": "| Woodwell Climate Research Center",
        "location": ["Jan 2022 - Present | Falmouth, MA, USA"],
        "bullets": [
          { "src": ["exp:woodwell.b1"], "label": "Technical lead", "text": "..." }
        ]
      }
    }
  ]
}
```

Academic collaboration ids are given flat and chunked three per line. Tailored skill lines are
separated with `\\` rather than the canonical CV's mixed break/paragraph styles — more compact,
and fitting one page matters more on a variant.

## `letter.json`

There is no `sender` block. `scripts/tailor.js` builds the sender (name, email, phone, city) from
`data/profile.json`; a `sender` left in an older letter.json is ignored with a warning.

```jsonc
{
  "recipient": { "name": "", "title": "Hiring Team, ...", "company": "...", "address": "" },
  "date": "12 August 2026",
  "letter": {
    "salutation": "Dear Hiring Team,",
    "paragraphs": [
      { "src": ["exp:woodwell.b1", "exp:woodwell.b7"], "text": "..." },
      { "src": ["none"], "text": "closing pleasantries" }
    ],
    "closing": "Yours sincerely,"
  }
}
```

Renders to a LaTeX PDF **and** a plain-text twin. The `.txt` carries no provenance banner
because it gets pasted into application forms verbatim.

## The full academic CV: `"cv": "biosketch"`

A faculty post asks for a full CV, not a one-pager. Set `"cv": "biosketch"` in the manifest and
the application sends the canonical biosketch, rendered from the data on that commit and **never
tailored**: no selection fields are read, and the tailoring lives in the statements instead.
`tailor` copies `BIOSKETCH.tex`, `resume.cls` and the biosketch partials into
`build/<slug>/biosketch/`, and CI compiles them with XeLaTeX + bibtex exactly as `build-cv.yml`
compiles the site's copy. The default, `"cv": "onepage"`, is the tailored one-pager above.

A faculty CV also lists teaching with dates, level and class size. That comes from
`data/teaching.json`, which the biosketch prints as a Teaching section when it has entries:

```jsonc
{ "entries": [
  { "id": "field-course", "role": "Demonstrator", "course": "...", "institution": "...",
    "level": "Undergraduate", "students": 24, "dates": "Apr 2019" } ] }
```

## `statements/*.json`

Academic applications ask for documents a cover letter cannot be: a research plan, a teaching
statement, an equality, diversity and inclusion statement, key-paper summaries. Each one is a
file in the application's `statements/` folder, checked like a letter and rendered once:

```jsonc
{
  "title": "Research plan: the next 3 and 10 years",
  "pageLimit": 3,                       // asserted from the compile log in CI
  "sections": [
    { "heading": "Vision",              // optional
      "pub": "yang2023mappingb",         // optional: prints the full reference above the text
      "maxWords": 100,                   // optional: verify fails past it
      "paragraphs": [ { "src": ["exp:woodwell.b1"], "text": "...", "criterion": "optional note" } ] }
  ]
}
```

`tailor` writes `build/<slug>/<name>.tex` (XeLaTeX, Yili's visual system, A4) and a reviewer's copy
`statements/<name>.md` beside the JSON, with a table of which source each paragraph was built
from. CI builds `<name>.pdf` with the rest of the documents.

A fact the record lacks is never typed into a statement to make it build. Put it in a
`to-add.md` beside the manifest with its source, and let the owner add it to the data layer;
until then verify stays red on the unresolved token.

## What rephrasing means

Compress and reweight: drop detail, reorder for the audience, adopt the posting's vocabulary
where it honestly applies. It does **not** mean adding a result, a scale, or a metric the
source does not state.

```
source  exp:woodwell.b7  "Collaborated with UIUC in optimising the workflow of the Deep
                          Learning model inference in big geospatial data (Arctic-scale) in GCP."
tailored                 "Optimised deep-learning inference pipelines over very large
                          datasets on Google Cloud Platform"
```

Same claim, fewer words, no new facts. `verify:app` prints exactly this pairing for every
bullet so the comparison is mechanical.

## The gap report

The firewall says what you *may* claim. The gap report says what the posting wants that you
**cannot**. It scans only requirement-bearing sections of `job.md` (`## Required Qualifications`,
`## Responsibilities`, `## Who You Are`, `## Preferred`, `## About the role`, …), skips company
boilerplate (`## About <company>`, `## Benefits`, …), and reports a line only when essentially
none of its distinctive terms appear anywhere in the data layer.

Precision is deliberately favoured over recall: a report that flags nine things gets skimmed,
and the one requirement that genuinely cannot be met gets skimmed with it.

Gaps are **never** auto-filled. Address them openly in the letter, or don't apply.

> The gap report earns its keep in both directions. On its first run it reported that *Python*
> appeared nowhere in the data layer — not a gap in the applicant, a gap in the CV. The fix was
> to add it to `data/skills.json`, which is the honest response to a gap report: change the
> record when the record is wrong, never the claim.

## Commands

```bash
npm run apps                            # every application, status, and whether it has a PDF
npm run tailor     -- <slug>            # VERIFIES, then renders into build/<slug>/
npm run app:status -- <slug> submitted  # move between status folders
npm run verify:app -- <slug>            # the report on its own, without rendering
npm run verify:app -- <slug> --strict   # warnings become failures — what CI runs
```

To get the PDFs, push and download the run's artifact; for
the PDF of record, tag the submission (see above). For a layout check without that round trip,
`npm run pdf -- <slug>` compiles the same `.tex` locally with Tectonic, only into the gitignored
`build/<slug>/`.

Verification is folded into `tailor`, so the firewall cannot be skipped by forgetting a step —
only by choosing to (`--skip-verify`, which CI uses because it runs the strict check itself).

`/apply` (`.claude/skills/apply/`) drives the whole sequence interactively and stops for review.

## Rules

- `job.md` is never edited to agree with the CV.
- Never write to `data/**` or `cv/publications.bib` to make a claim true. A missing fact is
  reported to the owner, who decides whether to add it.
- Tailoring never runs unattended: the human accepts per item before a PDF exists.
- The biosketch is never re-selected or reworded. It is the complete academic record, not a
  pitch. The website CV is the general version; an application may add details to its own
  copy only through `manifest.cvExtras` (names in `CV_EXTRAS`, `scripts/lib/applications.js`),
  such as `"mentee-details"` for each mentee's role and where they went next. The facts stay
  in `data/**` once; an extra only switches on printing them.
