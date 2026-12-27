---
type: pattern
id: P7
title: Hold and expire
hear: They need a few minutes, and may never come back
topics: [12]
date: 2026-12-27
---

# P7. Hold and expire

## The clue: Listen for "while they"

> "The slot ==stays theirs for ten minutes== ==while they pay==."

A clinic has one slot at 10:30. Asha picks it and opens the payment page. **While they pay** says a person is slow, so it can't be one quick transaction. **For ten minutes** says that the promise must end, even if she never comes back.

Nobody will tell you that she left. A closed app sends nothing. So the promise has to carry its own end.

<!-- shapes -->
| Where | Who is slow | What is held |
|---|---|---|
| Clinic slot | A patient, paying | One slot |
| Hotel | A guest, filling a form | One room of a type |
| Auto ride | A driver, deciding | The offer, for 15 seconds |
| Festival sale | A buyer, at the till | Two of 100 sarees |
| Login code | Someone, reading an SMS | The code, for 5 minutes |
| Looks the same, but isn't | A server, saving two rows | A transaction. It's over in milliseconds |

**Rule:** If someone slow has to finish, give them a promise with an end time.

## The switch: She picks the slot and closes the app

Asha picks 10:30 and leaves. Over the next hour, 40 other patients ask for it.

<!-- switch -->
| Switch | Patients seen | What happened |
|---|---|---|
| Without | 0 | patients at 10:30. All 40 hear "taken", by someone who left |
| With an end time | 1 | patient at 10:30. The next one to ask gets it |

These are the other ways people suggest:

| They try | What happens | Why |
|---|---|---|
| Keep the row locked while she pays | The next person waits 50 seconds, then gets error 1205 | A lock lasts as long as its transaction. It also keeps a database connection busy, and you have only a few |
| `setTimeout` in the server | The slot stays taken after a restart | The timer lived in memory, and it's gone |
| A job that frees old holds every minute | It works, until the job stops | The truth depends on something that can be down |
| A Redis key with a time limit | It ends by itself. But the slot is in MySQL | Two places must agree at the moment she pays, and no transaction covers both |

They share one mistake: something must *act* for the hold to end. It's better if nothing has to. Save the end time, and let every reader decide: "is this hold still alive?"

**Rule:** A hold that needs someone to end it isn't a hold. Store the end, and compare.

## The recipe: Take it, then confirm it

**The promise:** A slot has at most one owner, and nobody who has left can keep it.

```sql
CREATE TABLE slots (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  doctor_id  BIGINT NOT NULL,
  starts_at  DATETIME NOT NULL,
  status     VARCHAR(6) NOT NULL DEFAULT 'free',   -- free, held, sold
  hold_id    CHAR(36),
  held_until DATETIME(3),
  extended   TINYINT NOT NULL DEFAULT 0,
  UNIQUE (doctor_id, starts_at),
  KEY (status, held_until)
);
```

```js
async function hold(slotId) {
  const holdId = crypto.randomUUID();
  const [r] = await db.query(
    `UPDATE slots SET status = 'held', hold_id = ?, extended = 0,
            held_until = NOW(3) + INTERVAL 10 MINUTE
     WHERE id = ? AND (status = 'free'
        OR (status = 'held' AND held_until < NOW(3)))`, [holdId, slotId]);
  return r.affectedRows ? holdId : null;          // null: reply 409
}

async function confirm(slotId, holdId) {          // the money has arrived
  const [r] = await db.query(
    `UPDATE slots SET status = 'sold', hold_id = ?
     WHERE id = ? AND (status = 'free'
        OR (status = 'held' AND hold_id = ?))`, [holdId, slotId, holdId]);
  return r.affectedRows === 1;                    // false: too late, so refund
}
```

**What happens inside.** An `UPDATE` doesn't read a snapshot, as a plain `SELECT` does. It locks the row, and then checks the `WHERE` against the *newest* version. So when two people come together, the second waits, looks again, and finds `held`. It changes 0 rows.

