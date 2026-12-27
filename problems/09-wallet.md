---
id: M9
title: Wallet
hard: Money is never lost or counted twice
asks: Design a wallet. People add money from their bank, pay shops, and send money to each other.
---

## Clarify

### 1: Slow down

> Design a wallet. People add money from their bank, pay shops, and send money to each other.
> *Testing: Do I get careful when it's about money?*

It sounds like two lines of code: minus here, plus there. That's what worries me. =="With money, the easy case is easy. So I'd like to know the uncomfortable ones. Can a balance go below zero? And can a payment be taken back?"==

> Never below zero. And nothing is taken back. A refund is a new payment.
> *Testing: Did I ask the two questions that matter?*

"A refund is a new payment." I write that down as he said it. It'll save me a lot.

### 3: What's in, and what's out

=="Is there a limit for each day? And which part does the bank do?"==

> Each user has a daily limit, and can change it. The bank moves the real money, and tells you when it's done. That can take a second, or a day.
> *Testing: Do I hear "or a day"?*

I underline "a day". So there will be money that's on its way, and I need a place for it.

=="How many payments?"== About 200 a second, and most go to a few big shops. I write "few big shops" in red.

### 5: One promise, in a box

=="Money only moves. Whatever leaves one wallet arrives in another. So all wallets together never change, unless the bank brings something in. And no wallet goes below zero."==

> How would you notice if it broke?
> *Testing: Is it a slogan, or can I check it?*

=="With one query, every night: the sum of everything."==

**Moving on:** Never below zero, nothing's undone, and a sum that I can check.

**Rule:** With money, find the sum that must always be the same.

## Entities

### 7: Minus here, plus there

Two boxes, `users` and `wallets`, and an arrow from one wallet to another.

=="What's that arrow? It has an amount, a time and a reason. So it's a thing: a transfer."== I draw it.

> And where does the bank's money come from?
> *Testing: Does my promise have a hole?*

If money just appears in a wallet, my sum isn't the same any more. =="Then the bank is a wallet too. It's ours, and it's the only one that may go below zero. Adding ₹500 is a transfer from the bank's wallet to hers."== The hole is closed, and the sum of everything is always zero.

### 10: A number, or its story?

> She calls: "I had ₹700 yesterday, and now it's ₹310." What do you say?
> *Testing: Can my design explain itself?*

=="I need every movement, not only the result."== So under each transfer there are two `entries`: minus ₹390 for her, plus ₹390 for the shop. That's [Facts, not totals](../patterns/05-facts-not-totals.md).

**Moving on:** Wallets, transfers, and two entries for each. The bank is a wallet like the others.

**Rule:** If something comes from outside, give the outside a row too.

## Endpoints

### 13: Paying

`POST /transfers {to, amount}`, `POST /topups`, `GET /wallet`, and a list of movements.

> She pays the shop, and the phone shows an error. Did it work?
> *Testing: What does she do next?*

She taps again. Of course she does. =="So each payment has a key, made when she opens the screen, not when she taps. The second tap has the same key, and gets the first answer."== An [Idempotency key](../patterns/09-idempotency-key.md).

> And the same key with another amount?
> *Testing: Do I check, or do I trust the key?*

=="Then the app has a bug, and I say so: 422. I don't pay, and I don't pretend that I did."==

### 17: Her limit

`PUT /wallet/limit`. She can change it, and so can support, on the phone with her.

=="Both may have the page open. So it needs a version, and the second one gets 412."== It's a [Version check](../patterns/08-version-check.md).

> Would you do that for the balance too?
> *Testing: Do I use one tool for everything?*

I nearly say yes. =="No. A limit is changed by two people, once a year. The balance of a big shop changes a hundred times a second. With a version, almost everyone would lose, and try again, and lose."== So the settings get a version, and the money gets a lock.

**Moving on:** A key for each payment, a version for settings, and a clear 422.

**Rule:** Rare and human: a version. Often and quick: a lock.

## Tables

### 20: The three lines

`wallets` has a `balance`. `transfers` has from, to, amount and the key. `entries` has the wallet and an amount.

And the code: read her balance. If it's enough, take the amount away. Add it to the shop.

> She has ₹1,000. Her two phones pay ₹800 each, together.
> *Testing: Do I read and then write?*

### 22: Lock, look, move

=="Both read 1,000, and both pay. She has spent 1,600."== I shake my head at my own board.

