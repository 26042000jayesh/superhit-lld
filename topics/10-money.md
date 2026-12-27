---
type: topic
id: T10
title: Money
step: Tables
patterns: [5]
date: 2026-12-27
---

# T10. Money

## The number: The balance says ₹400, and nobody knows why

Joseph runs a kirana shop. Regular customers keep some money with him in the app, and buy from it. Lakshmi's balance shows ₹400. She says, "It should be ₹850."

You open the database:

| account | balance |
|---|---|
| Lakshmi | 400 |

That's all there is. Did a deposit fail? Was she charged twice? Did someone type it wrong? The number can't tell you. Each change **replaced** the one before, so the story is gone.

```svg
<svg viewBox="0 0 880 210" role="img" aria-label="A single balance cannot be explained. A list of entries adds up to the balance and explains it.">
  <rect class="red" x="30" y="50" width="230" height="100"/><text class="red" x="145" y="92">balance</text><text class="big" x="145" y="130">₹400</text>
  <text class="note" x="60" y="184">"Why?" No answer.</text>
  <rect class="green" x="430" y="14" width="420" height="42"/><rect class="green" x="430" y="62" width="420" height="42"/><rect class="green" x="430" y="110" width="420" height="42"/>
  <text class="green" x="640" y="43">2 Dec, paid in, + ₹1,000</text><text class="green" x="640" y="91">5 Dec, rice and dal, − ₹500</text><text class="green" x="640" y="139">9 Dec, milk, − ₹100</text>
  <path class="green" d="M430 166 H850"/><text class="big" x="640" y="200">adds up to ₹400</text>
</svg>
```

A shopkeeper's *khata* (account book) never works like that. Nobody writes only the total. They write every line, and add up.

So keep **the lines**, and work out the balance from them. When someone asks why, you read the lines together. Here one says ₹500 for rice and dal on 5 December. Lakshmi's paper bill says ₹50. Now you know exactly what went wrong.

**Rule:** Store what happened, not just what it came to.

## Entries: The rows are the truth

Use two tables. A **transfer** is the event: what happened, and why. Its **entries** are the lines: how much, for which account. You only ever add to them:

```sql
CREATE TABLE transfers (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  reason      VARCHAR(100) NOT NULL,      -- 'rice and dal', 'paid in by UPI'
  payment_id  VARCHAR(64) UNIQUE,         -- the payment company's id, if any
  corrects_id BIGINT,                     -- the transfer that this one fixes
  FOREIGN KEY (corrects_id) REFERENCES transfers(id)
);

CREATE TABLE entries (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  transfer_id BIGINT NOT NULL,
  account_id  BIGINT NOT NULL,
  amount      BIGINT NOT NULL,            -- in paise: + in, − out
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY (account_id, amount),               -- so the sum reads only the index
  FOREIGN KEY (transfer_id) REFERENCES transfers(id)
);

SELECT SUM(amount) FROM entries WHERE account_id = 7;
```

The balance isn't stored anywhere. It's an answer that you work out. So it can't be wrong on its own, and it can always explain itself.

**You also get the past for free.** "What was my balance on 5 December?" is the same sum, with a date.

**What about spending?** Before you take ₹300, you must know that it's there, and two payments can check at the same moment. So make them take turns:

1. Lock Lakshmi's row in `accounts` with `FOR UPDATE`
2. Add up her entries
3. If it's enough, add the new entries
4. Commit

**What it costs:** adding up on every read. For about 100 entries, that took 0.3 ms. For 5 lakh entries, 68 ms, which is too slow for a button. The last part fixes that.

**Rule:** Entries are the truth. The balance is only their sum.

## Paise: Whole numbers, never decimals in code

₹0.10 looks simple. A computer's `FLOAT` can't hold it exactly, just as you can't write one third as a decimal. I added ₹0.10 one lakh times:

| Stored as | Total | Right? |
|---|---|---|
| `FLOAT` | ₹10,000.000149 | No |
| `DECIMAL(12,2)` | ₹10,000.00 | Yes |
| `BIGINT`, in paise | 10,00,000 paise | Yes |

The error is tiny, until you compare. "Is the total exactly 10,000?" says no, and your nightly check rings an alarm for nothing. Then people learn to ignore it.

**Paise or `DECIMAL`?** Both are exact in MySQL. But JavaScript turns decimals back into floats: `0.1 + 0.2` gives `0.30000000000000004`. Whole paise stay exact all the way from the database to the app. Divide by 100 only when you show it.

**Decide who gets the last paisa.** Split ₹100 between three people: 3,333 paise each leaves 1 over. Don't let rounding lose it. Give it to someone by a fixed rule, such as the first person. The parts must add up to the whole.

**Store the currency** if there will ever be more than one, and never add two currencies together.

**Rule:** Money is a whole number of paise. Turn it into rupees only on the screen.

## Two sides: Money never appears or disappears

Lakshmi pays ₹500 from her balance. If you write only "Lakshmi −500", where did it go? Write both sides:

| transfer | account | amount |
|---|---|---|
| 81 | Lakshmi | −50,000 |
| 81 | Shop sales | +50,000 |

This is what accountants call **double entry**. Money always moves *from* somewhere *to* somewhere. When someone pays in from a bank, the other side is an account you name "bank", and it goes negative.