**Why `confirm` ignores the clock.** The end time only says that others *may* take it. If nobody has, don't refuse money that came a minute late.

**Why a `hold_id`, and not her user id?** She may hold it, lose it, and hold it again. A late payment for the first must not confirm the second.

**The same "paid" news can come twice.** The second time also changes 0 rows, because it's already sold, to *her*. Don't refund that. Save the payment with a unique id first, and stop if you've seen it.

**Use the database's clock.** Ten servers have ten.

**If it stops halfway:** After `hold`, there's nothing to clean up, because the hold ends by itself. If the money came but `confirm` didn't run, the payment is saved and the slot isn't hers. So a job confirms them again.

**Rule:** Take it with one UPDATE that also accepts an expired hold, and confirm by hold id, not by time.

## Hard cases: More time, many tabs, and the tidying job

**"I need more time."** Let the hold extend itself once, while it's alive:

```sql
UPDATE slots SET held_until = held_until + INTERVAL 5 MINUTE, extended = 1
WHERE id = 1 AND status = 'held' AND hold_id = 'h-1'
  AND held_until > NOW(3) AND extended = 0;
```

20 taps extended it once.

**She opens 20 tabs and holds 20 slots.** Each hold is honest, and together they empty the clinic's day. Use the same clock trick on *her* row, in the same transaction as the hold:

```sql
UPDATE users SET holding_until = NOW(3) + INTERVAL 10 MINUTE
WHERE id = 42 AND (holding_until IS NULL OR holding_until < NOW(3));
```

0 rows means she already holds one: 1 of the 20 worked. A unique rule on `(user_id, active)` looks fine too, but it kept blocking her *after* her hold had ended. An end time needs nobody.

**A job still helps, to tidy.** Old holds already count as free, but reports are nicer when the status is true. Run several workers, and let each skip the rows that another has:

```sql
SELECT id FROM slots
WHERE status = 'held' AND held_until < NOW(3)
ORDER BY held_until LIMIT 20
FOR UPDATE SKIP LOCKED;
```

Five workers with a plain `FOR UPDATE` deadlocked until one was left. With `SKIP LOCKED`, some still did, because they also lock *gaps* in the index they're changing. On `READ COMMITTED` they don't, and all five shared the work.

**The held thing is a count.** Two of 100 sarees. A number doesn't know the time, so here the job is needed, and it must return them exactly once: change the hold to `expired` first, and add to the count only if that changed 1 row. [Holds](../topics/12-holds.md) shows what happens if you don't.

**Rule:** Extend once, limit how many one person can hold, and let the job only tidy.

## The choice: Defend it, and the questions that follow

"They pick a slot and close the app. What happens?"

| | |
|---|---|
| What I chose | A hold on the slot's own row, with an id and an end time. An old hold counts as free |
| Which step fails without it | She picks it, it's marked taken, she leaves, and no code ever runs again to free it |
| What it costs | Ten minutes of saying no to others, and sometimes a refund for a late payment |
| Its limit | About 6,800 tries a second for one slot, on 2 CPUs. Most only find `held`, and write nothing |
| What would change my mind | If nobody competes for it. Then take the money first, and check at the end |

| The question | The answer |
|---|---|
| How long should it be? | A little longer than the payment page allows. If the page gives 8 minutes, hold for 10. Then late money is rare |
| She pays just as it ends | Both updates want the same row, so one wins. If the other person did, she gets a refund. That's normal, not an error |
| Is it a lock? | It does the same work, but it's a row you can see. It survives a restart, ends by itself, and others get an answer at once |
| Payments is another service | Hold first, charge second. If no news comes before the end, *ask* Payments. Never guess |
| Many people want it | They all hit one row, one after another. For a rush on one item, put a queue in front |

**Don't use it** when the work is quick, or when nobody else wants the thing.

Next station: the payment itself may arrive twice, so it needs an [Idempotency key](09-idempotency-key.md).

**Rule:** Hold first, charge second, and be ready to refund.
