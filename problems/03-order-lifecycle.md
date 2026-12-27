---
id: M3
title: Order lifecycle
hard: Moves, cancelling and late news
asks: Design the life of an online order, from placed to delivered. It can be cancelled, and it can come back.
---

## Clarify

### 1: Whose steps are these?

> Design the life of an online order, from placed to delivered. It can be cancelled, and it can come back.
> *Testing: Do I ask who's involved?*

It sounds like a list of words: placed, packed, shipped. But somebody *does* each of them, so I ask: =="Who moves an order? The customer, our warehouse, the courier?"==

> All three. And the courier is another company. They send us news by HTTP.
> *Testing: Will I trust that news?*

Three groups of people, and one of them isn't ours. I write it down, because messages from outside can be late, doubled or missing.

### 3: What's in, and what's out

=="Until when can someone cancel? And is paying part of this?"==

> Until it leaves the warehouse. It's already paid, but a cancelled order must be refunded.
> *Testing: Do I hear the "but"?*

A refund happens in another system. I write "refund" with an arrow going out of the board.

=="How many orders a day?"== About a lakh. I note it, but for now it isn't the hard part.

### 5: One promise, in a box

What would be really bad? She gets her money back, *and* the parcel.

=="An order is never both shipped and cancelled. It moves only in allowed steps. And everyone who must know about a step hears about it."==

**Moving on:** I know who moves it, until when, and what must never happen.

**Rule:** Ask who makes each move, and which of them you don't control.

## Entities

### 7: One word, or three switches?

I draw an order. Then I start adding `is_packed`, `is_shipped`, `is_cancelled`.

> How many combinations is that?
> *Testing: Do I see the impossible ones?*

Eight, and most make no sense: shipped *and* cancelled, shipped but never packed. =="If a mistake can be written down, some day it will be. One status can only be one thing."== I cross out the switches, and write a single word.

**My mistake:** Three yes-or-no columns for one fact.

### 10: The road

I draw the states as a road: placed → packed → shipped → delivered. And one exit, `cancelled`, only from the first two.

=="That picture is my design. If an arrow isn't here, the move doesn't exist."== It's a [State machine](../patterns/03-state-machine.md).

I also draw a box for history. The status says where it is. The history says how it got there, and support will ask for that every day.

**Moving on:** One status, a road with one exit, and a history.

**Rule:** Draw the arrows. A move that isn't drawn isn't allowed.

## Endpoints

### 13: One call for everything?

I write `PATCH /orders/:id {status}`. One call, and it can do every step.

> I'm a customer. I send {"status": "delivered"}, and then I ask for a refund.
> *Testing: Is my API about data, or about actions?*

### 16: Name the action

=="Then anyone could write anything. So I don't let them send a *status*. They send an *action*, and I decide what it means."== `POST /orders/:id/cancel`, `/pack`, `/ship`. For each action I know who may do it, and from where.

Two different "no"s: `403` means *you* may never do this. `409` means not *now*, it has already left.

The courier gets its own door, `POST /courier/news`. =="They report what has already happened. I can't answer 'not allowed' to a fact. I can only decide what I do with it."==

**My mistake:** I opened the status column to the whole world.

**Moving on:** Actions for our people, news from outside, and a reason for each "no".

**Rule:** Let people ask for an action. Never let them write the status.

## Tables

### 20: The moves are data

`orders` has a status. `order_events` has the order, from, to, by whom, and when.

Where do the rules live? Not in ten `if`s. =="In one small table in the code: each action, from where, to where, and who."== One function reads it, and that's the only place that changes a status. A new step is a new line.

### 23: She moves house

> The customer wants to change her address. Support has the same order open, and is fixing a spelling mistake in it.
> *Testing: Do I know when it's not about states?*

Both read the old address. Both save. The second one wins, and the first change is gone.

=="This isn't a move, it's an edit. So the order gets a version number. You send back the version you saw. If it's not the same any more, you get 412, and the new address to look at."== That's a [Version check](../patterns/08-version-check.md).

And after it's packed, the address can't change at all, since the label is printed. So that needs the status too.

### 26: Who has to hear?

When it's cancelled, the money goes back. When it ships, she gets a message.

I write: change the status, then call the refund service.

> The refund service is down for ten minutes.
> *Testing: Do I tie my order to somebody else's bad day?*

=="Then either my cancel fails, or the refund is lost. So I save a message in the same transaction, in an [Outbox](../patterns/10-outbox.md). A worker sends it, and tries again until it works."==

I add three indexes: `(status, updated_at)` for orders that are stuck, the order on `order_events`, and `(sent_at, next_try)` for the worker.

**Moving on:** One function changes the status, writes the history and leaves the message, all in one transaction.

**Rule:** A status, its history and its message are saved together, by one function.

## Failures

### 30: Ship and cancel, together

> The warehouse taps Ship. In the same second, she taps Cancel.
> *Testing: Can I follow two people through my own code?*

