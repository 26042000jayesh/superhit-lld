---
type: pattern
id: P10
title: Outbox
hear: Save it here, and someone else must hear about it
topics: [13]
date: 2026-12-27
---

# P10. Outbox

## The clue: Listen for "and then tell"

> "When an order is ==saved==, the courier must ==always hear== about it."

Two things must happen, in two different places. **Saved** is in your database. **Hear** is in somebody else's system. A transaction covers the first, and nothing covers both.

If your program stops between the two, one happened and the other didn't. It's rare. With a lakh of orders, rare is every day.

<!-- shapes -->
| Where | Saved here | Must hear |
|---|---|---|
| Order | The order | The courier |
| Lab report | The result | The patient, by SMS |
| Sign up | The account | The mail service |
| Payment | "Paid" | The accounts team's system |
| Price change | The new price | The search engine |
| Looks the same, but isn't | The order and its items | Same database. One transaction does it |

**Rule:** If a change must be heard outside your database, save the message with the change.

## The switch: 100 orders, and a program that sometimes stops

I saved 100 orders. In about one of four, the program stopped at the worst moment.

<!-- switch -->
| Switch | Never heard about | What happened |
|---|---|---|
| Without | 24 | orders that the courier never heard about. They sit in your table, looking fine |
| With an outbox | 0 | orders missed. The courier got 113 messages for 100 orders |

| They try | What happens | Why |
|---|---|---|
| Save, then send | 24 never heard | It stops after the commit, before the send |
| Send, then save | 24 parcels for orders that *don't exist* | The message left, and then the save was undone. You can't call a message back |
| Send inside the transaction | The same 24 | The other system doesn't know about your transaction. And your row stays locked while you wait for it |
| Try again in memory | Lost on a restart | The list of things to retry was in the program that stopped |

Turn it around. You already have one thing that never loses a write: your own database. So put the *message* in it, in the same transaction as the order. Either both are there, or neither. Then sending is only a matter of time.

**Rule:** You can't save and send together. So save both, and send later.

## The recipe: One more insert, and a worker

**The promise:** The order and its message are both saved, or neither is. And a saved message is sent at least once, or a person is told.

```sql
CREATE TABLE outbox (
  id       BIGINT AUTO_INCREMENT PRIMARY KEY,
  topic    VARCHAR(40) NOT NULL,          -- 'order_paid'
  body     JSON NOT NULL,
  tries    INT NOT NULL DEFAULT 0,
  next_try DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  sent_at  DATETIME(3),
  KEY (sent_at, next_try)
);
```

```js
async function placeOrder(userId, total) {
  return tx(async (c) => {                 // one transaction: both rows, or none
    const [o] = await c.query(
      'INSERT INTO orders (user_id, total) VALUES (?, ?)', [userId, total]);
    await c.query('INSERT INTO outbox (topic, body) VALUES (?, ?)',
      ['order_paid', JSON.stringify({ orderId: o.insertId, total })]);
    return o.insertId;
  });
}

async function relay() {                   // a worker calls this again and again
  return tx(async (c) => {
    const [rows] = await c.query(
      `SELECT * FROM outbox
       WHERE sent_at IS NULL AND next_try <= NOW(3) AND tries < 10
       ORDER BY next_try, id LIMIT 10 FOR UPDATE SKIP LOCKED`);
    for (const m of rows) {
      try {
        await send(m.topic, { id: m.id, ...m.body });   // a known id is ignored
        await c.query('UPDATE outbox SET sent_at = NOW(3) WHERE id = ?', [m.id]);
      } catch {
        await c.query(`UPDATE outbox SET tries = tries + 1,
          next_try = NOW(3) + INTERVAL POW(2, tries) SECOND WHERE id = ?`, [m.id]);
      }
    }
    return rows.length;
  });
}
```

**Why can it arrive twice?** The worker sends, and then stops before saving `sent_at`. The next one sends it again. That's where 113 comes from. You can't remove this. You've traded "sometimes never" for "sometimes twice", and twice has a cure: send the `id`, and let the receiver keep an [Idempotency key](09-idempotency-key.md).

