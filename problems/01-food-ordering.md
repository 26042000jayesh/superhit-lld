---
id: M1
title: Food ordering
hard: Menu, cart, and prices that change
asks: Design the backend for ordering food. People look at a restaurant's menu, fill a cart and order.
---

## Clarify

### 1: Where does it end?

> Design the backend for ordering food. People look at a restaurant's menu, fill a cart and order.
> *Testing: Do I find the edges, or do I design everything?*

I can already see riders on scooters, maps, ratings, offers. That's five interviews, not one.

So I ask for the edge first: =="Does my part end when the order is placed, or do I also need the delivery?"==

> When it's placed. Payment exists already, and delivery is another team.
> *Testing: Do I use the answer to cut?*

### 3: What can change?

Menus look simple. So I ask what could make them hard.

=="Can a restaurant change a price at any time? And can a dish run out?"==

> Yes, both. Even at one o'clock, in the middle of lunch.
> *Testing: Do I look for what moves?*

=="And how many people look, compared to how many order?"==

> At lunch, 5,000 people open one menu. About 50 of them order.
> *Testing: Will I use this number later?*

A hundred people look for every one who orders. I write it in red.

### 5: One promise, in a box

What would make a customer really angry? Not a slow page. It's paying ₹280 for a dish that said ₹240.

=="So my promise is: she pays exactly the total she saw when she tapped Order. And that bill never changes afterwards."==

There are two halves in it. One is about *now*, and the other is about next year, when she opens an old bill.

**Moving on:** I know the edge, what changes, the numbers and the promise. Ratings, offers and search stay out.

**Rule:** Ask what can change while people are using it. The promise is usually about that.

## Entities

### 7: The line on the bill

A restaurant has dishes. A person has a cart, and later an order. I draw them, and look at the line between orders and dishes.

=="One order has many dishes, and one dish is in many orders. So there's a table in the middle, and it has its own facts, such as how many."== I call it `order_items`, because that's what people see: a line on the bill. That's [Table in the middle](../patterns/02-table-in-the-middle.md).

### 10: Is a cart just an early order?

> Why not one table? A cart is an order that isn't placed yet.
> *Testing: Are these one thing, or two?*

It's a fair idea, and I think about it aloud. =="What happens to each when a price changes? A cart should show the *new* price. An order must keep the *old* one. They behave in opposite ways, so they're two things."==

One follows the menu, and the other remembers it. I write "follows" and "remembers" next to the boxes.

**Moving on:** Two lists that look the same, with opposite rules. That difference will decide my columns.

**Rule:** If two things react differently to the same change, they're two tables.

## Endpoints

### 13: My first APIs

She opens the menu, adds dishes, and orders. For the last call, I let the app send everything it has: the dishes, how many, and their prices. Then the server only has to save it.

> I'm a student with some free time. I change the request, and send a price of ₹1. What do I pay?
> *Testing: Do I trust numbers that come from outside?*

### 17: She sends what she saw

=="You'd pay ₹1. So the price must come from my own table."== I cross it out.

But then I lose something. If the price went up a minute ago, I'd charge her more than she saw. So the app sends the cart's id and one more number: =="the total she saw. I never charge that number. I work out my own, and *compare*. If they differ, she gets 409 with the new total, and decides again."==

Now both of us are safe. She can't cheat, and I can't surprise her.

**My mistake:** I let the app tell me the price, because it already had it.

**Moving on:** Three calls, and the one that matters has a clear "no". Editing the menu is one more call, for the restaurant.

**Rule:** Never charge a number from outside. Compare it with your own, and ask again if they differ.

## Tables

### 21: The bill, first try

`orders` is easy. For `order_items`, I write the order, the dish and the quantity, and the pair is the key. The name and the price are in `items`, so I can always join.

> Last week she paid ₹240 for paneer. Today it's ₹280. She opens last week's order.
> *Testing: Which facts are about now, and which are about then?*

### 24: Copy it on the day

=="She'd see ₹280, and the total wouldn't add up. 'What does it cost' belongs to the dish. 'What did she pay' belongs to the order."== So I copy the name and the price into the line. That's a [Snapshot](../patterns/04-snapshot.md).

> Two naans. One without butter.
> *Testing: Is my key right?*

