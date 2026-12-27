---
type: pattern
id: P6
title: Unique rule decides
hear: Only one may have this exact thing
topics: [5, 11]
date: 2026-12-27
---

# P6. Unique rule decides

## The clue: Listen for "only one"

> "==Only one== family can book the hall ==for a date==."

**Only one** means one winner, and everyone else must hear no. **For a date** names the exact thing they're fighting over: *this hall on this date*.

That's the pattern. Find the columns that name the exact thing, and tell the database they may never repeat. The words change, but the shape stays:

<!-- shapes -->
| Where | Who wants what | Never repeats |
|---|---|---|
| Wedding hall | Two families, one date | `(hall, date)` |
| Cinema | Two people, one seat in one show | `(show, seat)` |
| Sign up | Two people, one username | `(username)` |
| Course | One student, who clicked twice | `(student, course)` |
| Payment | Two taps, one payment | `(request key)` |
| Looks the same, but isn't | 100 equal lunch slots. Nobody wants a special one | Count them instead |

The last one is the trap. If any of them will do, there's nothing exact to name. Use a count with a condition, as in [Concurrency](../topics/11-concurrency.md).

**Rule:** If only one may have it, name the columns that make it that exact thing.

## The switch: The same second, twice

50 families tap "Book" for one hall on 5 December. First without the rule, then with it.

<!-- switch -->
| Switch | Bookings | What happened |
|---|---|---|
| Without | 28 | bookings for one date. Other runs gave anything from 5 to all 50 |
| With the rule | 1 | booking, in every run. 49 families hear "taken" |

Without it, the code looks, and then inserts:

<!-- moments -->
| Kabir's family | Meera's family | In the table |
|---|---|---|
| Is it free? **Yes** | | Nothing |
| | Is it free? **Yes** | Nothing |
| Insert | | Kabir |
| | Insert | Kabir **and Meera** |

"Then use a transaction, or a lock." Most people say this next. I tried each, with the same 50 families and no unique rule:

| They try | Bookings | Why |
|---|---|---|
| A transaction | 4 to 50 | A plain `SELECT` reads a snapshot. It doesn't wait for Kabir, and can't see his uncommitted row |
| `SELECT … FOR UPDATE` | 1, and **49 deadlocks** | There's no row to lock yet, so MySQL locks the *gap* where it would go. Many can hold the same gap. Then each one's insert waits for the others |
| `SERIALIZABLE` | 1, and **49 deadlocks** | Every `SELECT` now takes a lock like that |
| `FOR UPDATE`, on `READ COMMITTED` | 36 to 50 | This level doesn't lock gaps, so nothing is locked at all |

So you can lock a row that exists, but not one that doesn't. The rule doesn't have this problem, because it acts at the insert.

**Rule:** You can't lock a row that isn't there yet. Let the insert decide.

## The recipe: Table, code and reply

**The promise:** For one hall and one date, at most one active booking, however many servers are asking.

```sql
CREATE TABLE bookings (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  hall_id    BIGINT NOT NULL,
  booked_for DATE NOT NULL,
  family_id  BIGINT NOT NULL,
  active     TINYINT DEFAULT 1,          -- NULL once cancelled
  UNIQUE KEY one_family_per_date (hall_id, booked_for, active)
);
```

**What happens inside.** A unique rule is an index, which is a sorted tree. So every insert for this hall and date arrives at the *same entry*. Kabir's insert writes it and locks it. Meera's finds it and waits. If he commits, she gets error 1062. If he rolls back, she gets the date. Looking and writing are one step.

```js
async function book(req, res) {
  const { hallId, date } = req.body;
  try {
    const [row] = await db.query(
      'INSERT INTO bookings (hall_id, booked_for, family_id) VALUES (?, ?, ?)',
      [hallId, date, req.user.id]);
    return res.status(201).json({ id: row.insertId, hallId, date });
  } catch (err) {
    const taken = err.code === 'ER_DUP_ENTRY'
      && err.message.includes('one_family_per_date');
    if (!taken) throw err;
    const [[b]] = await db.query(
      `SELECT id, family_id FROM bookings
       WHERE hall_id = ? AND booked_for = ? AND active = 1`, [hallId, date]);
    if (b?.family_id === req.user.id)          // her own, asked twice
      return res.status(200).json({ id: b.id, hallId, date });
    return res.status(409).json({
      error: 'date_taken', message: 'Someone just booked that date.' });
  }
}
```

