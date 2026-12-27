---
type: pattern
id: P9
title: Idempotency key
hear: The same request may arrive twice
topics: [13]
date: 2026-12-27
---

# P9. Idempotency key

## The clue: Listen for "sends it again"

> "If the app ==sends it again==, the parent must ==pay once==."

A parent pays the school fee of ₹12,000, and the reply gets lost. The app can't know whether it worked. **Sends it again** is the right thing for the app to do. **Pay once** is what you owe the parent. Both are possible only if you can *recognise* the second request as the first one.

It isn't only the app. A load balancer, a job, a payment company, and an impatient thumb all repeat requests.

<!-- shapes -->
| Where | What arrives twice | How you recognise it |
|---|---|---|
| School fee | The app's request | A key made by the app |
| News from a payment company | Their message | Their payment id |
| A message from a queue | The same message | The message id |
| Monthly bill job | The job, started twice | `(family, month)` |
| Order from a shop's machine | An upload after a power cut | The machine's own bill number |
| Looks the same, but isn't | "Set my address to X" | Nothing needed. Twice is the same as once |

**Rule:** If a request adds something or moves money, it needs a name that stays the same when it's repeated.

## The switch: One payment, sent five times

The network is bad, and one payment reaches the server five times at once.

<!-- switch -->
| Switch | Times charged | What happened |
|---|---|---|
| Without | 5 | charges of ₹12,000 for one fee, in every run |
| With a key | 1 | charge, in every run. The other four hear "in progress", or the first answer |

| They try | What happens | Why |
|---|---|---|
| Disable the button after one tap | It still repeats | Retries also come from the network and from jobs, which have no button |
| "Was the same amount paid in the last 5 minutes?" | Charged 5 times | It looks before it writes, so all five see nothing |
| The same check, on a quiet day | Refuses a good payment | She has *two children* in the school, and pays the same fee twice |
| The server makes the key | Charged 5 times | Each request gets a new one, so nothing repeats |

The third row is the important one. You can't work out from the *contents* whether it's a repeat. Two honest payments look exactly the same. Only the sender knows, so the sender must say it.

**Rule:** The sender names the attempt, before the first try. You can't guess it from what's inside.

## The recipe: When the money is somewhere else

**The promise:** One tap that she meant is charged at most once, and every repeat gets the same answer.

[Safe retries](../topics/13-safe-retries.md) saved the key and the charge in one transaction. But usually a payment company has the money, and no transaction covers both. So write down each step before you take it:

```sql
CREATE TABLE payments (
  user_id    BIGINT NOT NULL,
  idem_key   VARCHAR(64) NOT NULL,
  body_hash  CHAR(64) NOT NULL,
  amount     BIGINT NOT NULL,                   -- in paise
  state      VARCHAR(8) NOT NULL DEFAULT 'started',   -- started, paid, failed
  gateway_id VARCHAR(64) UNIQUE,
  started_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, idem_key)
);
```

```js
async function pay(userId, key, amount, bodyHash) {
  try {
    await db.query(
      `INSERT INTO payments (user_id, idem_key, body_hash, amount)
       VALUES (?, ?, ?, ?)`, [userId, key, bodyHash, amount]);
  } catch (err) {
    if (err.code !== 'ER_DUP_ENTRY') throw err;
    const [[old]] = await db.query(
      'SELECT * FROM payments WHERE user_id = ? AND idem_key = ?', [userId, key]);
    if (old.body_hash !== bodyHash) return { code: 422 };    // same key, new request
    if (old.state === 'started') return { code: 409 };       // in progress
    return { code: 200, state: old.state };                  // the first answer
  }
  return finish(userId, key, amount);
}

async function finish(userId, key, amount) {                 // a job calls it too
  const r = await gateway.charge({ key: `${userId}-${key}`, amount });
  await db.query(
    `UPDATE payments SET state = ?, gateway_id = ?
     WHERE user_id = ? AND idem_key = ? AND state = 'started'`,
    [r.ok ? 'paid' : 'failed', r.id, userId, key]);
  return { code: 200, state: r.ok ? 'paid' : 'failed' };
}
```

**If it stops halfway,** it's in one of three places:

| It stops | What's left | What the job does |
|---|---|---|
| Before calling the gateway | `started` | Calls it now |
| After the charge, before saving | `started`, and she was charged | Calls again with the *same key*. The gateway sends back the first charge |
| After saving | `paid` | Nothing |

I stopped it at each place, and then ran the job: charged once, every time. **Check that your gateway accepts a key too.** If not, ask it first. The job calls `finish` for `started` rows older than a minute or two.

**Rule:** Save "started", do the outside work with the same key, then save the result. A job completes what stopped.

## Hard cases: Whose key, which reply, how long

**Who does the key belong to?** To one user. If the key alone is unique, someone who guesses or copies a key gets *another person's* answer. So the primary key is `(user_id, idem_key)`. Two users may even use the same key, and it's fine.

**The same key with a different amount.** It's a bug in the app. If you return the old answer, she thinks ₹15,000 was paid, when it was ₹12,000. So compare the hash, and reply `422`.

**The reply looks missing, though it's there.** This one is hard to find. Two requests come together. The second waits at the insert, gets error 1062, and reads the saved reply. It finds **nothing**. I got this whenever the transaction had run any `SELECT` *before* the insert.

The reason is the snapshot. At MySQL's normal level, a transaction sees the database as it was at its *first* read. The reply was saved after that. Two cures: insert first, before any `SELECT`. Or read the reply with `FOR SHARE`, which reads the newest row.

**How long do you keep keys?** Longer than anyone may retry. An app retries for minutes, a payment company sometimes for days. Keep the *payment* for ever, of course. It's only the right to repeat that ends.

**Rule:** The key belongs to one user, covers one exact request, and is saved before any other read.

## The choice: Defend it, and the questions that follow

"The user tapped Pay twice. Prove they're charged once."

| | |
|---|---|
| What I chose | A key from the app, unique for each user, saved as "started" before I call the gateway with the same key |
| Which step fails without it | The money is taken, the reply is lost, and the retry looks like a new payment |
| What it costs | A row for each attempt, a job for the unfinished ones, and trust that the gateway respects the key |
| Its limit | Every payment is its own row, so about 3,200 a second on 2 CPUs. The gateway is slower than that, and sets the pace |
| What would change my mind | If it only *set* a value. Then repeating it changes nothing |

| The question | The answer |
|---|---|
| Why not keep the keys in Redis? | It's fast, and it can lose data on a restart. A lost key is a second charge. For money, keep them in the database |
| Two phones, one parent | Two keys, so two attempts. The *fee* must refuse the second: unique on `(child, month)` |
| Isn't that enough, without a key? | Sometimes, yes. If the thing can be paid only once, its own unique rule is the key |
| Is this "exactly once"? | It's delivered at least once, and *counted* once. That's what people mean |
| Which services need it? | Every one that receives. And pass the same name down: `order-88-fee`, never a new one for each try |

**Don't use it** for reads, or for changes that only set a value.

Next station: you've saved it, and now others must hear. That's the [Outbox](10-outbox.md).

**Rule:** The sender repeats safely because the receiver remembers.
