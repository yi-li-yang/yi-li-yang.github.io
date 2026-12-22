# Notes for the next faculty application

> SOURCE — written after submission on 22 Dec 2026. Public: no address, phone, referee contact
> details or personal form answers. Those stay in the owner's private notes.

Imperial College London, Department of Earth Science and Engineering, Assistant Professor
(ref ENG04086). Submitted 22 Dec 2026 through Imperial's online form, at Assistant Professor grade.

## What carries over

- **Research plan** (`statements/research-plan.json`). The base for any faculty research
  statement in AI for Earth science. Shape: a vision paragraph; where the ideas come from
  (geology and petrophysics PhD, Faculty.ai, Woodwell); three themes, each written as state of
  the art in one sentence, what it does badly, what I will do; group and funding; milestones;
  the next ten years; fit with the department. Rewrite the last section and the department
  names for each post; the themes travel.
- **Teaching statement** (`statements/teaching.json`). Reuse the mentoring and course examples.
  Swap the module names for the new department's modules.
- **Equality, diversity and inclusion statement** (`statements/edi.json`). Mostly reusable as is;
  check the new institution's own EDI framing and name its schemes.
- **Four key papers** (`statements/key-papers.json`). Reusable while the publication list holds;
  each entry is at most 100 words.
- **CV.** Faculty posts get the full CV (biosketch, about 10 pages) with `cvExtras:
  mentee-details`, not the one-page CV.

## How it was tailored

- One source of facts (`data/*.json`); every statement paragraph carries `src` tokens and passes
  `npm run verify:app -- <slug> --strict`.
- Written with the write-like-myself skill, then a blind review by a separate agent playing a
  demanding head of department, then an independent read-only check of the form and all PDFs
  before submission.
- The owner's writing rules for this kind of text: plain sentences in normal word order, no
  inversions or strings of fragments, linked sentences; acknowledge existing work before saying
  what is new; no citations in a 3-page plan; no needless figures; every abbreviation spelled out
  at first use.

## Process lessons

- Ask referees weeks before the deadline, from the work email for work contacts. One referee
  should be the current employer, to cover the last three years.
- Build the PDFs from `main` after the final merge, and compare them with what is uploaded.
- Upload files with plain names (no spaces or special characters).
- Fill the whole form in one browser tab on one machine, and use the form's save option early;
  some forms ask for a privacy agreement before they will save.
- Boxes that duplicate an uploaded document get one line pointing to it. If the form has no grade
  field, state the grade in a free-text box.
- Fill optional fields that are plain facts too (LinkedIn was missed here at first).
