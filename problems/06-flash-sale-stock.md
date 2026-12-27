---
id: M6
title: Flash sale stock
hard: 100 phones, 10,000 buyers, one second
asks: Design a flash sale. At 12:00, 100 phones go on sale at half price. Ten thousand people are waiting.
---

## Clarify

### 1: What makes it a flash sale?

> Design a flash sale. At 12:00, 100 phones go on sale at half price. Ten thousand people are waiting.
> *Testing: Do I see what's special here?*

It's a shop with one product. The special thing is the *second*. =="All ten thousand tap at 12:00:00, and 9,900 of them have to hear no. So most of my work is saying no, quickly and fairly."==

He smiles, so I'm on the right road.

### 3: What's in, and what's out

=="How many can one person buy? And do they pay at once, or first get the phone and then pay?"==

> One each. They get it first, and then have a few minutes to pay.
> *Testing: Do I find the gap between getting and paying?*

"A few minutes" means that a phone can be taken and not sold. I choose five minutes, and draw a small clock next to it.

Delivery, search and the rest of the shop stay out.

### 5: One promise, in a box

=="We never sell more than 100 phones, and nobody gets two."==

> And if the page is slow?
> *Testing: Do I know what matters less?*

=="Slow for some seconds is bad. Selling 130 phones is worse, because then I have to call 30 people."== I write "slow is OK, wrong isn't" under the box.

**Moving on:** One product, one second, a promise with two halves. Size: 10,000 at once.

**Rule:** Say what may be slow, so you know what mustn't be wrong.

## Entities

### 7: A number, or 100 rows?

> Will you make a row for each phone?
> *Testing: Do I choose, or do I copy the cinema?*

In a cinema, seat F12 is different from F13. =="These phones are all the same. Nobody asks for phone number 37. So it's a number on the sale: `stock_left`."==

### 9: What does a buyer have?

After she taps, and before she pays, what does she have? Not an order. Not nothing.

=="She has a *claim*. One of the hundred is hers, for five minutes."== I draw `claims`, with a status: held, paid or lost. When it's paid, it becomes an order in the normal shop, and that's outside my part.

**Moving on:** A sale with a number, and claims. Small, and I like that.

**Rule:** If they're all alike, count. If each is different, a row for each.

## Endpoints

### 13: Two calls

`POST /sales/:id/claims`, then `POST /claims/:id/payments`, with a key.

The first one has many answers, and I write them all: `201` it's yours, for five minutes. `409` sold out. `403` not yet, it's 11:59.

> The app has a countdown. Why do you need "not yet"?
> *Testing: Do I trust the phone's clock?*

=="Because someone will call my API without the app. The time is checked on my side, with the database's clock."==

### 17: How does she know?

> Ten thousand people are staring at a button. How do they know if there's anything left?
> *Testing: Do I make my own traffic?*

If each app asks once a second, that's 10,000 more requests a second, only for looking. =="So the answer to the tap is the answer. The page itself shows a stock that may be two seconds old, from a cache. It's a hint, and it never decides."==

**Moving on:** One call that decides, one that takes money, and looking costs almost nothing.

**Rule:** Separate looking from taking. Looking can be old and cheap.

## Tables

### 20: Look, then take

I write the code for a claim on the board. Read `stock_left`. If it's more than 0, insert a claim, and lower it by one.

> Go on. Ten thousand people run these three lines.
> *Testing: Will I see the gap myself?*

### 22: Take, if there's one left

I see it as soon as I say it slowly. =="Hundreds of them read '100' before anyone has written. Then they all insert."==

=="So I lock the sale's row first. Then I read, decide, insert and lower it, and let go. It's a queue, and inside it everything is simple."== A few milliseconds each, and no bank inside.

I also add a last line of defence: `CHECK (stock_left >= 0)`. If I ever make a mistake, the database refuses.

**My mistake:** I read a number and then used it, as if I were alone.

### 25: One each

> A man writes a small script. It taps 50 times.
> *Testing: Which rule stops him?*

=="A unique rule on `(sale_id, user_id)`. The second insert fails, his transaction is undone, the stock too, and he gets back the claim he already has."== I tried 20 taps at once: one phone.

