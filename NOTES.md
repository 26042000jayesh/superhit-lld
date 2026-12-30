# Working notes

Where the work stands, for whoever continues it. What the app is and how to run it: [`README.md`](README.md).

**Goal:** take any problem from start to finish in 45 minutes.

## Status

| Part | Status |
|---|---|
| **1. Topics** | **All 13 written.** He approved the notebook, the format and Concurrency. All 13 were reviewed and corrected on 27 Dec. His own read of the other 12 is parked |
| **2. Patterns** | **All 12 written.** He approved the look, the depth and Unique rule decides. The other 11 wait for his read |
| **3. Problems** | **All 9 written, 27 Dec.** The model is locked. His own read is next |
| **Highlights and notes** | **Added 30 Dec.** One colour, by his choice. Saved in `notes.json`, next to `progress.json` |

## How the app works

- **Home** shows one next step with its time, and never a backlog
- **A part** is 1 to 2 minutes. "Got it" saves your place and adds the part's rule to your sheet
- **Covered** means read, not tested. Each topic has one interview question, from "Answer aloud" in the curriculum
- **The drawing** on Home gets inked in as you finish parts. At the end of a topic it comes alive, petals fall, and the page is stamped with the date
- **Patterns** is a printed-cloth section with its own colours: indigo, pink and green, one for each line. Each part you finish presses one block print on the edge of the page
- **Problems** is on squared paper. The last page plays all 45 minutes in about 20 seconds. Each problem has its own colours
- **Start a new problem** (on the Problems page) puts the six questions beside all nine answers, with 18 unsolved problems to try
- **A highlight** looks for its own words when a page is edited. If they're gone, it moves to the end of that page
- **Clapping** is off until you turn it on at the end of a topic
- **Just the rules** shows a topic in a minute
- **The Docker image holds only what the app reads** (`.dockerignore`). A new page needs a new build

**Not in the app:** timed rounds, scores, recall cards, or answering an interviewer. Practice is parked: for now, problems are for reading.

## Next steps

1. **Parked by Jayesh:** which topic feels weakest. He'll come back to it, so don't ask again before then
2. He reads the problems. Refine what he points at, in all nine if it's about the model
3. **Parked by him:** practising a problem himself, with a clock and a checklist

**To continue in a new chat:** "Read NOTES.md, curriculum.md and tutor.md, then `next`."

## Good to know

- **Still open:** nothing was compared with the official docs, and no NoSQL database was tested. Topic 9 says so, and leaves the DynamoDB correction out
- **How he likes it:** short, bullets and tables, simple, nothing fancy
- **Examples stay generic:** no employer details
- **`checks/page_sql.py`** runs every SQL statement on the pages
- **`docs/`** holds the pictures in the README. Take them again when the look changes
- **`reference/`** has the first plan, the original syllabus, the Redis tutor, and parked files. Older than the files above: they win
