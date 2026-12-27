---
id: M2
title: Splitwise
hard: Balances that always add up
asks: Design an app where friends share expenses. Someone pays, it's split, and everyone sees who owes whom.
---

## Clarify

### 1: A story before a schema

> Design an app where friends share expenses. Someone pays, it's split, and everyone sees who owes whom.
> *Testing: Do I make it concrete?*

"Who owes whom" is easy to say and easy to get wrong. So I use a story. =="Three friends go to Goa. Asha pays ₹1,000 for dinner. So Bala and Chitra each owe her about ₹333. Is that the kind of thing you mean?"==

> Exactly. They're in a group, and there are many dinners.
> *Testing: Can I check my understanding cheaply?*

I'll use these three people for the next 40 minutes. A story is easier to follow than "user A".

### 3: What's in, and what's out

=="Is it always split equally? Does real money move through the app? And can someone leave the group?"==

> Equal is enough. No real money, people just tell the app they've paid. And yes, they can leave.
> *Testing: Do I ask about the parts that hurt later?*

"No real money" is a big relief, and I write it under OUT. "They can leave" is a small sentence, but I underline it. What if she leaves and still owes something?

### 5: One promise, in a box

=="Every paisa has two sides. If someone is owed ₹10, someone else owes ₹10. So in any group, all balances together are zero, always."==

I like this promise, because a computer can check it. If the sum isn't zero, there's a bug, and I don't need a customer to tell me.

**Moving on:** I have a story, the edges, and a promise that I can test with one query.

**Rule:** Look for a promise that a query can check.

## Entities

### 7: Friends, or a group?

My first thought is a row for each pair of friends: Bala owes Asha ₹333. I draw a small triangle.

> There are ten people on the trip. How many rows is that?
> *Testing: Does my model grow well?*

Forty-five pairs. And after one dinner, I'd have to change nine of them. =="Bala doesn't really owe *Asha*. He owes the group, and she's owed by the group. So one number for each person is enough."== I cross out the triangle.

People and groups are many on both sides, so `members` is the [Table in the middle](../patterns/02-table-in-the-middle.md).

**My mistake:** I followed the words "who owes whom", and got a table of pairs.

### 10: What does a dinner do?

I take the dinner apart. Asha paid ₹1,000, and her own share is ₹333.34. So she's up ₹666.66. The others are down ₹333.33 each.

=="One expense makes a few small entries, one for each person. Together they're zero."== I draw `expenses`, with `entries` below.

**Moving on:** A person, a group, an expense and its entries. The balance isn't a box, because it's only a sum.

**Rule:** Take one real example apart, and count the rows it makes.

## Endpoints

### 13: Four calls

I write `POST /groups/:id/expenses`, `GET /groups/:id/balances`, `POST /groups/:id/settlements`, and a list of what happened.

> Bala's on a train, and his phone has no network. He taps Save three times.
> *Testing: Do I see the repeat before it's a bug?*

=="The phone makes an id for the expense *before* it sends it. All three have the same id, so I save it once, and the others get 200."==

### 17: What does "no" look like?

> And if you want to leave the group?
> *Testing: Do I design the refusal too?*

`DELETE /groups/:id/members/me`. =="If your balance isn't zero, it's 409, and I say how much is open. The app can then show a button: settle ₹333."==

Then I look at the list. After a year, a flat has thousands of expenses. =="I page through it with a [cursor](../patterns/11-cursor-pages.md) on the time and the id. New ones arrive at the top, and page 2 doesn't jump."==

**Moving on:** Five calls. A settlement is just an expense where one person pays for one other, so it may not even need its own table.

**Rule:** For every "leave", "delete" or "close", ask what's still open.

## Tables

### 21: Where's the balance?

I add a column `balance` to `members`. A dinner adds to one and takes from the others. The screen is fast, and I'm happy with it.

> A user writes: "I owe ₹412? I don't believe it." What do you show him?
> *Testing: Can my design explain itself?*