**Look at the rule's name.** A table can have two unique rules, and only this one means "taken".

**Keep the transaction short, and roll back after 1062.** She waits as long as he stays open: 2 seconds in my test. And after her error she still holds a lock on his entry until her own transaction ends. In that time, he couldn't even cancel.

**Two shortcuts to avoid:**
- `INSERT IGNORE` hides *every* problem. It saved 31 February as `0000-00-00`
- `ON DUPLICATE KEY UPDATE` changes the winner's row. It gave the date to the second family

**If it stops halfway:** One `INSERT` is saved whole, or not at all. But the *reply* can be lost. She asks again, and the date is taken, by *her*. So the code looks at who has it.

**Rule:** Insert first, catch the named error, and turn it into a 409.

## Hard cases: Cancelled, three days, and two at once

**She cancels, and someone else wants the date.** The old row still holds it, and you need it for the history. Set `active` to `NULL`. To an index, `NULL` never equals `NULL`, so any number of cancelled rows can stay next to one active booking. PostgreSQL says it more directly: a unique index with `WHERE status = 'active'`.

**The wedding takes three days.** It's tempting to save `from_day` and `to_day`. But an index finds *equal* values, not overlaps. With 5 to 7 December booked, MySQL accepted 6 to 8. So save **one row for each day**. (PostgreSQL can refuse overlaps itself, with an exclusion constraint. I tested that too.)

**All three days, or none.** One insert is one unit:

```sql
INSERT INTO bookings (hall_id, booked_for, family_id)
VALUES (9, '2026-12-05', 42), (9, '2026-12-06', 42), (9, '2026-12-07', 42);
```

When the third day was taken, none of the three was saved.

**Two families want the same three days.** One inserts 5, 6, 7. The other inserts 7, 6, 5. Each holds a day the other is waiting for, which is a deadlock: 99 or 100 times in 100 tries. Sorted by date, both queue at the 5th, and it fell to 0 to 2. Not always zero, so sort, *and* try again on error 1213.

**Rule:** One row for each thing that's taken, saved together, in sorted order.

## The choice: Defend it, and the questions that follow

"How do you stop two families from getting one date?"

| | |
|---|---|
| What I chose | A unique rule on the hall and the date. The insert decides |
| Which step fails without it | Both read "free" before either has committed, so both insert |
| What it costs | One more index to update, one row for each day, and losers who wait for the winner to commit |
| Its limit | No row that everyone needs. Different dates: about 8,000 a second on 2 CPUs. One taken date: about 4,300 refusals |
| What would change my mind | If any hall would do. Then I'd count what's left |

What usually comes next:

| The question | The answer |
|---|---|
| Why not lock the hall's row? | It works, because that row exists. But families who want *different* dates also wait. 50 of them took 1.4 s, against 0.3 s |
| Why not a Redis lock? | It has a time limit. If the work takes longer, two people hold it. It can reduce the crowd, but the rule must still be there |
| We run ten app servers | Nothing changes. The rule is in the database, not in the servers |
| We split the database | A unique rule only sees its own shard. So split by `hall_id`, and each hall's dates stay together. Split by family, and no shard sees them all. MySQL won't even accept the rule on a table partitioned that way (error 1503) |
| Two services sell the hall | One must own the dates, and the other asks it. No rule covers two databases |
| Why do booking ids jump? | A refused insert still uses up an id. After 49 of them, the next booking was number 51. It's harmless |

**Don't use it** when two people edit the *same* record. Nothing is being taken there, so use a [Version check](08-version-check.md).

If the family must pay first, the date has to wait for them. That's the next station: [Hold and expire](07-hold-and-expire.md).

**Rule:** Put the rule where the thing is owned, and split the data so that it stays in one place.