If he makes 50 *accounts*, my table can't see it. I say that too. =="That's for login and phone numbers, not for this table."==

### 28: Who else needs to know?

When she's paid, the warehouse must pack a phone. If I call it directly and it's slow, my queue stops.

=="A message in the same transaction, in an [Outbox](../patterns/10-outbox.md). A worker sends it."== And indexes: `(status, hold_exp)` finds holds that are over.

**Moving on:** A short queue at one row, a unique rule for each person, and nothing slow inside.

**Rule:** One busy row is fine, if everyone holds it for only a few milliseconds.

## Failures

### 31: Ten thousand at one row

> How long does your queue take?
> *Testing: Do I have a number, or a feeling?*

=="Each claim waits for the one before to reach the disk. On my small machine that's about 1,000 a second."== So 10,000 people need some ten seconds. Not good for a flash sale.

But only the first hundred need the queue. =="After that, I look before I join it: is it zero already? That's a plain read, with no lock. Saying 'sold out' that way is about ten times as fast."==

And in front of the database, each app server can count too. =="After the first few hundred, it says no from memory, and doesn't ask at all."== I ran all 10,000 on 2 CPUs, without that counter: 100 phones, 4 seconds.

### 33: Everything stands still

> I ran your code with 60 connections. It stopped. No error, no CPU, nothing.
> *Testing: Do I know my own tools?*

I go cold. Then I look at my code. Inside the transaction, when it's sold out, I call a small helper that looks up her claim. And that helper takes a *new* connection from the pool.

=="Sixty people are inside a transaction, and each has one connection. Each asks for a second one. There are none left, so all of them wait, for ever."== The database is fine. My pool is locked against itself.

=="Inside a transaction, I only use *its* connection. The lookup moves outside, after it's finished."==

(A true story. It happened while this page was being tested.)

**My mistake:** I asked the pool for a second connection while I was holding the first.

### 35: Twice, and halfway

- **She pays twice:** the same key gives the same payment. A second tab has another key, but her claim isn't `held` any more, so it's refunded
- **The bank says "paid" ten times:** the first one counts, and nine change nothing. One message for the warehouse, not ten
- **My server stops:** the claim and the stock are one transaction. I cut it after each step, and nothing was left behind

### 38: She doesn't pay

> Twenty people never pay. What about their phones?
> *Testing: Do they come back, exactly once?*

=="A job finds holds that are over, and moves them from held to lost. Only if that changed a row does the stock go up by one."== It's [Hold and expire](../patterns/07-hold-and-expire.md), with a number.

And if her money comes in that same moment? Both want a claim that's still `held`, so one of them wins. I raced them 200 times: either she had the phone, or it was back on sale with a refund. Never both.

**Moving on:** The rush, my own pool, repeats, crashes and people who walk away.

**Rule:** In a rush, say no early and cheaply. And never wait for a second connection while holding one.

## Tradeoffs

### 40: What does it cost?

=="Everything goes through one row. For 100 phones that's right. For a lakh of different products, each has its own row, so they don't disturb each other. For a lakh of the *same* product, I'd split the number into ten rows of 10,000."==

> Why not do it all in Redis?
> *Testing: Do I know what I'd lose?*

=="It counts much faster. But if it restarts, it may forget the last second. I'd let it guard the door, and let MySQL say who has a phone."== I've only reasoned about that one, not measured it.

### 42: The second rush

> At 12:05, twenty phones come back. What happens?
> *Testing: Does the design bend, or does it break?*

I see it at once: everybody who's still tapping. The luckiest gets it, not the one who came first. He says: "We want it fair. Whoever came first."

I wipe the bottom. What **stays**: =="The number, one claim for each person, and the hold."==

The quick fix: when a phone comes back, send a message to everyone who missed it.

> Then 9,900 people tap again.
> *Testing: Did I fix it, or did I repeat it?*

### 44: A place in the line

=="Fair means that someone is *next*. And I don't know who, because I never wrote down who came. A place in the line has no home yet."==

I don't even need a new table. =="A claim can also be 'waiting'. Its id is its place."== When a hold ends, the phone doesn't go back on sale. In the same transaction, it goes to the first one waiting, with a fresh five minutes and a message: it's your turn.

