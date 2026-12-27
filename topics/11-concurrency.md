---
type: topic
id: T11
title: Concurrency
step: Failures
patterns: [3, 6, 8]
date: 2026-12-26
---

# T11. Concurrency

## The gap: The gap between looking and writing

It's the Diwali sale, and your store has 20 brass diyas left. The code looks harmless: read the stock, check that it isn't zero, subtract one, write it back. Then two people press "Buy" in the same moment.

<!-- moments -->
| Asha | Rohan | Stock in the database | What just happened |
|---|---|---|---|
| Looks: 20 left | | 20 | Asha has her number |
| | Looks: 20 left | 20 | Rohan sees 20 too, because Asha hasn't written yet |
| Writes 19 | | 19 | Correct: one sold, 19 left |
| | Writes 19 | 19 | Rohan writes from his old number. Two sold, one counted |

The trouble is the gap between looking and writing. What you saw can become old, and your code doesn't know.

```svg
<svg viewBox="0 0 880 210" role="img" aria-label="Asha looks, then writes. In the gap between the two, Rohan writes.">
  <rect class="mark" x="170" y="20" width="470" height="76"/>
  <text class="big" x="405" y="66">the gap</text>
  <rect class="blue" x="20" y="20" width="150" height="76"/>
  <text class="blue" x="95" y="65">Asha looks</text>
  <rect class="blue" x="640" y="20" width="150" height="76"/>
  <text class="blue" x="715" y="65">Asha writes</text>
  <path class="green" d="M405 146 V106 M396 116 L405 104 L414 116"/>
  <rect class="green" x="325" y="146" width="160" height="58"/>
  <text class="green" x="405" y="182">Rohan writes</text>
  <text class="note" x="505" y="182">What Asha saw is now old.</text>
</svg>
```

This is called a **race condition**: the result depends on who happens to be faster. This kind, where one write wipes out another, is a **lost update**.

With 50 buyers on a real MySQL, all 50 got a diya, and the database still showed 16 to 19 in stock. No error appeared.

**Rule:** If your code looks, decides and then writes, ask who else could write in between.

## Transactions: A transaction doesn't close the gap

The first idea is usually "put it in a transaction". That solves another problem.

A **transaction** groups several changes so that either all of them happen or none do. I stopped a transfer of ₹100 after its first step:

| | From | To |
|---|---|---|
| Before | ₹1,000 | ₹1,000 |
| Stopped halfway, in a transaction | ₹1,000 | ₹1,000 |
| Stopped halfway, without one | ₹900 | ₹1,000 |

Without it, ₹100 disappeared. But when I put the diya code inside a transaction, all 50 buyers still got one. A plain `SELECT` takes no lock, so both people can still look before either one writes.

| A transaction gives you | It doesn't give you |
|---|---|
| All the changes, or none | A turn of your own |
| No half-finished work after a crash | A promise that what you read is still true |
| Safety inside one database | Anything across two databases |

Use one whenever a change touches more than one row. To close the gap as well, you need one of the next four tools.

**Rule:** A transaction protects you from stopping halfway. It doesn't protect you from other people.

## One statement: Let the database look and write together

The simplest fix is to have no gap. Don't bring the number into your code. Send the check and the change together:

```sql
UPDATE stock SET n = n - 1
WHERE id = 1 AND n >= 1;
```

This is a **conditional update**. MySQL locks the row while it changes it. The next buyer waits, and then the check runs on the *current* number.

**How do you know who lost?** Look at how many rows changed. Every MySQL library tells you.

| Rows changed | It means | You reply |
|---|---|---|
| 1 | You got a diya | `201` |
| 0 | None were left | `409`, sold out |

Forget to check it, and your code tells a loser that they won. With 50 buyers, exactly 20 diyas were sold, every time.

**It works with many app servers too,** because they all ask the same database. A lock in your app's own memory doesn't: with two servers, 29 to 34 diyas were sold.

**It works for a status too.** An order can be shipped or cancelled, but not both:

```sql
UPDATE orders SET status = 'shipped'
WHERE id = 9 AND status = 'placed';
```

If someone cancelled it first, the status isn't `placed` any more, so 0 rows change.

**What it costs:** everyone buying the same diya changes the same row, so they take turns. That's fine for a shop. With thousands of buyers a second on one item, it becomes the slow spot.

**It stops working when** one statement can't make the decision.

**Rule:** If one statement can check and change it, use that, and always look at the number of rows changed.

## Unique rule: When winning means creating a row

Now sell cinema seats. Seat 7 is one of a kind, and buying it creates a booking.

"Is seat 7 booked? No? Then insert." It's the same gap. With 50 buyers for one seat, I got 29 to 50 bookings.

Make the database refuse the second one:

```sql
ALTER TABLE booking_seats ADD UNIQUE (show_id, seat_id);
```

A **unique rule** says that no two rows may have the same values in these columns. MySQL checks it during the insert, so there's no gap. The same 50 buyers now gave exactly 1 booking.

**What the loser sees:** the insert fails with error 1062 (`ER_DUP_ENTRY` in Node). Catch it and reply `409`, seat taken.

**What it costs:** the loser waits while the winner's transaction is open. Open for 2 seconds, waited 2 seconds. So never call a payment service inside it.

**When someone cancels,** delete the row or set its `active` column to `NULL`, as in [Keys](05-keys.md). If a cancelled row stays as it was, that seat can never be sold again.

**It stops working when** the items are all the same (use a count), or two people change a row that already exists.