=="I lock her wallet *first*. Then I read, decide, and write. The second phone waits, reads 200, and gets 'not enough'."== I tried it: 50 payments of ₹100 at once, from ₹1,000. Ten worked.

The balance stays as a column, but it's a copy. It changes in the same transaction as the entries, and if they ever differ, the entries win. And I add `CHECK (balance >= 0)`, for the day when I make a mistake.

**My mistake:** Read, then write. I knew better, and my hand was faster than my head.

### 26: Whole paise

> What type is the amount?
> *Testing: Do I know why it isn't a decimal number?*

=="A whole number, in paise. In a float, 0.1 plus 0.2 isn't exactly 0.3, and after a million payments, someone gets a letter from the auditor."==

The key is unique *for each wallet*: `(from_wallet, idem_key)`. Otherwise someone else's key could show her my payment.

### 28: Money on its way

For adding money, I write a row in `topups` first: `pending`. Then I ask the bank.

=="Her balance doesn't change until the bank says yes. If I showed it earlier, she'd spend it, and then the bank might say no."==

And indexes: `(wallet_id, id)` on entries, for her list.

**Moving on:** One lock, two entries, whole paise, and nothing counted before it's there.

**Rule:** Lock first, then look. And don't count money that hasn't arrived.

## Failures

### 31: Two people pay each other

> Asha sends Bala ₹10. In the same moment, Bala sends Asha ₹10.
> *Testing: What do I lock, and in which order?*

I draw it. Asha's payment locks Asha, and then wants Bala. Bala's locks Bala, and wants Asha. =="Each holds what the other needs. That's a deadlock."==

=="So I always lock the lower id first, no matter who pays."== A hundred pairs paid each other at once. All 200 payments worked, with no deadlock.

### 33: The bank says it twice

> The bank's message arrives ten times.
> *Testing: Is she rich now?*

=="I move the top-up from pending to paid. Only the first one changes a row, and only that one makes a transfer."== And the transfer has a key too, `topup-88`. Two guards, because it's money.

### 35: Halfway

- **Between minus and plus:** they're in one transaction, so there's no "between". I cut the connection after each of the seven steps, and nothing was left behind
- **Between us and the shop's cash desk:** the shop must hear about it. I save a message in the same transaction, in an [Outbox](../patterns/10-outbox.md). If it arrives twice, it has the transfer's id

### 37: A day later

> The bank said nothing for a day. What does she see?
> *Testing: Do I leave her alone with it?*

=="She sees 'on its way: ₹500', not a smaller balance and not an error. And a job asks the bank about everything that's been pending for more than a few minutes. I never decide by myself that it failed."== If I did, and the money came after all, I'd have it, and she wouldn't.

### 39: The big shop

There's my red note. Everyone who pays that shop has to wait at *its* row. =="I measured a bit over 500 payments a second to one shop. We need 200, so it's fine today. On a festival day, maybe not."==

=="But why do I lock the shop at all? I'm only *adding*. It can't go below zero by receiving. So for big shops I write the entry, and add up their balance every few seconds."== That was about 2,500 a second. The shop's number is a little late, and I'd tell them.

**Moving on:** Opposite ways, twice, halfway, late and crowded. And after 2,000 random payments, the sum of everything was still zero.

**Rule:** Lock in one order. And lock only the side that can say no.

## Tradeoffs

### 40: What does it cost?

=="Three rows for each payment, and two updates. That's the price of being able to explain every paisa."==

=="And the balance is a copy, so every night I compare it with the entries. If one is wrong, I stop that wallet and call a person. I don't repair money quietly."==

### 42: The cab

> A cab ride. When it starts, we don't know the price. But the driver wants to be sure that he's paid.
> *Testing: Does the design bend, or does it break?*

I wipe the bottom. What **stays**: =="Transfers with two entries, and nothing below zero."==

The quick fix: take ₹500 at the start, and give back the rest at the end.

> The ride costs ₹320. Look at her list of movements.
> *Testing: Is a wrong story OK, if the sum is right?*

### 44: Promised, not paid

Minus 500, plus 180. =="She never paid 500. I've written down something that didn't happen. And if the cab never comes, and my server is down, her money is gone until someone notices."==

My second try is a column on the wallet, `held`. But with two cabs, which part belongs to which?

=="Money that's promised but not paid is a thing of its own: a *hold*. It has an amount, and a time when it ends."== The balance doesn't change. What changes is what she can *spend*: the balance, minus her open holds.