I draw two lines. Both read "packed". Ship is allowed from packed. So is cancel. Both go on, and I have a parcel in a van and a refund on its way.

=="So I lock the order's row before I read it. The second one waits, then reads the *new* status, and gets 409."== The row exists, so there's something to lock.

I ran it 200 times. About half the time it was shipped, and about half it was cancelled. Never both. And each time, exactly one message was waiting.

### 33: The same news, twice

=="The second 'ship' finds it already shipped. What he wanted is true, so he gets 200, and nothing is written."== 20 taps at once made one line of history, and one message.

That "one message" matters. Otherwise she'd get 20 SMS.

### 35: News in the wrong order

> The courier sends "shipped" and "delivered". They arrive the other way round.
> *Testing: Do I believe the last thing I hear?*

If the last news wins, a delivered parcel goes back to "shipped", and she calls us. =="So news may only move it *forward* on the road. 'Shipped' after 'delivered' is late, and I ignore it."== I shuffled the news for 100 parcels. All of them ended as delivered.

> And "shipped", for an order that's cancelled?
> *Testing: What do I do with a fact that can't be true?*

=="`cancelled` isn't on the road, so nothing changes. But something is wrong in the real world: a parcel is on its way that shouldn't be. So a person has to look at it."==

### 38: News that never comes

> The courier loses one. No news at all.
> *Testing: Do I notice silence?*

No code runs when nothing happens. =="So I look for it. Once an hour: what's been 'shipped' for more than seven days?"== That's what the index is for. Among a lakh of parcels, it took well under a millisecond.

**Moving on:** Two at once, twice, out of order, and silence. All of them go through the same small function.

**Rule:** News from outside may only move things forward. And check for silence.

## Tradeoffs

### 40: Everything through one door

=="The cost is that every change must use my function. If someone fixes a status by hand in the database, there's no history and no message."== I'd rather give support a button for the odd cases than access to the table.

=="Locking the order costs very little, because only moves of the *same* order wait."== On my machine, different orders made about 2,000 moves a second. He asked for a lakh a day, which is about one a second.

### 42: Two parcels

> She orders a phone and a sofa. The phone leaves today, and the sofa next week.
> *Testing: Does the design bend, or does it break?*

I wipe the bottom. What **stays**: =="The road, the one function, the history and the messages."==

The quick fix is a new state: `partly_shipped`.

> The phone is delivered, the sofa is packed, and she cancels the sofa.
> *Testing: How many states will I need?*

### 44: What really moves?

Partly delivered, partly cancelled, partly packed? =="That's not a state any more, that's a sentence."== With three parcels, I'd need dozens.

=="I've asked the wrong thing to move. An order doesn't travel. A *parcel* does."== I draw `parcels`. The status moves there, and so does the history. The order has no status. What she sees, "1 of 2 delivered", is worked out from its parcels.

Cancelling an order now means: cancel each parcel that hasn't left, and refund only those. I tested it with three parcels and one already shipped. Two were cancelled, two refunds were waiting, and she was told that one is on its way.

I still lock the *order's* row first, so "cancel everything" and "ship this one" can't cross.

And coming back? =="A return is a parcel too. It only travels in the other direction, so it gets its own small road."==

**My mistake:** I nearly added a word to the list. The list was fine, but it belonged to something else.

### 45: Thirty seconds to finish

=="The promise is: never shipped and cancelled. A parcel has one status, and one function moves it, under a lock, only along the arrows I drew. The history and the message are saved with it. News from outside only moves it forward. What I pay for that is that nobody can take a shortcut."==

**Moving on:** With more time, I'd draw the road for returns: asked, picked up, checked, refunded.

**Rule:** If a state needs the word "partly", the status is on the wrong thing.

## After

### The framework, filled in

| Step | I asked myself | My answer here |
|---|---|---|
| Clarify | What must never go wrong? | Shipped *and* refunded |
| Entities | What are the things, and how many of each? | One status on a road with one exit, and a history |
| Endpoints | Who calls it, and what does the loser get? | Actions, not statuses. `403` never you, `409` not now |
| Tables | Which rule keeps the promise? | One table of moves, and one function that uses it |
| Failures | What if it's two at once, twice, halfway or late? | A lock, "already done" is 200, one transaction, only forward |
| Tradeoffs | What does it cost, and what if one thing changes? | No shortcuts. Two parcels: the status moves to the parcel |

### What I'd take to the next problem

- **Draw the road first.** Then the code is only a table
- **An action, a fact and an edit** are three different calls: `/cancel`, `/courier/news`, and a version check
- **"Partly" is a warning.** Look for the thing that's whole
- **Silence is also a failure.** Something has to go and look

### Where the patterns were

| On the board | Pattern |
|---|---|
| The road, and the table of moves | [State machine](../patterns/03-state-machine.md) |
| `version` on the order, for the address | [Version check](../patterns/08-version-check.md) |
| `outbox` | [Outbox](../patterns/10-outbox.md) |

### Try these with the same six questions

