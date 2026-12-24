# Facts to accept or refuse

> SOURCE — you own this file. Delete it once you have decided.

A blind review of the six applications of 24 December 2026 asked for things that `data/` does not
hold, or found it at fault. Each item stands alone, and the applications can be sent without any.

## 1. The blind test of a Claude skill

Faculty, the AI Security Institute and Mistral ask for work on evaluating language models. The
public skills repository holds some that `data/` does not mention:
[protocol](https://github.com/yi-li-yang/skills/blob/HEAD/dev/updated-domain-expert/evals/PROTOCOL.md),
[results](https://github.com/yi-li-yang/skills/blob/HEAD/dev/updated-domain-expert/evals/RESULTS.md),
6 October 2026. It put 24 questions on three topics to Claude alone, to Claude with web search and
to Claude with the skill. The protocol was fixed before the results, and the answers were judged
blind. The skill beat Claude alone (8.7 against 4.5 out of 10) and gave no gain over web search
(8.7 against 9.0). To accept, add this to `data/show_repo.json`:

```json
{
  "group": "Claude Code skills",
  "description": "The Claude Code skills I use, with a blind test of one of them: 24 questions, three conditions, and a protocol fixed before the results. The skill beat Claude alone and gave no gain over Claude with web search.",
  "url": "https://github.com/yi-li-yang/skills",
  "image": ""
}
```

Then put this first under `Open-source projects` in the three manifests:

```json
{
  "src": ["repo:skills"],
  "text": "Ran a blind test of a Claude skill on 24 questions, with the protocol fixed before the results; it gave no gain over plain web search"
}
```

## 2. The client of the Faculty placement

`exp:faculty.o1` says "a client project". The public video of the demo day (`talk:faculty-demo-day`)
is called "Demo Day XXI - Woodwell - Yili". If the client was Woodwell, the entry can name it and say
what was built.

## 3. Who wrote the thaw slump pipeline

`exp:woodwell.b1` says who led the work, not who wrote the code. GitHub counts 370 of the 454
commits in `whrc/RTSmapping_v2` under `yi-li-yang`. If the entry says so, an application can write
"built" where it now writes "led".

## 4. A plain line under the name

The reviewers read the taglines in `data/taglines.json` as lists of keywords, so these six CVs carry
none. Two that say one thing each:

- "Machine learning scientist who tests where models fail and builds the data that shows it"
- "Geologist with a PhD in petrophysics, working on machine learning for rare targets"

## 5. A fund named twice

The CVs print "Funding for Climate Solutions" on two lines running, because `fcs-2025` in
`data/awards.json` repeats the fund's name in `location`. Setting `location` to
"Woodwell Climate Research Center" removes the second one, on the general CV too.