I look at my key, `(order_id, item_id)`, and it's wrong. The second naan is the same dish, so MySQL refuses it. =="A line needs its own id. Two lines can be about the same dish."==

**My mistake:** Two of them, in one small table. I joined to a price that changes, and I made a key out of something that can repeat.

### 27: One cart, one order

Do I copy the price into the cart too? No. The cart *follows* the menu, so it only keeps the dish and the quantity.

Then I see something useful. When she orders, the cart is finished. =="So `orders.cart_id` is unique. One cart can become one order, and never two."== I don't need it yet, but I know what the next questions will be.

### 29: Which indexes?

I read my APIs again, and ask each one what it searches by.

- The menu: `items (restaurant_id)`
- Her cart: `carts (user_id)`
- Her old orders, newest first: `orders (user_id, created_at)`

I don't add one on `order_items.item_id`. Nobody has asked "who ordered this dish?", and each index slows the insert.

**Moving on:** The bill keeps its own facts, and each question has an index.

**Rule:** The cart follows the menu. The bill remembers it.

## Failures

### 31: The price moves while she taps

> The restaurant raises the price in the same second that she taps Order.
> *Testing: Can I say what happens between two of my lines?*

I go through my code slowly. I read the prices. I add them up. I compare with what she saw. I save. The price could change in any gap.

=="Would that break my promise? No. I save the prices that I compared, so she pays what she saw."== But the restaurant would get an order at a price that had already ended. So I read the dishes with `FOR SHARE`: the change waits a few milliseconds, until my order is saved.

I ran 200 orders while the price jumped 40 times. About half went through, the others got `409`, and nobody was charged something she didn't see.

### 33: She taps twice

I don't wait for the question. It's next on my list. =="The second tap finds an order for this cart already, and gets the same order back, with 200."==

And if both taps arrive at the same moment? I lock the cart's row first, so the second one waits, and then finds the order. The unique rule is behind it, in case I forget the lock somewhere. Ten taps at once gave one order.

### 35: It stops halfway

> The server dies after saving the order, but before its lines.
> *Testing: Do I know what belongs in one transaction?*

=="They're in one transaction, so neither is there."== I cut the connection after each step to check, and nothing was left behind.

Then I add what I would *not* put in there: =="Telling the restaurant's tablet. That's another system, and it may be slow. I save a message in the same transaction, and a worker sends it."== That's the [Outbox](../patterns/10-outbox.md).

### 37: Yesterday's cart

> She filled the cart last night. Now it's lunch, and one dish is finished.
> *Testing: Do I decide for her, or do I tell her?*

My first idea is to leave the dish out and order the rest. But maybe that dish was the whole reason. =="I don't change her order quietly. She gets 409, with the names of what's gone. She decides."==

It's the same reply as for a new price: something has changed since you looked.

### 39: 5,000 people look

There's my red number. For each of them, I'd read 80 dishes and what belongs to them, and build the same page again.

=="Many look, and few change it. So when the restaurant changes a dish, I build the menu once, and save it as one row. Everyone reads that row."== It's a [Read copy](../patterns/12-read-copy.md). On my small machine, that was more than twice as fast, over 10,000 menus a second.

=="And ordering never reads the copy. It reads the real dishes."==

**Moving on:** At once, twice, halfway, late, too many. Each has an answer on the board.

**Rule:** If something has changed since she looked, say so. Never decide for her.

## Tradeoffs

### 40: What's weak here?

=="The copy. It's a second place that says the price."== So I change the dish and the copy in one transaction, and lock the menu's row first. With 30 price changes at once, the copy still matched.

> Someone fixes a price directly in the database. Now your copy is wrong.
> *Testing: How bad is it when the weak part fails?*

I follow it through. She sees ₹240 in the copy. The order reads ₹280 from the real dish. They differ, so she gets `409`. =="So a wrong copy can annoy her, but it can never overcharge her. The promise doesn't depend on it."== A job at night rebuilds the copies.

### 42: Pizza arrives

> Good. We're adding pizza. It has sizes, and extra cheese for ₹40.
> *Testing: Does the design bend, or does it break?*

I wipe the bottom of the board. First, what **stays**: =="She sends the total she saw. The bill keeps copies. One cart, one order."==

Then the quick fix. Two more columns in the cart: `size` and `extra_cheese`.