How long is the line? =="Two hundred is enough for a hundred phones. After that I say sold out, and nobody waits for nothing."==

My first version *counted* the people in line before letting one in. In my test, 9,900 got in, because all of them counted zero. =="It's the same mistake as with the stock. So the line has a number too, `line_left`, on the same row, under the same lock."==

I ran it again: 100 held, 200 waiting, 9,700 heard no.

**My mistake:** I counted first and inserted later, twenty minutes after I had fixed exactly that.

### 45: Thirty seconds to finish

=="The promise is: never more than 100, and one each. Everyone who has a chance goes through one short queue at one row. Everyone else hears no before it. A claim lasts five minutes, and then the phone goes to the next in line. What I pay for that is one busy row, and a job that ends the holds."==

**Moving on:** With more time, I'd ask about people with 50 accounts. That's the real enemy of a fair sale.

**Rule:** If it has to be fair, write down who came, and when.

## After

### The framework, filled in

| Step | I asked myself | My answer here |
|---|---|---|
| Clarify | What must never go wrong? | 101 phones sold, or two for one person |
| Entities | What are the things, and how many of each? | A number, and one claim for each person |
| Endpoints | Who calls it, and what does the loser get? | Yours, sold out, or not yet. Looking is separate |
| Tables | Which rule keeps the promise? | A lock on the sale's row, and `UNIQUE (sale_id, user_id)` |
| Failures | What if it's two at once, twice, halfway or late? | A short queue, one transaction, give back once |
| Tradeoffs | What does it cost, and what if one thing changes? | One busy row. Fair: a claim can be `waiting` |

### What I'd take to the next problem

- **Most people hear no.** Make that the fastest path
- **A few milliseconds** in a queue is fine. A bank, an SMS or a second connection isn't
- **Counting first** is the same mistake, in every new place
- **Say what your table can't see,** such as one man with 50 accounts

### Where the patterns were

| On the board | Pattern |
|---|---|
| `held`, `hold_exp`, and passing it on | [Hold and expire](../patterns/07-hold-and-expire.md) |
| `idem_key` on payments | [Idempotency key](../patterns/09-idempotency-key.md) |
| `outbox`, for the warehouse and "your turn" | [Outbox](../patterns/10-outbox.md) |

### Try these with the same six questions

No answers here. Take one, a blank page and a pen.

1. Darshan tickets for a festival day: 5,000 places, free, and one for each family
2. A government form with 500 places, where the first 500 *complete* forms win

### The finished tables

`users` is left out, because nothing hard happens there.

```sql
CREATE TABLE sales (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  item       VARCHAR(80) NOT NULL,
  starts_at  DATETIME(3) NOT NULL,
  stock_left INT NOT NULL,
  line_left  INT NOT NULL DEFAULT 200,         -- places in the waiting line
  CHECK (stock_left >= 0)
);

CREATE TABLE claims (                           -- one person's phone, held or paid
  id       BIGINT AUTO_INCREMENT PRIMARY KEY,
  sale_id  BIGINT NOT NULL,
  user_id  BIGINT NOT NULL,
  status   VARCHAR(8) NOT NULL DEFAULT 'waiting',  -- waiting, held, paid, lost
  hold_exp DATETIME(3),                         -- NULL while waiting
  UNIQUE KEY one_each (sale_id, user_id),
  KEY line (sale_id, status, id),
  KEY (status, hold_exp),
  FOREIGN KEY (sale_id) REFERENCES sales(id)
);

CREATE TABLE payments (
  id       BIGINT AUTO_INCREMENT PRIMARY KEY,
  claim_id BIGINT NOT NULL,
  idem_key VARCHAR(64) NOT NULL UNIQUE,
  status   VARCHAR(10) NOT NULL DEFAULT 'pending',
  FOREIGN KEY (claim_id) REFERENCES claims(id)
);

CREATE TABLE outbox (
  id       BIGINT AUTO_INCREMENT PRIMARY KEY,
  topic    VARCHAR(40) NOT NULL,
  body     JSON NOT NULL,
  next_try DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  sent_at  DATETIME(3),
  KEY (sent_at, next_try)
);
```

