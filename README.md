# Superhit LLD: start here

Jayesh's LLD notebook: a personal reading app for low-level design. The goal: take any problem from start to finish in 45 minutes.

```bash
npm start      # http://localhost:4324
```

Nothing to install, and it works offline. It needs Node 20 or newer.

## Three parts, built one at a time

| Part | You read it to learn | Status |
|---|---|---|
| **1. Topics** | One concept, and how to choose | **All 13 written.** He approved the notebook, the format and Concurrency. All 13 were reviewed and corrected on 27 Dec. His own read of the other 12 is parked |
| **2. Patterns** | Hearing a problem, and knowing which tool it needs | **All 12 written.** He approved the look, the depth and Unique rule decides. The other 11 wait for his read |
| **3. Problems** | A whole interview, read from the candidate's side, with the whiteboard at every minute | **All 9 written, 27 Dec.** The model is locked. His own read is next |

## How the app works

- **Home** shows one next step with its time, and never a backlog
- **A part** is 1 to 2 minutes. "Got it" saves your place and adds the part's rule to your sheet
- **My sheet** collects those rules in interview order, on a page you can print
- **Covered** means read, not tested. Each topic has one interview question, from "Answer aloud" in the curriculum
- **The drawing** on Home gets inked in as you finish parts. At the end of a topic it comes alive, petals fall, and the page is stamped with the date
- **Patterns** is a printed-cloth section with its own colours: indigo, pink and green, one for each line. **The LLD local** is a train map of the 12, and each problem is a ride through some of them. Each part you finish presses one block print on the edge of the page
- **Problems** is on squared paper. The notes are the candidate's: what he thinks, says and gets wrong. The interviewer's questions appear in between. The board beside them shows what's written at that minute. The last page plays all 45 minutes in about 20 seconds. Each problem has its own colours
- **Start a new problem** (on the Problems page) puts the six questions beside all nine answers, with 18 unsolved problems to try
- **Clapping** is off until you turn it on at the end of a topic
- **Just the rules** shows a topic in a minute

**Not in the app:** timed rounds, scores, recall cards, or answering an interviewer. Practice is parked: for now, problems are for reading.

## Next steps

1. **Parked by Jayesh:** which topic feels weakest. He'll come back to it, so don't ask again before then
2. He reads the problems. Refine what he points at, in all nine if it's about the model
3. **Parked by him:** practising a problem himself, with a clock and a checklist

**To continue in a new chat:** "Read README.md, curriculum.md and tutor.md, then `next`."

## Where things are

| File | What it is |
|---|---|
| `curriculum.md` | What to teach, with a plan for each topic |
| `tutor.md` | How to write and check a page |
| `drawings/` | One living drawing per topic. For each pattern, a block print and a switch scene |
| `topics/` `patterns/` `problems/` | The pages. |
| `boards/` | The whiteboard of each problem: every word, box and line, and the minute it's written, crossed out or wiped |
| `app/` | The app. `npm test` checks it, `npm run check` checks the pages |
| `data/progress.json` | Which parts you've finished, and so what's on your sheet. Not in git, so back it up if it matters |
| `checks/` | The MySQL test scripts, their output, and the fact check. `page_sql.py` runs every SQL statement on the pages |
| `reference/` | The first plan, the original syllabus, the Redis tutor, and parked files. Older than the files above: they win |

## Good to know

- **Still open:** nothing was compared with the official docs, and no NoSQL database was tested. Topic 9 says so, and leaves the DynamoDB correction out
- **How he likes it:** short, bullets and tables, simple, nothing fancy
- **Examples stay generic:** no employer details