The gain is a check that needs no knowledge of the business. **Every transfer adds up to zero, and so does the whole table:**

```sql
SELECT transfer_id, SUM(amount)
FROM entries
GROUP BY transfer_id
HAVING SUM(amount) <> 0;
```

I removed one side of one transfer. The total was no longer zero, and this query named the transfer. With one-sided rows, nothing would have looked wrong.

Run it every night. An empty answer means that no money was made or lost inside your system.

**What it costs:** twice the rows, and you must name an account for each source and each use of money. Three or four are enough for most designs: customers, sales, bank, fees.

**Rule:** Every movement has two sides that add up to zero. If they don't, you've found the bug.

## Together: Both, or neither

Two sides are useful only if both get written. The same goes for a balance and its history, if you keep both.

I made 50 deposits of ₹1 each. Each one changes the balance, then adds an entry. I stopped 10 of them in between:

| How it was saved | Balance | Entries say |
|---|---|---|
| Two separate statements | **₹50** | ₹40 |
| One transaction | ₹40 | ₹40 |

In the first case, ₹10 exists in the balance with no reason. This is how "nobody knows why" starts: not with an attack, but with a restart at a bad moment.

```sql
START TRANSACTION;
INSERT INTO transfers (id, reason) VALUES (81, 'rice and dal');
INSERT INTO entries (transfer_id, account_id, amount) VALUES (81, 7, -50000);
INSERT INTO entries (transfer_id, account_id, amount) VALUES (81, 1,  50000);
COMMIT;
```

**Check the total before you commit.** If the lines of a transfer don't add up to zero, stop and roll back. It's a cheap guard in one function, and everything that moves money must go through that function.

**What it doesn't do:** it stops half a transfer. It doesn't stop the *same* transfer from being sent twice. For that, each transfer needs its own key, with a unique rule. Safe retries covers it.

**Rule:** All the lines of one transfer go into one transaction.

## Corrections: Fix it with a new row

Joseph typed ₹500, and it should have been ₹50. The quick way is to edit the row. Don't.

If you edit it, last week's statement no longer matches what Lakshmi downloaded last week. And from then on, nobody can say whether *any* row is original.

Add two new transfers instead:

| When | What | Lakshmi |
|---|---|---|
| 5 Dec | Rice and dal | −₹500 |
| 10 Dec | Correction of 5 Dec | +₹500 |
| 10 Dec | Rice and dal, right price | −₹50 |

Now she has ₹850, and `corrects_id` shows which transfer was fixed, and when. It looks clumsy, but it's honest: the mistake happened, and so did the correction.

A **refund** is the same: a new transfer that goes the other way and points to the first one. Never delete the payment.

**Make it hard to do wrong.** Give your app's database user permission to add rows to `entries` and read them, but not to change or delete them. Then even a bug can't rewrite the past.

**What it costs:** a few more rows, and a screen that shows the pair in a friendly way.

**Rule:** Never edit or delete an entry. Correct it with a new one.

## Compare: Your records and theirs

Lakshmi pays in by UPI. Now two companies keep a list: you, and the payment company. Both are right most days. They can differ, because a message got lost, or someone paid just as your server restarted.

So compare the two every day. This is **reconciliation**:

| In your list | In theirs | It means | Do |
|---|---|---|---|
| Yes | Yes, same amount | Fine | Nothing |
| No | Yes | She paid, and you never heard | Add it now |
| Yes | No | You gave money you never received | Hold it, and look |
| Yes | Yes, another amount | A bug, or a fee | A person must look |

To match the rows, both lists need a common id. That's `payment_id` in `transfers`. Its unique rule also stops the same payment from being added twice.

Don't fix differences by changing the number. Each fix is a new transfer, with a reason.

**What it costs:** a daily job, and someone who reads what it finds. It's not optional once real money moves. Messages between two systems do get lost, and this is the only thing that finds out.

**Rule:** If another company also counts this money, compare the two lists every day.

## Choose: How to explain any balance

"The balance looks wrong. How do you find out why?"

1. Read the entries of that account, oldest first, with a running sum. Find the first line where she disagrees
2. Check that each of those transfers adds up to zero
3. Compare the payments with the payment company's list
4. Fix it with a new transfer

| | |
|---|---|
| What I chose | Rows that are only ever added, in whole paise, two sides each. The balance is their sum |
| Which step fails without it | The balance changes, the program stops, and the history is never written. ₹50 against ₹40, and no way to tell which is right |
| What it costs | More rows, a sum on each read, and an account for every source of money |
| What would change my mind | Points in a game that nobody can buy. One number is enough there |

### Now one thing changes

"The shop's own account now has a million entries, and its balance is on every screen." Adding them up each time is too slow.

- Keep a **running total** on the account's row. Change it in the *same transaction* as the entries
- It also makes spending simpler, because one statement can check and take: `UPDATE accounts SET balance = balance - 30000 WHERE id = 7 AND balance >= 30000`. With ₹1,000 in the account and 50 payments of ₹300 at once, exactly 3 went through
- Every night, compare it with the sum of the entries. If they differ, **the entries win**

The total is now a copy, kept for speed. It isn't the truth, and that's what makes it safe.

**Rule:** You may keep a running total, but the entries decide who's right.