**Rule:** If only one person may have it, let a unique rule pick the winner.

## Version check: When a person thinks in between

Two people edit the description of the same diya. Asha saves after two minutes. Rohan saves after five, and Asha's text is gone.

It's the same gap, but five minutes long, with a person inside it. No single statement can hold that. So give the row a **version** number, and send it along with the page:

```sql
SELECT description, version FROM products WHERE id = 42;   -- version is 7

UPDATE products SET description = '...', version = 8
WHERE id = 42 AND version = 7;
```

Asha's save makes it version 8. Rohan still has 7, so his save changes 0 rows. Now you can tell him: "Someone changed this. Here's the new text."

This is also called **optimistic locking**. Nobody is blocked, and you find out only if there was a clash.

**What it costs:** the loser must do something again. Fine for an editor, but not in a crowd. On the diya sale, without retries, only 4 to 6 of 50 buyers got one, and 14 to 16 diyas were left.

**It stops working when** clashes are common.

**Rule:** If a person reads, thinks and saves later, check that the version is still the one they saw.

## Lock: When you must read several rows first

A regular customer may take ₹1,000 of udhaar (store credit). A new order of ₹300 comes in. To decide, your code adds up all their open orders. That's many rows, so none of the last three tools fits.

With 20 orders arriving together and no protection, 11 to 19 were accepted. Only 3 fit.

So make them take turns. Lock one row that they all share, the customer:

```sql
START TRANSACTION;
SELECT credit_limit FROM customers WHERE id = 1 FOR UPDATE;   -- the others wait here
SELECT SUM(amount) FROM orders WHERE customer_id = 1;
INSERT INTO orders (customer_id, amount) VALUES (1, 300);     -- only if it fits
COMMIT;                                                       -- the next one may go
```

`FOR UPDATE` means "I'm going to change this, so nobody else may until I commit". This is **pessimistic locking**: you block the clash from the start. Now exactly 3 orders were accepted. Three ways to get it wrong:

| Mistake | What happened when I tried it |
|---|---|
| Reading something else before you lock | **All 20 were accepted.** MySQL's default setting keeps showing you the data as it was at your first plain read. Take the lock first |
| Keeping the lock while someone pays | The next buyer waited 50 seconds, then got error 1205 |
| Locking two rows in a different order | Two opposite transfers each held what the other needed. MySQL stopped one of them, 100 times out of 100 |

The last one is a **deadlock**, error 1213. It means "try again", not "you lost". Locking the lower id first removed all 100, but a bigger crowd can still cause some, so retry as well.

**It stops working when** the work in the middle is slow, because everyone behind you waits. If one customer is that busy, keep a running total on their row, and you're back to one statement.

**Rule:** Lock first, read second, finish fast.

## Services: When the data lives in two databases

The store grows. Now an Orders service and a Stock service each have their own database. Every tool so far still works *inside* one of them. None works across both, not even a transaction.

Try the obvious way: take a diya in Stock, then save the order in Orders. I stopped the program in between for about 30 of 100 buyers. 26 to 33 diyas were gone, with no order.

You can't make both happen together. So make every step safe to stop after:

| Step | Service | If it stops after this |
|---|---|---|
| 1. Save the order as `pending` | Orders | Nothing was taken. A job cancels it later |
| 2. Hold one diya for order 9 | Stock | The hold runs out, and the diya goes back |
| 3. Turn the hold into a sale | Stock | A job asks again, and gets the same answer |
| 4. Mark the order `confirmed` | Orders | Done |

These are the tools you know. With a unique rule on the order id, a repeated call takes only one diya. Every change of status checks the old one. With the same crashes, and calls repeated on purpose, **0 diyas were lost**.

**What it costs:** for a moment, the two services disagree. That's **eventual consistency**, and your screen has to show "confirming". You also need the jobs that clean up.

Steps like these, each with a way to undo it, are called a **saga**. Holds and Safe retries go deeper.

**Don't start here.** If one database can hold both tables, use one transaction.

**Rule:** In one database, let the database decide. Across two, make every step safe to repeat and safe to abandon.

## Choose: Pick one, and defend it

Ask these in order, and stop at the first yes.

| Ask | If yes, use | The loser sees |
|---|---|---|
| Does winning create a row that only one person may have? | Unique rule | Error 1062 |
| Can one statement check and change it? | Conditional update | 0 rows changed |
| Does a person read, think and save later? | Version check | 0 rows changed |
| Must your code read several rows, then decide? | `FOR UPDATE` | A short wait |

Is the data in two databases? Split the work into steps, then ask these for each step.

Here's how to explain the diya sale to someone who asks "how do you stop overselling?"

| | |
|---|---|
| What I chose | One conditional update on the stock row |
| Which step fails without it | Both buyers look and see 20. Both write 19. Two sold, one counted |
| What it costs | Buyers of the same diya take turns, and my code must treat 0 rows as sold out |
| What would change my mind | A person editing the record, or a decision that needs several rows |

People leave out the second row. "A race condition" names the danger. "Both see 20, both write 19" explains it.

### Now one thing changes

"A customer may buy at most two diyas." Is one statement still enough?

- The stock check still fits in one statement. The new check is about *this customer's* other orders, so it needs more rows
- Lock the customer's row, count their diyas, then do the same conditional update on the stock, all in one transaction
- Different customers still only meet at the stock row, so the sale stays quick

**Rule:** Name the step that collides, then the tool, then its cost.