### 24: Rows, not a number

Nothing. I have ₹412, and no idea where it came from. =="So I don't store the balance. I store the entries, and add them up. Then I can show him every dinner that makes 412."== That's [Facts, not totals](../patterns/05-facts-not-totals.md).

I cross the column out. The index is `(group, user, amount)`, so MySQL adds up from the index alone.

> And the third paisa? ₹1,000 by three is 333.33.
> *Testing: Do I lose money in the rounding?*

=="I count whole paise. Everyone gets the part rounded down, and the paise left over go to the first few, one each: 333.34, 333.33, 333.33."== When I only rounded each share, about 700 of 1,000 test splits didn't add up. This way, all did.

**My mistake:** I kept the answer, and threw away the reasons.

### 28: He settles

Chitra gives Asha ₹333 in cash. What do I write?

=="The same thing as a dinner. Chitra paid ₹333, and it was only for Asha. So Chitra goes up, and Asha goes down."== No new table and no new code. I like it when that happens, and I say so.

**Moving on:** Two tables do the work: what happened, and what it did to each person.

**Rule:** Store what happened. A balance is a question, not a fact.

## Failures

### 31: Two dinners at once

> Asha and Bala both add an expense in the same second.
> *Testing: Do I lock because I'm nervous, or because I must?*

I nearly say "lock the group". Then I look for what they would fight over.

=="Nothing. Each only *adds* rows. Nobody reads a number and writes it back. So they can run side by side."==

With the balance column, they'd have met on the same row. That's a second reason to be glad it's gone. I ran 300 expenses at once: each added up to zero, and so did the whole group.

### 33: She leaves, and he adds

> Chitra leaves. At the same moment, Bala adds her to a taxi.
> *Testing: Can I find the one place that does need a lock?*

This is different, and I draw two lines. Leaving *reads* her balance: zero, fine. Bala's taxi puts ₹100 on her. Then she's gone, and still owes ₹100.

=="Leaving makes a decision from many rows, so nobody may add to them while it looks. I lock the group's row for that. Adding an expense takes the same row, but shared, so expenses don't block each other."== `FOR UPDATE` for leaving, `FOR SHARE` for adding.

I tried it 100 times. Either she left and the taxi was refused, or the taxi was saved and she had to settle first. Never both.

### 36: Twice, and halfway

I go through my list aloud.

- **Twice:** the request id is unique. Ten times the same dinner, one row
- **Halfway:** the expense and its entries are one transaction. Without that, half a dinner would break my zero
- **Late:** a phone was offline for two days. So there are two dates: when it *happened*, and when I *heard* of it. The list is sorted by the second, so it shows up where people will see it

### 39: "It was ₹1,500, not ₹1,000"

> Asha made a mistake. She edits last week's dinner.
> *Testing: Do I change the past?*

My finger is already on `UPDATE`. But Bala has seen the old number, and maybe he has paid it. If it changes quietly, he'll think the app is broken.

=="I don't edit. I add rows that bring the old dinner to zero, and then add the new one. The list shows both: 'Asha corrected dinner'."==

> She and Bala both correct it at the same time.
> *Testing: Did I only move the problem?*

Then it would be corrected twice. =="The new one says which expense it replaces, and that column is unique. The second person gets 409, and looks again."==

**Moving on:** Adding is free, leaving needs a lock, and the past is never changed.

**Rule:** Only adding rows needs no lock. A decision made *from* the rows does.

## Tradeoffs

### 40: What does it cost?

=="I add up every time someone looks."== He nods, and waits for a number. A group with two lakh entries took about 55 ms on my small machine. A normal trip has a few hundred, so nobody will notice.

=="If one gets slow, I'd save a balance for each person at the end of every month, and add only what came after. But it's a copy, and the entries win if they differ."==

### 42: They fly to Bangkok

> Now they're in Thailand. The hotel is 6,000 baht.
> *Testing: Does the design bend, or does it break?*