> Coffee has milk, sugar and ice. Biryani has half and full. Thali has eleven choices.
> *Testing: Will I add columns for ever?*

### 44: A choice is a thing

=="Every dish has its own choices. So a choice isn't a column. It's a thing that belongs to a dish, with a name and a price, and it has no box yet."== I draw `extras`.

One line in the cart can have many extras, and one extra is in many carts. I've seen that shape today. It's another table in the middle: `cart_extras`.

On the bill, the line's price includes its extras, and their names are copied too, so it can be printed next year. There I use JSON, because nobody will ever search it.

The total, the comparison and the `409` didn't change at all.

**My mistake:** My first idea was a column for each new wish. A second example showed me that it was a list.

### 45: Thirty seconds to finish

=="The promise is that she pays what she saw, and the bill never changes. The app sends the total, and I compare it with my own. The cart follows the menu, and the bill remembers it. What I pay for that is some repeated text on every bill, and a copy of the menu that I must keep up to date."==

**Moving on:** With more time, I'd ask about offers. An offer changes the total, so it would need its own line on the bill.

**Rule:** When the second example doesn't fit your new column, it was never a column. It's a table.

## After

### The framework, filled in

| Step | I asked myself | My answer here |
|---|---|---|
| Clarify | What must never go wrong? | She pays something she didn't see, or an old bill changes |
| Entities | What are the things, and how many of each? | A cart that follows, a bill that remembers, and lines in the middle |
| Endpoints | Who calls it, and what does the loser get? | She sends the total she saw. If it changed: `409` with the new one |
| Tables | Which rule keeps the promise? | Copies in `order_items`, and `UNIQUE (cart_id)` |
| Failures | What if it's two at once, twice, halfway or late? | `FOR SHARE`, one order for each cart, one transaction, "this dish is gone" |
| Tradeoffs | What does it cost, and what if one thing changes? | A copy of the menu. Pizza: extras get their own table |

### What I'd take to the next problem

- **"Follows or remembers?"** Ask it for every price, name and address
- **A number from outside** is something to compare, never something to use
- **Tell her what changed.** Don't fix her order quietly
- **Ask for a second example** before you add a column

### Where the patterns were

| On the board | Pattern |
|---|---|
| `order_items`, `cart_items`, `cart_extras` | [Table in the middle](../patterns/02-table-in-the-middle.md) |
| `name` and `unit_price` on the bill | [Snapshot](../patterns/04-snapshot.md) |
| `menus` | [Read copy](../patterns/12-read-copy.md) |

### Try these with the same six questions

No answers here. Take one, a blank page and a pen.

1. A tailor's shop: people choose cloth, a style and extras, and the price of cloth changes every week
2. A tiffin service that people pay for a month ahead, and sometimes skip a day

### The finished tables

`restaurants` and `users` are left out, because nothing hard happens there.

```sql
CREATE TABLE items (                            -- the dishes, as they are now
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  restaurant_id BIGINT NOT NULL,
  name          VARCHAR(80) NOT NULL,
  price         BIGINT NOT NULL,                -- in paise
  available     TINYINT NOT NULL DEFAULT 1,
  KEY (restaurant_id)
);

CREATE TABLE extras (                           -- "large", "extra cheese"
  id      BIGINT AUTO_INCREMENT PRIMARY KEY,
  item_id BIGINT NOT NULL,
  name    VARCHAR(80) NOT NULL,
  price   BIGINT NOT NULL,
  FOREIGN KEY (item_id) REFERENCES items(id)
);

CREATE TABLE menus (                            -- a copy, only for looking
  restaurant_id BIGINT PRIMARY KEY,
  version       INT NOT NULL DEFAULT 1,
  body          JSON NOT NULL
);

CREATE TABLE carts (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id       BIGINT NOT NULL,
  restaurant_id BIGINT NOT NULL,
  KEY (user_id)
);

CREATE TABLE cart_items (
  id       BIGINT AUTO_INCREMENT PRIMARY KEY,   -- two naans can differ
  cart_id  BIGINT NOT NULL,
  item_id  BIGINT NOT NULL,
  quantity INT NOT NULL,
  FOREIGN KEY (cart_id) REFERENCES carts(id),
  FOREIGN KEY (item_id) REFERENCES items(id)
);

CREATE TABLE cart_extras (
  cart_item_id BIGINT NOT NULL,
  extra_id     BIGINT NOT NULL,
  PRIMARY KEY (cart_item_id, extra_id),
  FOREIGN KEY (cart_item_id) REFERENCES cart_items(id),
  FOREIGN KEY (extra_id) REFERENCES extras(id)
);

CREATE TABLE orders (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  cart_id       BIGINT NOT NULL UNIQUE,         -- one cart, one order
  user_id       BIGINT NOT NULL,
  restaurant_id BIGINT NOT NULL,
  total         BIGINT NOT NULL,
  status        VARCHAR(12) NOT NULL DEFAULT 'placed',
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY (user_id, created_at)
);

CREATE TABLE order_items (                      -- copies. They never change
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  order_id   BIGINT NOT NULL,
  item_id    BIGINT NOT NULL,
  name       VARCHAR(80) NOT NULL,
  unit_price BIGINT NOT NULL,                   -- with its extras
  extras     JSON NOT NULL,                     -- names and prices, to print
  quantity   INT NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id)
);
```