No answers here. Take one, a blank page and a pen.

1. A passport application: police check, documents, printing. Some steps can fail and go back
2. A repair shop for phones: the customer must say yes to the price before the work starts

### The finished tables

What's inside each parcel is left out (`parcel_items`), because nothing hard happens there.

```sql
CREATE TABLE orders (
  id      BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  address VARCHAR(200) NOT NULL,
  version INT NOT NULL DEFAULT 1                -- goes up with each edit
);

CREATE TABLE parcels (                          -- this is what really moves
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  order_id    BIGINT NOT NULL,
  status      VARCHAR(12) NOT NULL DEFAULT 'placed',
  amount      BIGINT NOT NULL,                  -- to refund, in paise
  courier_ref VARCHAR(40) UNIQUE,
  updated_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
              ON UPDATE CURRENT_TIMESTAMP(3),
  KEY stuck (status, updated_at),
  FOREIGN KEY (order_id) REFERENCES orders(id)
);

CREATE TABLE parcel_events (                    -- who moved it, and when
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  parcel_id   BIGINT NOT NULL,
  from_status VARCHAR(12) NOT NULL,
  to_status   VARCHAR(12) NOT NULL,
  by_whom     VARCHAR(40) NOT NULL,
  at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (parcel_id) REFERENCES parcels(id)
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
const MOVES = {
  pack:    { from: ['placed'], to: 'packed', who: ['warehouse'] },
  ship:    { from: ['packed'], to: 'shipped', who: ['warehouse'] },
  deliver: { from: ['shipped'], to: 'delivered', who: ['courier'] },
  cancel:  { from: ['placed', 'packed'], to: 'cancelled',
             who: ['customer', 'support'] },
};
const ROAD = ['placed', 'packed', 'shipped', 'delivered'];   // for the courier's news

async function change(c, p, to, who) {         // the only place that moves a parcel
  await c.query('UPDATE parcels SET status = ? WHERE id = ?', [to, p.id]);
  await c.query(
    `INSERT INTO parcel_events (parcel_id, from_status, to_status, by_whom)
     VALUES (?, ?, ?, ?)`, [p.id, p.status, to, who]);
  await c.query('INSERT INTO outbox (topic, body) VALUES (?, ?)',
    [`parcel_${to}`, JSON.stringify({ parcelId: p.id, amount: p.amount })]);
}

async function move(parcelId, action, user) {
  const m = MOVES[action];
  if (!m) return { code: 404 };
  if (!m.who.includes(user.role)) return { code: 403 };
  return tx(async (c) => {
    const [[o]] = await c.query(               // one door for the whole order
      `SELECT id FROM orders
       WHERE id = (SELECT order_id FROM parcels WHERE id = ?) FOR UPDATE`,
      [parcelId]);
    if (!o) return { code: 404 };
    const [[p]] = await c.query(
      'SELECT * FROM parcels WHERE id = ? FOR UPDATE', [parcelId]);
    if (p.status === m.to) return { code: 200 };              // asked twice
    if (!m.from.includes(p.status)) return { code: 409, status: p.status };
    await change(c, p, m.to, user.name);
    return { code: 200 };
  });
}

async function cancelOrder(orderId, user) {    // what hasn't left yet
  return tx(async (c) => {
    const [[o]] = await c.query(
      'SELECT id FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    if (!o) return { code: 404 };
    const [parcels] = await c.query(
      'SELECT * FROM parcels WHERE order_id = ? ORDER BY id FOR UPDATE', [orderId]);
    const open = parcels.filter((p) => MOVES.cancel.from.includes(p.status));
    for (const p of open) await change(c, p, 'cancelled', user.name);
    const on = parcels.filter((p) => ['shipped', 'delivered'].includes(p.status));
    return { code: on.length ? 409 : 200,
      cancelled: open.length, onTheWay: on.length };
  });
}

async function news(courierRef, status) {     // late or repeated news: no change
  return tx(async (c) => {
    const [[p]] = await c.query(
      'SELECT * FROM parcels WHERE courier_ref = ? FOR UPDATE', [courierRef]);
    if (!p || !ROAD.includes(p.status)) return false;
    if (ROAD.indexOf(status) <= ROAD.indexOf(p.status)) return false;
    await change(c, p, status, 'courier');
    return true;
  });
}

async function changeAddress(orderId, address, seenVersion) {
  return tx(async (c) => {
    const [[o]] = await c.query(
      'SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    if (!o) return { code: 404 };
    if (o.version !== seenVersion) return { code: 412, now: o };
    const [[{ n }]] = await c.query(
      `SELECT COUNT(*) AS n FROM parcels
       WHERE order_id = ? AND status <> 'placed'`, [orderId]);
    if (n > 0) return { code: 409, error: 'already_packed' };
    await c.query('UPDATE orders SET address = ?, version = version + 1 WHERE id = ?',
      [address, orderId]);
    return { code: 200, version: o.version + 1 };
  });
}
```
