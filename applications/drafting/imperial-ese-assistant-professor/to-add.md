# Facts to add before this application builds

> SOURCE — you own this file. Delete it once everything below is in the data layer.

The pipeline never writes to `data/**` or `cv/publications.bib` (invariant 6), so these facts
are proposed here for you to accept. They were found in your own Drive; each one names its
source. Until step 1 is done, `npm run verify:app -- imperial-ese-assistant-professor` fails on
the two `teach:` tokens in `statements/teaching.json`, and CI stays red on purpose.

## 1. Create `data/teaching.json` (teaching, for the CV's Teaching section and the statement)

Imperial's guidance asks for teaching with dates, class size and level. Fill in `students`
(a number) for each entry; an entry without it prints without a class size.

```json
{
  "_edit": "SOURCE — you own this file. Edit freely, by hand or by agent.",
  "_comment": [
    "Teaching you have done, one entry per course. Rendered into the biosketch's Teaching",
    "section and citable from an application as `teach:<id>`."
  ],
  "entries": [
    {
      "id": "woodwell-ml-workshops",
      "role": "Lead instructor",
      "course": "Machine learning workshop series (image processing to time-series forecasting)",
      "institution": "Woodwell Climate Research Center",
      "level": "Researchers and staff",
      "students": null,
      "dates": "2022, 2023"
    },
    {
      "id": "edinburgh-cyprus-2019",
      "role": "Demonstrator",
      "course": "Compulsory two-week undergraduate field course, Cyprus",
      "institution": "School of GeoSciences, University of Edinburgh",
      "level": "Undergraduate (Geology BSc; Geology and Physical Geography BSc)",
      "students": null,
      "dates": "Apr 2019"
    },
    {
      "id": "iccr-microct-2017",
      "role": "Instructor",
      "course": "Short course: Advanced X-ray micro-CT image processing using Python (scikit-image)",
      "institution": "International Centre for Carbonate Reservoirs, for Petrobras staff, Rio de Janeiro",
      "level": "Professional training",
      "students": null,
      "dates": "2017"
    }
  ]
}
```

Sources:

- `edinburgh-cyprus-2019`: School of GeoSciences letter of 27 Feb 2019 in your Drive
  ("YYang s1367222.pdf"), which names the course, the dates 6 to 20 April 2019 and the two
  degree programmes.
- `iccr-microct-2017`: the Drive sheets "Short Courses Rio 2017" and "III Workshop_ICCR2_short
  courses&PetrobrasFocalPonts", which list you as instructor, and "introduction.docx" (the
  lecture, guided practical and handout).
- `woodwell-ml-workshops`: the same facts as `exp:woodwell.b11`, repeated here because the CV's
  Teaching section must list it with a class size.

## 2. Say your role on Funding for Climate Solutions (`data/awards.json`)

`fcs-2025` has no `role`, so no statement calls you its principal investigator. Imperial asks
the CV to list each grant with your role. If you were PI, add `"role": "Principal Investigator"`
to that award; the research plan can then say so.

## 3. Missing DOIs in `cv/publications.bib`

Two key papers print without a DOI. Both were read from the publishers' pages on 16 Dec 2026:

- `yang2026keeping`: `doi={10.1016/j.jag.2026.105187}`
- `potter2026burned`: `doi={10.1080/01431161.2026.2639127}`
