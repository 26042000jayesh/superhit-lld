---
type: pattern
id: P5
title: Facts, not totals
hear: The number must be right, and we must say why
topics: [10]
date: 2026-12-27
---

# P5. Facts, not totals

## The clue: Listen for "why"

> "The stock must ==always be right==, and we must be able to ==say why==."

A grain trader keeps rice in a godown. The screen says 873 bags. The owner counts 860, and asks what happened to 13 bags. A single number can't answer. It knows where it is, but not how it got there.

**Always right** and **say why** go together. If you keep every movement, you can add them up, and you can explain them.

<!-- shapes -->
| Where | The number | The facts behind it |
|---|---|---|
| Godown | Bags in stock | Received, sold, damaged |
| Wallet | Balance | Every payment in and out |
| Shared trip | Who owes whom | Each expense, and who joined |
| Leave | Days left | Each leave taken or given |
| Loyalty card | Points | Earned, spent, expired |
| Looks the same, but isn't | Likes on a photo | Nobody asks why it's 412. A counter is enough |

**Rule:** If someone may ask "why is it this number?", store what happened, and work out the number.

## The switch: 200 deliveries, and a program that sometimes stops

200 deliveries arrive. Each one raises the stock and writes a line of history. About one in ten stops in between.

<!-- switch -->
| Switch | Bags nobody can explain | What happened |
|---|---|---|
| Without | 96 | bags too many. The number says 969, and the history says 873 |
| With facts | 0 | bags. The number *is* the sum of the facts, so they can't disagree |

| They try | What goes wrong | Why |
|---|---|---|
| Only a number | No answer to "why?" | Each change destroys the one before |
| A number, and a history saved after it | They drift apart, 969 against 873 | Two writes, with a gap between them |
| Both in one transaction | It works. 873 and 873 | But one database fix by hand, and they drift again. Which one is right? |
| The history in log files | You can't add it up | Logs are for people, they get deleted, and they aren't part of the transaction |

The third row is a good design, *if* you decide which one is the truth. Facts can rebuild the number. The number can never rebuild the facts.

There's a second gain. Adding a row disturbs nobody. 50 deliveries at once took 0.3 s when each added its own row, and 1.4 s when all of them changed the same number.

**Rule:** Facts can rebuild a total. A total can't rebuild facts. So the facts are the truth.

## The recipe: Add a row, never change one

**The promise:** The stock is always the sum of its moves, and never below zero.

```sql
CREATE TABLE stock_moves (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  item_id     BIGINT NOT NULL,
  bags        INT NOT NULL,                  -- + in, − out
  reason      VARCHAR(20) NOT NULL,          -- received, sold, damaged
  request_id  VARCHAR(64) NOT NULL UNIQUE,   -- a repeat is refused
  happened_on DATE NOT NULL,                 -- in the godown
  recorded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),  -- in the system
  FOREIGN KEY (item_id) REFERENCES items(id),
  KEY (item_id, happened_on, bags)
);
```

```js
async function sell(itemId, bags, requestId, day) {
  return tx(async (c) => {                          // one transaction
    await c.query('SELECT id FROM items WHERE id = ? FOR UPDATE', [itemId]);  // first
    const [[done]] = await c.query(
      'SELECT id FROM stock_moves WHERE request_id = ?', [requestId]);
    if (done) return { code: 200 };                 // a repeat, already sold
    const [[{ stock }]] = await c.query(
      `SELECT COALESCE(SUM(bags), 0) AS stock
       FROM stock_moves WHERE item_id = ?`, [itemId]);
    // mysql2 gives a SUM back as text
    if (Number(stock) < bags) return { code: 409, stock: Number(stock) };
    await c.query(
      `INSERT INTO stock_moves (item_id, bags, reason, request_id, happened_on)
       VALUES (?, ?, 'sold', ?, ?)`, [itemId, -bags, requestId, day]);
    return { code: 201, stock: Number(stock) - bags };
  });
}
```

**Why lock the item?** "Is there enough?" is about *many* rows. 100 bags, and 50 buyers who want 10 each:

| How | Sold | Bags left |
|---|---|---|
| Add up, then insert | 49 | **−390** |
| Add up with `FOR UPDATE`, then insert | 1, and 49 deadlocks | 90 |
| Lock the item's row first | 10 | 0 |

In the second row, everyone locked the same gap, where new moves go, so every insert waited for the others. The item's row is one clear door.

**Look for the repeat before the stock.** She buys the last 10, and the reply is lost. My first version told her retry "not enough stock".

**The lock must come first.** A transaction's snapshot is taken at its first plain `SELECT`. If one runs *before* the lock, you wait your turn, and then add up an old picture: 11 sold, and **−10** left.

**If it stops halfway:** The move is saved, or nothing is. No second number can disagree.

**Rule:** Lock the owner of the facts when a rule depends on their sum.

## Hard cases: Written down late, corrected, and too many rows

**An entry added late.** Five bags were damaged on 28 March. Someone wrote it down on 4 April, *after* the March report. What was the stock on 31 March?

| The question | The answer |
|---|---|
| What was really there? | 65. Use `happened_on <= '2026-03-31'` |
| What did we say on 1 April? | 70. Also use `recorded_at < '2026-04-01'` |

Both are correct. That's why there are **two dates**: when it happened, and when you learned of it. With only one, either the past is wrong, or your old report can't be explained.

**A month is closed.** After the tax return is filed, March must not change. So a late entry goes into April, with a reason that says it belongs to March. A `closings` table holds the stock at each month's end, and nobody adds a move before the last closing.

**A mistake.** Don't edit the row. Add one that cancels it, and one that's right. [Money](../topics/10-money.md) shows it for a bill.

**Too many rows.** Adding up 5 lakh moves took 51 ms. Start from the last closing and add only what came after: 0.4 ms, and the same answer.

**A running total.** If even that's too slow, keep the stock on the item's row, changed in the same transaction. You already hold its lock. It's a copy. Every night, compare it with the sum, and if they differ, the facts win.

**Rule:** Keep two dates: when it happened, and when you knew.

## The choice: Defend it, and the questions that follow

"The stock looks wrong. How do you find out why?"

| | |
|---|---|
| What I chose | Rows that are only ever added, one for each movement. The stock is their sum |
| Which step fails without it | The number changes, the program stops, and the reason is never written. 969 against 873, and no way to know which |
| What it costs | More rows, a sum on each read, and a lock when a rule depends on the sum |
| Its limit | One item: about 700 sales a second on 2 CPUs. With 1 lakh moves to add up under the lock, about **80**. With a running total, 700 or more again |
| What would change my mind | If nobody will ever ask why. Then a number with a condition is simpler: `n = n - 1 WHERE n > 0` |

| The question | The answer |
|---|---|
| Isn't this event sourcing? | It's the useful part of it, for one table. Full event sourcing keeps *everything* this way, and rebuilds all state from it. Few systems need that |
| A sale of 10,000 bags a minute | The lock on the item becomes the limit. Keep the running total and use one conditional update, or split the stock by godown |
| Two godowns | A transfer is two rows, −20 and +20, in one transaction. All transfers add up to zero |
| Someone edits a row by hand | Give the app's database user no right to change or delete here. Only add and read |
| Can other services read it? | Let them ask for the number, or send them each move. Nobody else writes here |

**Don't use it** for numbers that nobody questions.

This is the end of the Twice line. Go back to [Snapshot](04-snapshot.md), which does the same for a price: it keeps what was true.

**Rule:** Add facts, lock their owner, and treat every total as a copy.