**Isn't the worker calling outside, inside a transaction?** Yes, and it's the one place where that's fine. It locks only outbox rows, and nobody else waits for them. Give `send` a short time limit.

**If it stops halfway:** Before the commit, there's no order and no message. After it, the worker finds the message. But if she never got the *reply* and orders again, that's two orders. The outbox doesn't help there. An [Idempotency key](09-idempotency-key.md) does.

**Rule:** The order and its message share a transaction. The worker sends, marks, and sometimes repeats.

## Hard cases: Many workers, order, and one that always fails

**Several workers.** One worker is too slow, so you start four. 400 messages:

| How they read | Messages sent | Time |
|---|---|---|
| A plain `SELECT` | 1,600. Each worker sent all of them | 0.9 s |
| `FOR UPDATE` | 420, and three of the four died in a deadlock | 1.0 s |
| `FOR UPDATE SKIP LOCKED` | 400 | 0.3 s |

`SKIP LOCKED` means "give me rows that nobody else is holding". Each takes its own ten.

**But look at the sort.** I first wrote `ORDER BY id`. With 1 lakh sent rows and 400 waiting, MySQL had to sort, and it locks every row it reads. So one worker held all **400**, and the others found nothing: about 100 sent in 1.5 seconds. `ORDER BY next_try, id` is the index's own order, so it stops after 10, and they sent 320.

**"Just remember the last id you sent."** It sounds simpler than a `sent_at` column, and it **loses messages**. Ids are given out at the *insert*, but a row becomes visible at the *commit*. Transaction 1 got id 1 and was still working. Transaction 2 got id 2 and committed. The worker saw 2, and remembered it. Then 1 appeared, and "after 2" never finds it. So ask "what isn't sent yet?", not "what's new?"

**Order.** With four workers, "cancelled" can overtake "paid" for the same order. Don't try to keep *everything* in order, because that means one worker. Usually only messages about the same order matter. Put the order's version in the body, and let the receiver ignore an older one.

**One message always fails.** Its address is wrong, and it will never work. If the worker stops at the first failure, everything behind it waits: with message 3 of 50 broken, 2 were delivered. With "try later, longer each time", 49 were. After ten tries, leave it, and tell a person.

**The table grows.** Delete sent rows after a week or so, in small batches.

**Rule:** Skip what others hold, ask for "not sent yet", and never let one bad message block the rest.

## The choice: Defend it, and the questions that follow

"The order is saved, and the program stops before the courier is told. What now?"

| | |
|---|---|
| What I chose | An outbox. The message is a row, saved in the order's own transaction, and a worker sends it |
| Which step fails without it | The commit succeeds, the program stops, and no trace says that a message was due |
| What it costs | One more insert for each change, a worker to run and watch, a second or so of delay, and repeats |
| Its limit | The receiver. At 20 ms a message, one worker sends 50 a second, 4 send 200, and 16 send 800 |
| What would change my mind | If losing one is fine, such as a "last seen" time. Then just send it |

| The question | The answer |
|---|---|
| We already use Kafka | You still need it. Kafka is the *other* system. The gap is between your commit and Kafka's |
| Is there a way without a table? | Yes. A tool can read MySQL's own change log and publish from it. Less code, and one more thing to run |
| What about one transaction over both? | It exists (two-phase commit). Both sides must support it, and both wait when one is down. Most queues and web APIs don't |
| How fast is it? | As fast as you ask. Every 200 ms is common. Or wake the worker after the commit, and keep asking as a backup |
| How do I know it's healthy? | Watch the age of the oldest unsent message. If it grows, something is stuck |

**Don't use it** when both writes are in one database, or when a lost message harms nobody.

Next station: the money that these messages talk about. That's [Facts, not totals](05-facts-not-totals.md).

**Rule:** Never lost, sometimes twice, a moment late. Say all three.
