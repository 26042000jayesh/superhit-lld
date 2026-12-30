# Superhit LLD

**Learn low-level design by sitting inside the candidate's head.**

Most design guides show you the finished diagram. This one shows you minute 17, when the design is still half wrong, and how it gets fixed.

![A whiteboard filling up over the 45 minutes of a movie booking design](docs/board.gif)

*Movie booking, all 45 minutes of it, in under half a minute. Every problem has a board like this.*

## Try it

```bash
docker run -d --name lld \
  -p 127.0.0.1:4324:4324 \
  -v superhit-lld-progress:/app/data \
  26042000jayesh/superhit-lld
```

Or from the code, with Node 20 or newer and nothing to install:

```bash
git clone https://github.com/26042000jayesh/superhit-lld.git && cd superhit-lld
npm start
```

Then open **http://localhost:4324**. No account, no tracking, and it works offline.

## What's inside

| | You learn to | How much |
|---|---|---|
| **Topics** | Understand one idea, and choose well | 13 topics, in parts of 1 to 2 minutes |
| **Patterns** | Hear a problem and know which tool it needs | 12 patterns, 5 parts each |
| **Problems** | Take a design from a blank board to a finished one | 9 problems, 45 minutes each |

### Problems: watch a design go wrong, then right

![Minute 39 of the movie booking problem, with the candidate's notes beside the whiteboard](docs/problem.png)

- **You read the candidate's own notes:** what he thinks, what he says aloud, and what he forgets
- **The interviewer interrupts,** and you see what each question is really testing
- **The mistakes are left in.** 27 of them, each one fixed in front of you
- **A new requirement lands near the end,** to see whether the design bends or breaks
- **The same six steps every time,** so you can use them on a problem you've never seen

Food ordering, Splitwise, Order lifecycle, Movie booking, Hotel reservation, Flash sale stock, Ride sharing, Notifications and Wallet.

### Patterns: take the LLD local

![The 12 patterns drawn as stations on a train map](docs/patterns.png)

Twelve stations on three lines. Pick a problem, and see which patterns it calls at. Each one comes with the clue that gives it away, a switch to see life without it, working code, and the point where it stops being enough.

### Topics: small enough for a tea break

![A page about concurrency, with a highlighted sentence and two handwritten notes under it](docs/topic.png)

It's the Diwali sale, 20 brass diyas are left, and two people press "Buy" in the same moment. Every topic starts with something breaking, then fixes it. Asha, Rohan and rupees, not Foo, Bar and dollars.

## Make it yours

- **Highlight anything** and write under it: a question today, its answer next week. Matching numbers show which note belongs to which words
- **My notes** keeps everything you've written, with a link back to each page
- **My sheet** collects one rule from every part you finish, ready to print
- **The drawings get inked in** as you read. Finish a topic, and its drawing comes alive

## Tested, not just written

The SQL and the code on these pages were run on a real MySQL 8. Each finished design was then hit by crowds, repeated requests and sudden stops.

| What was tried | What happened |
|---|---|
| 50 people book the same seat at once | 1 gets it, 49 get a clear "taken" |
| ₹ split among friends 1,000 times, rounding each share | 696 bills don't add up. Done the app's way: none |
| Ship and cancel the same order together, 200 times | Exactly one wins, every time |
| A wallet transfer, stopped after each of its 7 steps | Nothing is ever left half done |

The scripts and their results are in [`checks/`](checks).

## What it isn't

It's for reading. It won't quiz, time or score you. The examples use MySQL, so other databases may behave differently.

---

<details>
<summary><b>Running it every day</b></summary>

<br>

From the project folder:

```bash
docker compose up -d --build     # start it, or update it after a change
docker compose down              # stop it. Your progress and notes stay
```

Use `docker compose` or the `docker run` command above, not both at once. They share the same port, and the same saved progress.

| Started with | Your progress and notes are in |
|---|---|
| Docker | The volume `superhit-lld-progress` |
| `npm start` | The folder `data/` |

**Back up the Docker volume into the folder:**

```bash
docker compose cp lld:/app/data/progress.json data/progress.json
docker compose cp lld:/app/data/notes.json data/notes.json
```

**Start again from nothing:** `docker compose down -v`. This deletes your progress and all your notes.

**It only answers on `localhost`.** It has no login, so don't put it on a public server.

</details>

<details>
<summary><b>Working on it</b></summary>

<br>

Plain Node on the server, plain JavaScript in the browser, and Markdown for the pages.

```bash
npm test           # checks the app
npm run check      # checks every page
```

| Folder | What's in it |
|---|---|
| `topics/` `patterns/` `problems/` | The pages |
| `boards/` | Each whiteboard: every word, box and line, and the minute it's written or crossed out |
| `drawings/` | The drawings |
| `app/` | The app |
| `checks/` | The MySQL tests and their results |

`curriculum.md` says what is taught, `tutor.md` says how a page is written, and `NOTES.md` says where the work stands.

**Publish a new version** for Intel and Apple computers, with a new number each time:

```bash
docker buildx create --name multi     # only once, ever
docker buildx build --builder multi --platform linux/amd64,linux/arm64 -t 26042000jayesh/superhit-lld:1.1.0 -t 26042000jayesh/superhit-lld:latest --push .
```

</details>
