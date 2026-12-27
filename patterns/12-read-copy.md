---
type: pattern
id: P12
title: Read copy
hear: Many look at it, and few change it
topics: [7]
date: 2026-12-27
---

# P12. Read copy

## The clue: Listen for "everyone sees it"

> "==Every visitor sees== the shop's rating. A few people ==add== one."

A shop has 1 lakh reviews. Its page shows "4.1 from 1,00,000 reviews" to each visitor. **Every visitor** reads it, and **a few** change it. So you're doing the same long sum thousands of times, for an answer that hardly moves.

Do the work once, when something changes, and let everyone read the result.

<!-- shapes -->
| Where | Many read | Few change |
|---|---|---|
| Shop page | The rating | A new review |
| Bell icon | "3 unread" | A new alert |
| Election page | Seats won so far | A new result |
| Menu screen | The whole menu, put together | The owner edits a dish |
| Search | Words and where they are | A new product |
| Looks the same, but isn't | A bank balance before a payment | It must be exact *now*. Read the truth, under a lock |

**Rule:** If it's read far more than it changes, and a little late is fine, keep the answer ready.

## The switch: One page view

Someone opens the shop's page. How much does the database read, to show one number?

<!-- switch -->
| Switch | Rows read for one view | What happened |
|---|---|---|
| Without | 1,00,001 | rows, and 13 ms. The next visitor does it all again |
| With a copy | 1 | row, and 0.1 ms |

| They try | What happens | Why |
|---|---|---|
| Add an index | Still 1 lakh entries | An index finds rows fast. It doesn't add them up for you |
| A cache for 60 seconds | Good, until it runs out. Then **50 people** did the sum at once | Everyone finds it empty in the same moment |
| A second database server that copies the first | The same slow sum, somewhere else | It gives you more servers, not less work |
| Store the average, 4.1 | You can't add a review to it | From 4.1 and a new 5, you don't know the new average. Store the *count and the sum* |

That last one is a small thing that shows you've done it before. Keep numbers that can be **changed by one**: how many, and the total of the stars. Divide only when you show it.

**Rule:** Store what you can update with one step, and work out the rest when you show it.

## The recipe: Change the copy with the truth

**The promise:** The copy always equals the count and the sum of the reviews.

```sql
CREATE TABLE ratings (
  shop_id BIGINT PRIMARY KEY,
  n       INT NOT NULL,                  -- how many
  stars   INT NOT NULL                   -- their sum
);
```

```js
async function review(shopId, userId, stars) {
  return tx(async (c) => {                       // one transaction
    await c.query(
      `INSERT INTO ratings (shop_id, n, stars) VALUES (?, 0, 0)
       ON DUPLICATE KEY UPDATE n = n`, [shopId]);
    await c.query('SELECT n FROM ratings WHERE shop_id = ? FOR UPDATE', [shopId]);
    const [[old]] = await c.query(
      'SELECT stars FROM reviews WHERE shop_id = ? AND user_id = ?',
      [shopId, userId]);
    await c.query(
      `INSERT INTO reviews (shop_id, user_id, stars) VALUES (?, ?, ?) AS new
       ON DUPLICATE KEY UPDATE stars = new.stars`, [shopId, userId, stars]);
    await c.query('UPDATE ratings SET n = n + ?, stars = stars + ? WHERE shop_id = ?',
      [old ? 0 : 1, stars - (old?.stars ?? 0), shopId]);
    const [[now]] = await c.query(
      'SELECT n, stars FROM ratings WHERE shop_id = ?', [shopId]);
    return { count: now.n, average: now.stars / now.n };
  });
}
```

**A changed review is a difference.** She gave 2 stars, and now gives 5. The count stays, and the sum goes up by 3. A deleted review is one too: `n - 1`, and its stars come off, but only if the delete removed 1 row. Most bugs in these copies are an edit or a delete that nobody thought of.

**Lock the copy first, then read the old review with a plain `SELECT`.** I first locked that read too. A new review has no row to lock, so MySQL locked the gap, and reviews of *different* shops deadlocked, as in [Table in the middle](02-table-in-the-middle.md).

**The price of that:** everyone who reviews the same shop queues at one row. 50 at once, with 20 ms of other work inside, took 1.3 s. So keep other work out of this transaction. If a shop gets hundreds of reviews a second, save the review only, and let a worker update the copy every second.

**If it stops halfway:** I cut the connection after each of the 6 steps. Neither the review nor the copy was left changed. If only the reply is lost, she sends it again, and the difference is 0.

**Rule:** The same transaction changes the truth and the copy, by the difference.

## Hard cases: "I saved it, but I can't see it"

**She can't see her own review.** The copy is updated a second later, by a worker or on another server. She saves, the page reloads, and it isn't there. So she writes it again. Everyone else may see it late. *She* may not. Three ways, simplest first:

| Way | How |
|---|---|
| Return the new state in the reply | The screen uses it, and doesn't ask again |
| Read *her* data from the truth | For the writer, or for a few seconds after she writes |
| Wait for the version | The save returns version 58. Her next read says "at least 58" |

**Everyone arrives when the cache is empty.** 50 visitors, 50 long sums. Let one do the work while the others wait for it: 1 sum. Or serve the old value while one person refreshes it.

**Rebuilding it while people write.** You find the copy is wrong, and count again. But reviews keep coming in *during* the count. I did it the simple way, and it said 56 when there were 60. Four reviews came between the count and the save. Lock the copy's row first, and then count. New reviews wait behind it for a moment, because the recipe takes that same lock before it writes. Then it was right, 70 of 70.

**News in the wrong order.** If the copy is in another service, ten updates came in a mixed order and left it at 4, not 10. Send the version with each one: `WHERE version < 10`. Then it ended at 10.

**Rule:** The writer must see her own change. Everyone else can wait a second.

## The choice: Defend it, and the questions that follow

"The rating is on every page, and it's slow. Fix it."

| | |
|---|---|
| What I chose | A small table with the count and the sum, changed in the same transaction as the review |
| Which step fails without it | Each visitor makes the database read 1 lakh reviews, to show a number that changed once today |
| What it costs | A second write for each review, a queue at one row for a popular shop, and a job that can rebuild it |
| Its limit | One shop takes about 800 reviews a second on 2 CPUs. The copy can be *read* about 25,000 times a second |
| What would change my mind | If it's read rarely, or the list is short. Then just count, with an index |

| The question | The answer |
|---|---|
| Copy or cache? | A copy is changed *when the truth changes*. A cache is thrown away after some time. Use a cache when you can't catch every change |
| How late may it be? | Ask what a late value costs. A rating: minutes. "Seats left": show it late, but *book* against the truth |
| Reviews and Shops are two services | Reviews owns the truth, and sends each change with a version, through an [Outbox](10-outbox.md). Shops keeps the copy |
| How do I know it's wrong? | A nightly job compares it with the truth, for some shops or all. If they differ, the truth wins |
| Why not let a trigger do it? | It works, and nobody can forget it. But it's hidden from people who read the code. Decide as a team |

**Don't use it** for a decision that must be exact now, such as "is there enough money?"

Next station: what's a *shop*, and what's one *visit* to it? That's [Thing and occurrence](01-thing-and-occurrence.md).

**Rule:** One truth, a copy that can be rebuilt, and an honest word about how late it is.