At the end, the hold is taken, and one normal transfer of ₹320 is made, in the same transaction. Her list shows one line, and it's true.

> And if the cab never comes?
> *Testing: Does somebody have to clean up?*

=="No. I only count holds that haven't ended. After an hour it simply stops counting."== I tested both. When the ride ended, she could spend the ₹180 at once. When the cab never came, she could spend it all.

**My mistake:** I used a payment to say "maybe".

### 45: Thirty seconds to finish

=="The promise is: money only moves. Each transfer has a minus and a plus, and all wallets together are zero, even with the bank. I lock first, then look, always in the same order. A key stops the second tap. A hold is a promise that ends by itself. What I pay for that is three rows for each payment, and a check every night."==

**Moving on:** With more time, I'd talk about who may look at this table. With money, that's half the work.

**Rule:** Write down only what happened. A "maybe" gets its own row, with an end time.

## After

### The framework, filled in

| Step | I asked myself | My answer here |
|---|---|---|
| Clarify | What must never go wrong? | Money that appears or disappears, or a balance below zero |
| Entities | What are the things, and how many of each? | A transfer with two entries. The bank is a wallet too |
| Endpoints | Who calls it, and what does the loser get? | The same key: the same answer. Another amount: `422` |
| Tables | Which rule keeps the promise? | Lock, look, move. The entries are the truth |
| Failures | What if it's two at once, twice, halfway or late? | Lower id first, pending → paid once, ask the bank, never guess |
| Tradeoffs | What does it cost, and what if one thing changes? | Three rows for each payment. A cab: a hold |

### What I'd take to the next problem

- **Find the sum that never changes,** and check it every night
- **Give the outside a row,** so that nothing appears from nowhere
- **Which side can say no?** Only that side needs the lock
- **"Maybe" isn't "minus".** Keep promises and facts apart

### Where the patterns were

| On the board | Pattern |
|---|---|
| `entries`, and the balance as a copy | [Facts, not totals](../patterns/05-facts-not-totals.md) |
| `version`, for the daily limit | [Version check](../patterns/08-version-check.md) |
| `idem_key`, for each wallet | [Idempotency key](../patterns/09-idempotency-key.md) |
| `outbox`, for the shop | [Outbox](../patterns/10-outbox.md) |

### Try these with the same six questions

No answers here. Take one, a blank page and a pen.

1. A chit fund: 20 people pay in every month, and one of them gets the whole pot
2. A metro card: the gate must open in under a second, even when the network is down

### The finished tables

`users` is left out. Checking the daily limit is one more sum over `entries`, under the same lock.