I wipe the bottom. What **stays**: =="Entries that add up to zero, and nothing gets edited."==

The quick fix: convert when I save. 6,000 baht is about ₹15,000 today, so I save rupees.

> Bala pays her back in baht, two weeks later. The rate has moved.
> *Testing: Will I see that I've thrown something away?*

### 44: Zero, once for each currency

He gives back exactly his half, 3,000 baht. But my app says that he still owes ₹140, because the rate changed. =="He owed baht, not rupees. I turned a fact into a guess on the day I saved it."==

So each entry has a currency, and the promise becomes: =="zero in *each* currency, by itself."== Bala's balance isn't one number any more. It's a small list: 3,000 baht, and ₹333.

And if he wants to pay his baht in rupees? =="Then the two of them agree on a rate that day, and I write it down as something that happened: he cleared 3,000 baht, and she got ₹7,360. The app can suggest a rate, but it never decides."==

One column, in the table and in the index. The code for adding, leaving and correcting stayed the same. Leaving now checks that *every* currency is zero.

**My mistake:** I converted too early. Showing a total in rupees is for the screen. It's not what happened.

### 45: Thirty seconds to finish

=="The promise is that every group adds up to zero, in each currency. An expense makes entries, and a balance is their sum. Nothing is edited, so anyone can see why he owes ₹412. What I pay for that is more rows, and a sum each time someone looks."==

**Moving on:** With more time, I'd do "who should pay whom, with the fewest payments". It only *reads* balances, so nothing here would change.

**Rule:** Keep what happened in its own unit. Convert only when you show it.

## After

### The framework, filled in

| Step | I asked myself | My answer here |
|---|---|---|
| Clarify | What must never go wrong? | A group that doesn't add up to zero |
| Entities | What are the things, and how many of each? | An expense, and one entry for each person in it |
| Endpoints | Who calls it, and what does the loser get? | An id from the phone. Leaving with a debt: `409` and the amount |
| Tables | Which rule keeps the promise? | Entries that are only added. The balance is a sum |
| Failures | What if it's two at once, twice, halfway or late? | Adding needs no lock, leaving does. Unique `request_id` and `replaces` |
| Tradeoffs | What does it cost, and what if one thing changes? | A sum on each read. Baht: zero in each currency |

### What I'd take to the next problem

- **A promise you can check** with one query is worth more than a clever one
- **"Can it explain itself?"** If a number is questioned, show the rows behind it
- **Who reads and then decides?** That's where the lock goes, and nowhere else
- **Don't convert, round or sum up** when you save

### Where the patterns were

| On the board | Pattern |
|---|---|
| `members` | [Table in the middle](../patterns/02-table-in-the-middle.md) |
| `entries`, and no balance column | [Facts, not totals](../patterns/05-facts-not-totals.md) |
| The list of expenses | [Cursor pages](../patterns/11-cursor-pages.md) |

### Try these with the same six questions

No answers here. Take one, a blank page and a pen.

1. A kirana shop's khata: people buy on credit all month, and pay some of it when the salary comes
2. A flat with one electricity meter and four people, where two were away for half the month

### The finished tables

`GROUPS` is a reserved word in MySQL 8, so the table is called `circles` here. `users` is left out.

