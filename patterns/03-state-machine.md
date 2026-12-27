---
type: pattern
id: P3
title: State machine
hear: It moves through steps, and some moves aren't allowed
topics: [11]
date: 2026-12-27
---

# P3. State machine

## The clue: Listen for "until" and "only after"

> "A customer can cancel ==until it's shipped==. A refund happens ==only after== a return."

An order is placed, packed, shipped and delivered. **Until** and **only after** are rules about *order*: from here you may go there, and not somewhere else.

Most designs save the states and forget the **moves**. But the moves are where the money is. "Shipped" is harmless. "Cancelled after it was shipped" is a parcel and a refund, both gone.

<!-- shapes -->
| Where | The steps | A move that must be refused |
|---|---|---|
| Order | Placed, packed, shipped, delivered | Shipped to cancelled |
| Payment | Started, paid, refunded | Refunded to paid |
| Leave request | Asked, approved, taken | Taken to asked |
| Auto ride | Requested, accepted, started, ended | Ended to started |
| Loan | Applied, checked, approved, closed | Applied to approved |
| Looks the same, but isn't | A product's colour | Any value may follow any other. It's just a column |

**Rule:** If the next step depends on this one, write down the moves, not only the states.

## The switch: Ship and cancel, in the same second

The warehouse presses "Ship". At that moment, the customer presses "Cancel". I did this to 100 orders.

<!-- switch -->
| Switch | Shipped and refunded | What happened |
|---|---|---|
| Without | 100 | orders both shipped and refunded, of 100 |
| With allowed moves | 0 | orders did both. One request wins, and the other hears why not |

The code that failed looks perfectly careful:

```js
if (order.status === 'packed') {
  await db.query("UPDATE orders SET status = 'cancelled' WHERE id = ?", [order.id]);
}
```

Both requests read "packed", and both were right when they read it. Then each wrote its own ending.

| They try | What happens | Why |
|---|---|---|
| Columns such as `is_shipped`, `is_cancelled` | All 100 orders were *both* | Three yes/no columns can say 8 things, and only 4 make sense |
| An `ENUM` | "Delivered" changed to "placed" without a complaint | It limits the *values*, not the moves |
| A `CHECK` rule | It can't stop a move | It sees only the new row, never the old one |
| The `if`, inside a transaction | Still both, 100 of 100 | The read is a snapshot, and takes no lock |

The move and the check must happen together. So the old state goes into the `WHERE`.

**Rule:** Check the old state in the same statement that writes the new one.

## The recipe: The moves as data

**The promise:** An order has one status, it changes only by a move in the table, and every move has its line of history.

```sql
CREATE TABLE orders (
  id     BIGINT AUTO_INCREMENT PRIMARY KEY,
  status VARCHAR(12) NOT NULL DEFAULT 'placed'
);

CREATE TABLE order_events (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  order_id    BIGINT NOT NULL,
  from_status VARCHAR(12) NOT NULL,
  to_status   VARCHAR(12) NOT NULL,
  by_whom     VARCHAR(40) NOT NULL,
  at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (order_id) REFERENCES orders(id)
);
```

```js
const MOVES = {
  pack:    { from: ['placed'],  to: 'packed',    who: ['warehouse'] },
  ship:    { from: ['packed'],  to: 'shipped',   who: ['warehouse'] },
  deliver: { from: ['shipped'], to: 'delivered', who: ['courier'] },
  cancel:  { from: ['placed', 'packed'], to: 'cancelled',
             who: ['customer', 'support'] },
};

async function move(orderId, action, user) {
  const m = MOVES[action];
  if (!m) return { code: 404 };
  if (!m.who.includes(user.role)) return { code: 403 };
  return tx(async (c) => {             // one transaction, rolled back on an error
    const [[o]] = await c.query(
      'SELECT status FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    if (!o) return { code: 404 };
    if (o.status === m.to) return { code: 200, status: o.status };         // a repeat
    if (!m.from.includes(o.status)) return { code: 409, status: o.status };
    await c.query('UPDATE orders SET status = ? WHERE id = ?', [m.to, orderId]);
    await c.query(
      `INSERT INTO order_events (order_id, from_status, to_status, by_whom)
       VALUES (?, ?, ?, ?)`,
      [orderId, o.status, m.to, user.name]);
    return { code: 200, status: m.to };
  });
}
```