```sql
CREATE TABLE wallets (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id      BIGINT NOT NULL UNIQUE,
  balance      BIGINT NOT NULL DEFAULT 0,       -- a copy of the sum of its entries
  can_go_minus TINYINT NOT NULL DEFAULT 0,      -- only our own bank wallet
  daily_limit  BIGINT NOT NULL DEFAULT 10000000,
  version      INT NOT NULL DEFAULT 1,          -- for the settings, not the money
  CHECK (balance >= 0 OR can_go_minus = 1)
);

CREATE TABLE transfers (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  from_wallet BIGINT NOT NULL,
  to_wallet   BIGINT NOT NULL,
  amount      BIGINT NOT NULL CHECK (amount > 0),   -- in paise
  idem_key    VARCHAR(64) NOT NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY one_tap (from_wallet, idem_key)
);

CREATE TABLE entries (                          -- the truth. Only ever added
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  transfer_id BIGINT NOT NULL,
  wallet_id   BIGINT NOT NULL,
  amount      BIGINT NOT NULL,                  -- − out, + in
  KEY (wallet_id, id),
  FOREIGN KEY (transfer_id) REFERENCES transfers(id)
);

CREATE TABLE topups (                           -- money on its way from a bank
  id        BIGINT AUTO_INCREMENT PRIMARY KEY,
  wallet_id BIGINT NOT NULL,
  amount    BIGINT NOT NULL,
  status    VARCHAR(8) NOT NULL DEFAULT 'pending'
);

CREATE TABLE holds (                            -- promised, but not paid yet
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  wallet_id  BIGINT NOT NULL,
  amount     BIGINT NOT NULL,
  idem_key   VARCHAR(64) NOT NULL,
  status     VARCHAR(8) NOT NULL DEFAULT 'open',    -- open, taken, dropped
  expires_at DATETIME(3) NOT NULL,
  UNIQUE KEY one_hold (wallet_id, idem_key),
  KEY (wallet_id, status, expires_at)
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
const BANK = 1;                                // our own wallet, for outside money

const lock = async (c, ids) => (await c.query( // always the lower id first
  'SELECT * FROM wallets WHERE id IN (?) ORDER BY id FOR UPDATE', [ids]))[0];

async function free(c, wallet) {               // what she can really spend
  const [[{ held }]] = await c.query(
    `SELECT COALESCE(SUM(amount), 0) AS held FROM holds
     WHERE wallet_id = ? AND status = 'open' AND expires_at > NOW(3)`, [wallet.id]);
  return wallet.can_go_minus ? Infinity : wallet.balance - Number(held);
}

async function pay(c, from, to, amount, key) { // inside a transaction
  const both = await lock(c, [from, to]);
  if (both.length !== 2) return { code: 404 };
  const [[done]] = await c.query(
    'SELECT * FROM transfers WHERE from_wallet = ? AND idem_key = ?', [from, key]);
  if (done) {                                  // the same tap, or a reused key?
    const same = done.to_wallet === to && done.amount === amount;
    return same ? { code: 200, id: done.id } : { code: 422 };
  }
  if (await free(c, both.find((w) => w.id === from)) < amount) {
    return { code: 409, error: 'not_enough' };
  }
  const [t] = await c.query(
    `INSERT INTO transfers (from_wallet, to_wallet, amount, idem_key)
     VALUES (?, ?, ?, ?)`, [from, to, amount, key]);
  await c.query('INSERT INTO entries (transfer_id, wallet_id, amount) VALUES ?',
    [[[t.insertId, from, -amount], [t.insertId, to, amount]]]);
  await c.query(
    'UPDATE wallets SET balance = balance + IF(id = ?, ?, ?) WHERE id IN (?)',
    [from, -amount, amount, [from, to]]);
  await c.query('INSERT INTO outbox (topic, body) VALUES (?, ?)',
    ['money_moved', JSON.stringify({ transferId: t.insertId })]);
  return { code: 201, id: t.insertId };
}

const transfer = (from, to, amount, key) => tx((c) => pay(c, from, to, amount, key));

async function bankPaid(topupId) {             // the bank says yes, maybe twice
  return tx(async (c) => {
    const [r] = await c.query(
      "UPDATE topups SET status = 'paid' WHERE id = ? AND status = 'pending'",
      [topupId]);
    if (r.affectedRows === 0) return 'repeat';
    const [[t]] = await c.query(
      'SELECT * FROM topups WHERE id = ? FOR SHARE', [topupId]);
    await pay(c, BANK, t.wallet_id, t.amount, `topup-${topupId}`);
    return 'added';
  });
}

async function hold(walletId, amount, key, minutes) {   // a cab: up to ₹500
  return tx(async (c) => {
    const [w] = await lock(c, [walletId]);
    const [[done]] = await c.query(
      'SELECT id FROM holds WHERE wallet_id = ? AND idem_key = ?', [walletId, key]);
    if (done) return { code: 200, id: done.id };
    if (await free(c, w) < amount) return { code: 409, error: 'not_enough' };
    const [h] = await c.query(
      `INSERT INTO holds (wallet_id, amount, idem_key, expires_at)
       VALUES (?, ?, ?, NOW(3) + INTERVAL ? MINUTE)`,
      [walletId, amount, key, minutes]);
    return { code: 201, id: h.insertId };
  });
}

async function capture(holdId, to, amount) {   // the ride cost ₹320
  const [[h]] = await db.query('SELECT * FROM holds WHERE id = ?', [holdId]);
  if (!h || amount > h.amount) return { code: 409, error: 'more_than_held' };
  return tx(async (c) => {
    await lock(c, [h.wallet_id, to]);
    await c.query(                             // the rest is free again, at once
      "UPDATE holds SET status = 'taken' WHERE id = ? AND status = 'open'", [holdId]);
    const r = await pay(c, h.wallet_id, to, amount, `hold-${holdId}`);
    if (r.code >= 400) throw new Error(r.error || r.code);    // undo everything
    return r;
  });
}

async function setLimit(walletId, limit, seenVersion) {
  const [r] = await db.query(
    `UPDATE wallets SET daily_limit = ?, version = version + 1
     WHERE id = ? AND version = ?`, [limit, walletId, seenVersion]);
  return r.affectedRows === 1 ? 200 : 412;
}
```