### The code that keeps the promise

`tx` runs everything in one transaction, and undoes it all on an error. If a deadlock (1213) comes back, try again. I tested this code with crowds, races, repeats and a server that stops after each step.

```js
async function placeOrder(userId, cartId, seenTotal) {
  return tx(async (c) => {
    const [[cart]] = await c.query(
      'SELECT * FROM carts WHERE id = ? AND user_id = ? FOR UPDATE',
      [cartId, userId]);
    if (!cart) return { code: 404 };
    const [[done]] = await c.query(
      'SELECT id FROM orders WHERE cart_id = ?', [cartId]);
    if (done) return { code: 200, orderId: done.id };        // tapped twice
    const [lines] = await c.query(             // FOR SHARE: no price can move now
      `SELECT ci.id, ci.quantity, i.id AS item_id, i.name, i.price, i.available
       FROM cart_items ci JOIN items i ON i.id = ci.item_id
       WHERE ci.cart_id = ? ORDER BY i.id FOR SHARE`, [cartId]);
    if (!lines.length) return { code: 400, error: 'empty_cart' };
    const gone = lines.filter((l) => !l.available).map((l) => l.name);
    if (gone.length) return { code: 409, error: 'sold_out', items: gone };
    const [extras] = await c.query(
      `SELECT ce.cart_item_id, e.name, e.price
       FROM cart_items ci JOIN cart_extras ce ON ce.cart_item_id = ci.id
       JOIN extras e ON e.id = ce.extra_id
       WHERE ci.cart_id = ? ORDER BY e.id FOR SHARE`, [cartId]);
    for (const l of lines) {
      l.extras = extras.filter((e) => e.cart_item_id === l.id)
        .map((e) => ({ name: e.name, price: e.price }));
      l.each = l.price + l.extras.reduce((sum, e) => sum + e.price, 0);
    }
    const total = lines.reduce((sum, l) => sum + l.each * l.quantity, 0);
    if (total !== seenTotal) return { code: 409, error: 'price_changed', total };
    const [o] = await c.query(
      `INSERT INTO orders (cart_id, user_id, restaurant_id, total)
       VALUES (?, ?, ?, ?)`,
      [cartId, userId, cart.restaurant_id, total]);
    await c.query(
      `INSERT INTO order_items
         (order_id, item_id, name, unit_price, extras, quantity) VALUES ?`,
      [lines.map((l) => [o.insertId, l.item_id, l.name, l.each,
        JSON.stringify(l.extras), l.quantity])]);
    return { code: 201, orderId: o.insertId };
  });
}

async function changeItem(restaurantId, itemId, price, available) {
  return tx(async (c) => {                     // the dish and the copy, together
    await c.query(
      'SELECT version FROM menus WHERE restaurant_id = ? FOR UPDATE', [restaurantId]);
    await c.query(
      'UPDATE items SET price = ?, available = ? WHERE id = ? AND restaurant_id = ?',
      [price, available, itemId, restaurantId]);
    const [items] = await c.query(
      `SELECT id, name, price, available FROM items
       WHERE restaurant_id = ? ORDER BY id`, [restaurantId]);
    await c.query(
      'UPDATE menus SET version = version + 1, body = ? WHERE restaurant_id = ?',
      [JSON.stringify(items), restaurantId]);
  });
}
```
