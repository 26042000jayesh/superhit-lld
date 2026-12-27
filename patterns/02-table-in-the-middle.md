---
type: pattern
id: P2
title: Table in the middle
hear: Each has many of the other
topics: [2]
date: 2026-12-27
---

# P2. Table in the middle

## The clue: Listen for "many", twice

> "A student joins ==many== batches, and a batch has ==many== students."

Say it in both directions. If you hear **many** both times, neither side can hold the link. A student row can't list its batches, and a batch row can't list its students. The link is a thing of its own, and it needs its own row.

Then listen for facts about the *pair*. "He pays a lower fee in this batch." That isn't about him, and it isn't about the batch.

<!-- shapes -->
| Where | Many and many | A fact about the pair |
|---|---|---|
| Coaching class | Students and batches | The fee he agreed to |
| Order | Orders and dishes | How many, and the price |
| Film | Actors and films | The role |
| Clinic | Doctors and clinics | Which days |
| Shared trip | People and expenses | Each person's share |
| Looks the same, but isn't | A batch and its teacher | Only one teacher. A column is enough, until it's two |

**Rule:** Say it both ways. "Many" twice means a table for the pair.

## The switch: 50 students join one batch

The batch keeps its students in one JSON list. 50 students join in the same minute.

<!-- switch -->
| Switch | Students in the batch | What happened |
|---|---|---|
| Without | 2 | students kept, of 50. All 50 were told "you're in" |
| With a row each | 50 | students, in every run |

Each request read the list, added one name, and wrote the *whole list* back. So each one erased the others.

| They try | What goes wrong | Why |
|---|---|---|
| A list in one column, `'4,17,42'` | 1 or 2 of 50 kept | Everyone rewrites one value |
| The same list, on the student | "Who is in batch 7?" reads every student | The database can't see inside |
| Columns `batch_1`, `batch_2`, `batch_3` | The fourth batch | And each search has to look in all three |
| A list on *both* sides | They disagree one day | One fact, two homes |

With a row for each pair, 50 inserts touch 50 different rows. Nobody waits, and nobody is erased. Both ids can have a foreign key, so a student who doesn't exist can't join.

**Rule:** A list in a column has one owner at a time. Rows don't wait for each other.

## The recipe: The pair as the key, and an index the other way

**The promise:** At most one row for each student and batch, and never more rows than seats.

```sql
CREATE TABLE memberships (
  student_id BIGINT NOT NULL,
  batch_id   BIGINT NOT NULL,
  fee        INT NOT NULL,                       -- agreed for this pair, in paise
  joined_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, batch_id),
  KEY other_way (batch_id, student_id),
  FOREIGN KEY (student_id) REFERENCES students(id),
  FOREIGN KEY (batch_id)   REFERENCES batches(id)
);
```

```js
async function join(studentId, batchId, fee) {
  return tx(async (c) => {                       // one transaction
    const [[b]] = await c.query(
      'SELECT seats, joined FROM batches WHERE id = ? FOR UPDATE', [batchId]);
    if (!b) return { code: 404 };
    const [[there]] = await c.query(
      'SELECT 1 FROM memberships WHERE student_id = ? AND batch_id = ?',
      [studentId, batchId]);
    if (there) return { code: 200 };             // already in: fine
    if (b.joined >= b.seats) return { code: 409, error: 'batch_full' };
    await c.query(
      'INSERT INTO memberships (student_id, batch_id, fee) VALUES (?, ?, ?)',
      [studentId, batchId, fee]);
    await c.query('UPDATE batches SET joined = joined + 1 WHERE id = ?', [batchId]);
    return { code: 201 };
  });
}
```

**Why two indexes?** MySQL stores the table *in the order of its primary key*. So one student's batches lie together: 4 entries. A batch's students are spread everywhere: 6 lakh entries, 64 ms. With the second index, 285 entries and 0.5 ms. For the primary key, take the question you ask most.

**Why lock the batch?** Because of the seats. Counting the rows first let **45** students into 30 seats, since they all counted before anyone had saved. The batch's row is the door they queue at. If there's no limit, drop the lock, and just insert.

**Why is the next read a plain `SELECT`?** The lock came first, so it already sees everyone who joined before. I first wrote `FOR SHARE`. But you can't lock a row that isn't there, so MySQL locked the *gap*, and joins to **different** batches deadlocked. With 200 batches, 7 joins a second were left.

**If it stops halfway:** It's one transaction. I cut the connection after each step, and nothing was left behind. If only the reply is lost, he asks again, and gets `200`.

**Rule:** The pair is the key, and you need an index in each direction that you ask.

## Hard cases: Leaves and comes back, and sums that double

**He leaves in March, and joins again in July.** The pair happens twice, so it can't be the key any more. Each *stay* becomes a row:

```sql
CREATE TABLE stays (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  batch_id   BIGINT NOT NULL,
  joined_on  DATE NOT NULL,
  left_on    DATE,
  active     TINYINT DEFAULT 1,                  -- NULL once he has left
  UNIQUE (student_id, batch_id, active)
);
```

He can't be in twice *now* (1062), and any number of old stays can remain. "Who was in the batch on 10 May?" has an answer: joined on or before, and not yet left. It said no for him in May, and yes in August.

**When he leaves, his seat must come back, once.** In one transaction, set `left_on` and `active = NULL` with `WHERE … AND active = 1`, and lower `joined` only if that changed 1 row. Otherwise two taps on "Leave" free two seats.

Ask early: "do we need to know the past?" Added later, the past is already gone.

**Sums that double.** A student is in 3 batches at ₹1,000, and has made 2 payments, ₹2,000 in all. Join him to both tables, and add up:

| | Fees | Paid |
|---|---|---|
| Both joined in one query | **₹6,000** | **₹6,000** |
| Each added up on its own | ₹3,000 | ₹2,000 |

3 batches × 2 payments makes 6 rows, so every fee counts twice, and every payment three times. No error, and the numbers look possible. Whenever you join *two* "many" tables to one parent, add each one up first, in its own subquery.

**A batch is deleted.** Don't let its memberships vanish with it, because the fees were real. Mark it as closed.

**Rule:** If the pair can happen again, give it an id and dates. And never add up across two "many" joins.

## The choice: Defend it, and the questions that follow

"Students join batches. Where do you store who is in which?"

| | |
|---|---|
| What I chose | A row for each pair, with the fee on it. The pair is the key, and there's an index the other way |
| Which step fails without it | Two students read the same list, each adds one name, and the second save erases the first |
| What it costs | One more table, one more join, and a second index to update |
| Its limit | One batch takes about 900 joins a second on 2 CPUs, because each waits for the one before. Spread over 200 batches: about 3,000 |
| What would change my mind | If a short list is only shown, never searched, and one person edits it. Then JSON is fine |

| The question | The answer |
|---|---|
| Should it have its own id? | Only if the pair can repeat, or other tables point to it. Otherwise an id is one more index for nothing |
| What do I call it? | What people call it: membership, booking, enrolment. If only `students_batches` fits, there may be a fact you haven't found |
| A batch has a lakh of students | Fine for storing. Page through them with a [cursor](11-cursor-pages.md), and keep a count on the batch |
| Three things meet: teacher, batch and room | One row with three ids, *if* they're decided together. If not, two tables |
| How do I load 20 batches with their students? | One query with `batch_id IN (…)`, and group in the code. Not one query for each batch |

**Don't use it** when one side has only one. Then a column does it.

Next station: the fee on this row must not change later. That's a [Snapshot](04-snapshot.md).

**Rule:** The link is a thing. Give it a row, a name, and its own facts.
