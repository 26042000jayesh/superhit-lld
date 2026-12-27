---
type: pattern
id: P1
title: Thing and occurrence
hear: The same thing happens many times
topics: [2]
date: 2026-12-27
---

# P1. Thing and occurrence

## The clue: Listen for "every"

> "Morning yoga runs ==every Sunday== at 7."

It's one word, "yoga", for two different things. There's the **class**: its name, its teacher, its price. And there's **this Sunday's session**: its date, who's coming, how many places are left.

Nobody books "yoga". They book *yoga on 3 January*. When you hear **every**, **each** or **again**, look for the thing, and for one time that it happens.

<!-- shapes -->
| Where | The thing | One occurrence |
|---|---|---|
| Yoga | Morning yoga | Sunday, 3 January |
| Cinema | The film | The 6:30 show in screen 2 |
| Train | The Island Express | Tomorrow's journey |
| Medicine | One tablet, twice a day | This morning's dose |
| Library | The book | The copy on the shelf |
| Looks the same, but isn't | A wedding | It happens once. One table is enough |

The library shows that it isn't only about time. The *title* is one thing, and each *copy* can be lent, lost or torn.

**Rule:** If it happens again, separate what it is from one time that it happens.

## The switch: 20 places on Sunday

The class has 20 places. 20 people book 3 January. Then someone opens 10 January.

<!-- switch -->
| Switch | Places left on 10 January | What happened |
|---|---|---|
| Without | 0 | places. The class has one number for all Sundays, so next week is "full" too |
| With sessions | 20 | places. Each Sunday has its own |

| They try | What goes wrong | Why |
|---|---|---|
| One row: "Yoga, Sunday, 20 places" | All Sundays share the places | It describes the *habit*, not a day |
| Copy the whole class for each week | A new name means changing 52 rows | The class's own facts now have 52 homes |
| Only a rule, "every Sunday", and work out the dates | Nothing to attach a booking to | A date you calculated isn't a row |
| Make rows for the next ten years | Thousands of rows that nobody booked | And each change of time must touch all of them |

So which column goes where? Ask one question about each: **"can it be different next Sunday?"** The name can't, so it belongs to the class. The places left can, so they belong to the session. The *usual* time belongs to the class, and the *actual* time to the session. They're two facts.

**Rule:** For each column, ask: "can this be different next time?" If yes, it belongs to the occurrence.

## The recipe: Two tables, and a job that's safe to repeat

**The promise:** Every booking points to one session, and a class has at most one session for each planned date.

```sql
CREATE TABLE classes (
  id      BIGINT AUTO_INCREMENT PRIMARY KEY,
  name    VARCHAR(80) NOT NULL,
  weekday TINYINT NOT NULL,                 -- 0 is Sunday
  starts  TIME NOT NULL,                    -- the usual time, on the wall
  places  INT NOT NULL
);

CREATE TABLE sessions (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  class_id    BIGINT NOT NULL,
  planned_for DATE NOT NULL,                -- which Sunday this is. Never changes
  starts_at   DATETIME NOT NULL,            -- when it really starts
  status      VARCHAR(10) NOT NULL DEFAULT 'open',
  places_left INT NOT NULL,
  UNIQUE (class_id, planned_for),
  FOREIGN KEY (class_id) REFERENCES classes(id)
);

CREATE TABLE bookings (
  session_id BIGINT NOT NULL,               -- the session, never the class
  user_id    BIGINT NOT NULL,
  PRIMARY KEY (session_id, user_id),
  FOREIGN KEY (session_id) REFERENCES sessions(id)
);
```

A job makes sessions a few weeks ahead. Every night it adds what's missing:

```js
async function planAhead(classId, from, weeks = 8) {
  const [[k]] = await db.query('SELECT * FROM classes WHERE id = ?', [classId]);
  const day = new Date(`${from}T00:00:00Z`);
  const skip = (k.weekday - day.getUTCDay() + 7) % 7;   // days to the first one
  day.setUTCDate(day.getUTCDate() + skip);
  const rows = Array.from({ length: weeks }, (_, i) => {
    const d = new Date(day); d.setUTCDate(d.getUTCDate() + 7 * i);
    const date = d.toISOString().slice(0, 10);
    return [classId, date, `${date} ${k.starts}`, k.places];
  });
  await db.query(
    `INSERT INTO sessions (class_id, planned_for, starts_at, places_left) VALUES ?
     ON DUPLICATE KEY UPDATE id = id`, [rows]);
}
```

**The unique rule makes the job safe.** I ran it five times at once, and got 8 sessions, not 40. A Sunday that was already full stayed full, because `id = id` changes nothing.

**Why `planned_for` *and* `starts_at`?** They're the same on the first day. The next part shows why you need both.

**If it stops halfway:** The job is one `INSERT`, so it adds all 8 or none, and it runs again tomorrow. A booking lowers `places_left` and adds its row in one transaction, so a place can't be lost between the two.

**Rule:** Make occurrences a few weeks ahead, with a unique rule, so that the job can run any number of times.

## Hard cases: "Every Sunday, except this one"

**17 January is a holiday.** The obvious thing is to delete that session. But at night the job runs, sees that 17 January is missing, and **makes it again**. I tried it: it was open the next morning. So don't delete it. Mark it `cancelled`. The row now says something: "we thought about this one, and the answer is no". The job leaves it alone.

**24 January moves to Saturday, 5 pm.** You change `starts_at`. If the unique rule were on `starts_at`, the job would find no session at Sunday 7 am, and add one. Two sessions for one week. With the rule on `planned_for`, it's still "the one for the 24th", just at another time. That's the reason for two columns: **one says which, and the other says when.**

**From February, the class starts at 7:30.** Change the class, and then the sessions that are still in the future. But 12 people have booked 7 February for 7:00. So change the empty ones, and *ask* about the ones with bookings. Past sessions stay as they were.

**A class in New York.** 7:00 on the wall was 12:00 in UTC on 7 March, and 11:00 a week later, because their clocks changed. India's don't. So once you leave India, add a `zone` to the class, and let a date library work out each session's real moment for its own date. If you save "12:00 UTC, every week", half the year is wrong.

**Only this one is different.** A guest teacher on 31 January, for ₹500. Give the session its own `teacher_id` and `price`, copied from the class when it's made. Then changing one is easy, and an old session still shows what it cost. That's a [Snapshot](04-snapshot.md).

**Rule:** Never delete an exception. Mark it, so that the job knows somebody decided.

## The choice: Defend it, and the questions that follow

"A class runs every Sunday. What are your tables?"

| | |
|---|---|
| What I chose | `classes` for what it is, `sessions` for each time it happens. Bookings point to the session |
| Which step fails without it | 20 people book 3 January, the one number goes to 0, and every other Sunday is full |
| What it costs | A second table, a job that makes rows ahead, and rules for changing future ones |
| Its limit | All bookings for one session wait at its row: about 1,200 a second in my test, on 2 CPUs. Far more than a yoga class needs |
| What would change my mind | If it happens once, or if nobody books or cancels a single one. Then a rule in the class is enough |

| The question | The answer |
|---|---|
| Someone wants to book six months ahead | Make that one session when they ask. The same unique rule keeps it single |
| How far ahead should the job go? | As far as people may book. The calendar can show later dates from the rule, in grey |
| Every second Tuesday, or the last Friday? | Store the rule as text in a known format (RRULE, as calendars use), and let a library list the dates. The tables stay the same |
| Where do the seats go? | If they're all alike, a count on the session. If each is special, a row for each, and a [Unique rule](06-unique-rule-decides.md) |
| Two people book the last place | `places_left = places_left - 1 WHERE places_left > 0`, on the session's row |

**Don't use it** for something that happens once.

This station joins two lines. From here, the Two people line begins: [Unique rule decides](06-unique-rule-decides.md).

**Rule:** People book an occurrence, never the thing.