```sql
CREATE TABLE circles (                          -- a trip, a flat, a lunch gang
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL
);

CREATE TABLE members (
  circle_id BIGINT NOT NULL,
  user_id   BIGINT NOT NULL,
  left_at   DATETIME,
  PRIMARY KEY (circle_id, user_id),
  KEY (user_id),
  FOREIGN KEY (circle_id) REFERENCES circles(id)
);

CREATE TABLE expenses (                         -- what happened. Never edited
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  circle_id   BIGINT NOT NULL,
  paid_by     BIGINT NOT NULL,
  what        VARCHAR(80) NOT NULL,
  amount      BIGINT NOT NULL,                  -- in paise, or satang
  currency    CHAR(3) NOT NULL DEFAULT 'INR',
  happened_on DATE NOT NULL,
  request_id  VARCHAR(64) NOT NULL UNIQUE,      -- made by the phone
  replaces    BIGINT UNIQUE,                    -- the one this corrects
  created_at  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  KEY feed (circle_id, created_at, id),
  FOREIGN KEY (circle_id) REFERENCES circles(id)
);

CREATE TABLE entries (                          -- each expense adds up to zero
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  expense_id BIGINT NOT NULL,
  circle_id  BIGINT NOT NULL,
  user_id    BIGINT NOT NULL,
  currency   CHAR(3) NOT NULL,
  amount     BIGINT NOT NULL,                   -- + others owe you, − you owe
  KEY balance (circle_id, currency, user_id, amount),
  FOREIGN KEY (expense_id) REFERENCES expenses(id)
);
```

### The code that keeps the promise

`tx` runs everything in one transaction, and undoes it all on an error. My first version of the correction had a bug: it saved the undo rows under the *new* expense. The second correction then undid only half. So test correcting something twice.

```js
function split(total, people) {                // whole paise, nobody loses one
  const each = Math.floor(total / people.length), left = total - each * people.length;
  return people.map((id, i) => [id, each + (i < left ? 1 : 0)]);
}

// e: { circleId, paidBy, what, amount, currency, day, among, requestId, replaces }
async function addExpense(e) {
  try {
    return await tx(async (c) => {
      await c.query('SELECT id FROM circles WHERE id = ? FOR SHARE', [e.circleId]);
      const people = [...new Set([...e.among, e.paidBy])];
      const [[{ n }]] = await c.query(
        `SELECT COUNT(*) AS n FROM members
         WHERE circle_id = ? AND user_id IN (?) AND left_at IS NULL`,
        [e.circleId, people]);
      if (n !== people.length) return { code: 409, error: 'not_a_member' };
      const [x] = await c.query('INSERT INTO expenses SET ?', [{
        circle_id: e.circleId, paid_by: e.paidBy, what: e.what, amount: e.amount,
        currency: e.currency, happened_on: e.day, request_id: e.requestId,
        replaces: e.replaces ?? null }]);
      const rows = split(e.amount, e.among).map(([id, share]) => [id, -share]);
      rows.push([e.paidBy, e.amount]);
      await c.query(
        `INSERT INTO entries (expense_id, circle_id, currency, user_id, amount)
         VALUES ?`,
        [rows.map((r) => [x.insertId, e.circleId, e.currency, ...r])]);
      if (e.replaces) {                        // new rows bring the old one to zero
        await c.query(
          `INSERT INTO entries (expense_id, circle_id, currency, user_id, amount)
           SELECT expense_id, circle_id, currency, user_id, -SUM(amount) FROM entries
           WHERE expense_id = ? AND circle_id = ?
           GROUP BY expense_id, circle_id, currency, user_id`,
          [e.replaces, e.circleId]);
      }
      return { code: 201, id: x.insertId };
    });
  } catch (err) {
    if (err.code !== 'ER_DUP_ENTRY') throw err;
    return err.message.includes('request_id')
      ? { code: 200 } : { code: 409, error: 'already_corrected' };
  }
}

async function leave(circleId, userId) {
  return tx(async (c) => {                     // nobody can add while I look
    await c.query('SELECT id FROM circles WHERE id = ? FOR UPDATE', [circleId]);
    const [owes] = await c.query(
      `SELECT currency, SUM(amount) AS n FROM entries
       WHERE circle_id = ? AND user_id = ? GROUP BY currency HAVING n <> 0`,
      [circleId, userId]);
    if (owes.length) return { code: 409, error: 'settle_first' };
    await c.query(
      'UPDATE members SET left_at = NOW() WHERE circle_id = ? AND user_id = ?',
      [circleId, userId]);
    return { code: 200 };
  });
}
```