**Why lock here, when a unique rule didn't need it?** Because this row *exists*, so `FOR UPDATE` has something to hold. Without history, one statement is enough: `UPDATE … SET status = 'shipped' WHERE id = ? AND status = 'packed'`. With history, you must know the old state, so read it under the lock.

**The table is the documentation.** A new rule is a new line. And the screen can use the same table to hide buttons that wouldn't work.

**`403` or `409`?** `403`: *you* may never do this. `409`: not from *this* state.

**If it stops halfway:** Status and history share a transaction, so both are saved, or neither. If only the reply is lost, the second try finds it already there, and gets `200`.

**Rule:** Keep the moves in one table: from where, to where, and by whom.

## Hard cases: History, late news, and repeats

**"Who cancelled this, and when?"** The status only knows now. `order_events` knows everything, and it's in the same transaction, so there's never a change without a line. 20 requests to ship one order gave 1 move and 1 line.

**News arrives in the wrong order.** The courier is another company. It sends "packed", "shipped" and "delivered", but messages can overtake each other. If "shipped" comes last, a delivered parcel looks lost again. I shuffled the news for 100 parcels, with "shipped" sent twice: the last news won, and **73 of 100** were wrong at the end. So outside news gets its own door, which only moves forward:

```js
const ROAD = ['placed', 'packed', 'shipped', 'delivered'];     // no 'cancelled' here

async function news(orderId, status) {
  const behind = ROAD.slice(0, ROAD.indexOf(status));
  if (!behind.length) return false;
  const [r] = await db.query(
    'UPDATE orders SET status = ? WHERE id = ? AND status IN (?)',
    [status, orderId, behind]);
  return r.affectedRows === 1;
}
```

Then 0 were wrong. (Its history line goes into the same transaction, as before.) `cancelled` isn't on the road, so news can't revive a cancelled order. I first compared only step numbers, and "shipped" did exactly that. If news comes for a cancelled order, a parcel is on its way that shouldn't be. Tell a person.

**Not every path goes forward.** "Delivered", then "returned", isn't a mistake. Give returns their own machine: a `returns` row with its own steps, pointing to the order. One long machine with every case is where these designs fall apart.

**It gets stuck.** The courier's news never comes. Add an index on `(status, updated_at)` and a job that asks, "what's been *shipped* for more than 7 days?"

**You add a new state.** Old orders never went through it. So the new move must also accept the old "from" states, until the last old order has finished.

**Rule:** From outside, accept only news that moves it forward. From inside, only the moves in the table.

## The choice: Defend it, and the questions that follow

"How do you stop an order from being shipped and refunded?"

| | |
|---|---|
| What I chose | One status, a table of allowed moves, and the old state checked under a lock. History in the same transaction |
| Which step fails without it | Both requests read "packed", and then one writes "shipped" and the other "cancelled" |
| What it costs | Every change must go through one function. A quick fix by hand in the database skips the history |
| Its limit | Only moves of the *same* order wait for each other. Over many orders: about 3,300 a second on 2 CPUs |
| What would change my mind | If any state could follow any other. Then it's only a label |

| The question | The answer |
|---|---|
| Two people press the same button | The second finds it already there. Reply `200`, because what they wanted is true |
| Why not a version number? | It also stops the clash. But "the version changed" doesn't say *why*. "It's already shipped" does |
| Where does the refund happen? | Not inside this transaction. The move saves "refund this" in an [Outbox](10-outbox.md), and a worker does it |
| Orders and shipping are two services | Each has its own small machine, and they send each other news. Never one status that both of them write |
| Should I use a workflow engine? | When steps wait for days, retry and branch. For six states, this table is enough |

**Don't use it** for plain data, or when the states are really two separate facts. "Paid" and "delivered" can happen in any order, so they're two columns with two machines.

Next station: when the change is a number and not a step, keep [Facts, not totals](05-facts-not-totals.md).

**Rule:** One fact, one machine, one function that can move it.