### The code that keeps the promise

`tx` runs everything in one transaction, and undoes it all on an error. If a deadlock (1213) comes back, try again. I tested this code with crowds, races, repeats and a server that stops after each step.

```js
const HOLD = 'NOW(3) + INTERVAL 5 MINUTE';

async function claim(saleId, userId) {
  const [[s]] = await db.query(                // a quick look, with no lock
    `SELECT starts_at <= NOW(3) AS open, stock_left + line_left AS room
     FROM sales WHERE id = ?`, [saleId]);
  if (!s) return { code: 404 };
  if (!s.open) return { code: 403, error: 'not_started' };
  if (s.room === 0) return mine(saleId, userId);
  try {
    const r = await tx(async (c) => {
      const [[now]] = await c.query(           // one phone at a time, from here
        'SELECT stock_left, line_left FROM sales WHERE id = ? FOR UPDATE', [saleId]);
      const got = now.stock_left > 0;
      if (!got && now.line_left === 0) return null;
      const [r] = await c.query(
        `INSERT INTO claims (sale_id, user_id, status, hold_exp)
         VALUES (?, ?, ?, ${got ? HOLD : 'NULL'})`,
        [saleId, userId, got ? 'held' : 'waiting']);
      const left = got ? 'stock_left' : 'line_left';
      await c.query(`UPDATE sales SET ${left} = ${left} - 1 WHERE id = ?`, [saleId]);
      return { code: got ? 201 : 202, id: r.insertId };
    });
    return r || mine(saleId, userId);          // outside: it needs its own connection
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return mine(saleId, userId);   // tapped twice
    throw err;
  }
}

async function mine(saleId, userId) {
  const [[m]] = await db.query(
    'SELECT id, status FROM claims WHERE sale_id = ? AND user_id = ?',
    [saleId, userId]);
  return m ? { code: 200, ...m } : { code: 409, error: 'sold_out' };
}

async function endHold(claimId) {              // give it to the next in line
  return tx(async (c) => {
    const [[s]] = await c.query(
      `SELECT id FROM sales
       WHERE id = (SELECT sale_id FROM claims WHERE id = ?) FOR UPDATE`, [claimId]);
    const [r] = await c.query(
      `UPDATE claims SET status = 'lost'
       WHERE id = ? AND status = 'held' AND hold_exp < NOW(3)`, [claimId]);
    if (r.affectedRows === 0) return 'nothing';
    const [[next]] = await c.query(
      `SELECT id, user_id FROM claims WHERE sale_id = ? AND status = 'waiting'
       ORDER BY id LIMIT 1 FOR UPDATE`, [s.id]);
    if (!next) {
      await c.query(
        'UPDATE sales SET stock_left = stock_left + 1 WHERE id = ?', [s.id]);
      return 'back on sale';
    }
    await c.query(
      `UPDATE claims SET status = 'held', hold_exp = ${HOLD} WHERE id = ?`,
      [next.id]);
    await tell(c, 'your_turn', { claimId: next.id, userId: next.user_id });
    return 'passed on';
  });
}

const tell = (c, topic, body) => c.query(
  'INSERT INTO outbox (topic, body) VALUES (?, ?)', [topic, JSON.stringify(body)]);

async function paid(paymentId) {               // the bank says yes, maybe twice
  return tx(async (c) => {
    const [p] = await c.query(
      "UPDATE payments SET status = 'paid' WHERE id = ? AND status = 'pending'",
      [paymentId]);
    if (p.affectedRows === 0) return 'repeat';
    const [r] = await c.query(
      `UPDATE claims SET status = 'paid' WHERE status = 'held'
       AND id = (SELECT claim_id FROM payments WHERE id = ?)`, [paymentId]);
    const ok = r.affectedRows === 1;
    if (!ok) {
      await c.query(
        "UPDATE payments SET status = 'refund_due' WHERE id = ?", [paymentId]);
    }
    await tell(c, ok ? 'pack_phone' : 'refund', { paymentId });
    return ok ? 'yours' : 'refund';
  });
}
```
