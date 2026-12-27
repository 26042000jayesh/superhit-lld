---
type: topic
id: T7
title: Normalizing
step: Tables
patterns: [12]
date: 2026-12-27
---

# T7. Normalizing

## Two answers: She moved, and now she lives in two cities

Your orders screen shows the customer's city. To make it easy, someone copied the city into every order. Then Meera moves from Pune to Kochi.

<!-- moments -->
| customers | orders | "Where does Meera live?" | What just happened |
|---|---|---|---|
| Pune | Pune, in all her orders | Pune | Both agree |
| Kochi | Pune | It depends whom you ask | The profile page updates one table only |
| Kochi | Pune, Pune, Kochi | | A new order copies the new city |
| Kochi | Pune, Pune, Kochi | Two answers | One report counts her in Pune, another in Kochi. Both queries are correct |

I ran it, and that's what the tables said. No error, because nothing told MySQL that these two columns are the same fact.

```svg
<svg viewBox="0 0 880 190" role="img" aria-label="The city is stored in two tables. One was updated and the other was not. One fact needs one home.">
  <rect class="green" x="30" y="40" width="240" height="100"/><text class="green" x="150" y="80">customers</text><text class="big" x="150" y="120">Kochi</text>
  <rect class="red" x="610" y="40" width="240" height="100"/><text class="red" x="730" y="80">orders</text><text class="big" x="730" y="120">Pune</text>
  <path class="red" d="M290 90 H400 M480 90 H590"/><text class="big" x="440" y="100">?</text>
  <text class="note" x="330" y="160">One fact, two homes.</text>
</svg>
```

The cause is simple: **one fact had two homes**. Every change must now reach both, forever, in every piece of code that anyone writes. One day it won't.

**Normalizing** means giving each fact exactly one home, and letting others point to it.

**Rule:** Give each fact one home, or one day you'll have two answers.

## Three tests: How to see a fact in the wrong place

You may have learned these as "normal forms", with hard definitions. They're three questions to ask about a column.

Here's one table that fails all three:

| order_id | dish_id | dish_name | quantity | toppings | customer_id | customer_city |
|---|---|---|---|---|---|---|
| 1 | 7 | Uttapam | 2 | onion, chilli | 42 | Kochi |

| Test | Ask | What fails here | Fix |
|---|---|---|---|
| **1NF** | Does each column hold one value? | `toppings` holds a list | Its own table, one row each |
| **2NF** | Does it depend on the *whole* key? | The key is order and dish. `dish_name` needs only the dish | Move it to `dishes` |
| **3NF** | Does it depend *only* on the key? | `customer_city` depends on the customer, not on the order | Move it to `customers` |

People remember it like this: every column should tell you about **the key, the whole key, and nothing but the key**.

**A faster test for daily work:** "If this value changes, how many rows must I update?" If it's more than one, it's in the wrong place, or it's a copy that you chose.

**Rule:** Every column should tell you about the key, the whole key, and nothing but the key.

## Split: One table becomes five

Take each fact that failed, and give it its own table. Here's the same order again:

| Table | Its rows |
|---|---|
| `customers` | 42, Meera, **Kochi** |
| `orders` | 1, customer 42 |
| `dishes` | 7, **Uttapam** |
| `order_items` | order 1, dish 7, quantity 2 |
| `item_toppings` | order 1, dish 7, onion · order 1, dish 7, chilli |

```sql
CREATE TABLE order_items (
  order_id BIGINT NOT NULL,
  dish_id  BIGINT NOT NULL,
  quantity INT NOT NULL,
  PRIMARY KEY (order_id, dish_id),
  FOREIGN KEY (order_id) REFERENCES orders(id),
  FOREIGN KEY (dish_id)  REFERENCES dishes(id)
);

CREATE TABLE item_toppings (
  order_id BIGINT NOT NULL,
  dish_id  BIGINT NOT NULL,
  topping  VARCHAR(30) NOT NULL,
  PRIMARY KEY (order_id, dish_id, topping),
  FOREIGN KEY (order_id, dish_id) REFERENCES order_items(order_id, dish_id)
);
```

(A real order line often gets its own id. [Keys](05-keys.md) says why.)

Now look at what each change touches. Meera moves: **one row**. The dish is renamed: **one row**. "Which orders had onion?" is a plain search, not a hunt through text.

And the screen puts it back together:

```sql
SELECT o.id, c.city, d.name, i.quantity
FROM orders o
JOIN customers   c ON c.id = o.customer_id
JOIN order_items i ON i.order_id = o.id
JOIN dishes      d ON d.id = i.dish_id
WHERE o.id = 1;
```

**What it costs:** more tables, and a join for each fact that you want to show.

**Rule:** After a good split, one change in real life is one row in the database.

## Joins: Slow joins are usually missing indexes

"Joins are slow, so copy the data." You'll hear this a lot. I measured it, with 5 lakh orders and 1 lakh customers:

| The latest 20 orders | Time |
|---|---|
| With a join, to get the customer's name | 0.4 ms |
| Without a join | 0.3 ms |

A join by primary key is a jump into a tree. For 20 orders, that's 20 jumps. You'd never notice.

So when a screen is slow, check these first:

| Look for | Why it's slow |
|---|---|
| No index on the joined column | Each row searches the whole other table |
| Sorting before the `LIMIT` | It collects lakhs of rows to show 20 |
| One query per row, from the code | 20 orders become 21 trips to the database |

The last one is called **N+1**, and it's often blamed on the join. It's really the *lack* of one. Fetch the 20 orders and their customers in one query, or in two.

**When a join is really slow:** you must filter or sort by a column from the *other* table. Then MySQL can't use one index for the whole question. That's when a copy starts to make sense.

**Rule:** Before you copy data to avoid a join, check the index. A join by key is cheap.

## Copies: Copy one column, on purpose

"All orders from customers in Pune", counted over the same 5 lakh orders:

| How | Time |
|---|---|
| Join to customers and filter by city | About 80 to 120 ms |
| The city copied into orders, with an index | About 20 to 30 ms |

Here the filter is on the other table, so the copy helps. This is **denormalizing**: breaking the rule knowingly, for a named reason. It's a trade, so write down both sides:

| Say | For this copy |
|---|---|
| Which join does it remove? | orders to customers, in the city report |
| Which extra write does it add? | When a customer moves, update all their orders too |
| Who keeps it right? | The one function that changes a city, in the same transaction |
| How late may it be? | Not at all, if it's in the same transaction |

If you can't fill in a row, don't copy.

**Do both updates in one transaction,** so they change together or not at all. Then look for places that change the city another way, such as an admin tool. Those break a copy. A small job each night that compares the two tables will find them.

**A copied price is different.** The price on an old order isn't a copy that went old. It's *what she paid that day*, which is its own fact. The test: when the original changes, should this one change too? If yes, it's a copy, and you must keep it fresh. If no, it's a snapshot, and you must leave it alone.

**Rule:** Copy a column only when you can name the join it removes and the extra write it adds.

## Counts: A stored number is a copy too

The bell on the screen says "3 unread". Where does the 3 come from? You can count the rows each time, or keep the number on the user:

| For one person with | Count the rows | Read a stored number |
|---|---|---|
| About 20 unread | 0.1 ms | 0.1 ms |
| 1 lakh unread | 12 ms | 0.1 ms |

So **start by counting**, with an index on `(user_id, is_read)`. Store the number only when the lists get long, or when it's on every screen. Likes, items in stock and an account's balance are the same choice.

A stored count is a copy of something you could work out. So it can go wrong in the same way, and one more. Asha opens an alert, the app sends "read" five times, and each one subtracts 1. I tried it: she had 1 unread, and the bell showed **−4**.

Subtract only if the row really changed:

```sql
START TRANSACTION;
UPDATE alerts SET is_read = 1 WHERE id = 9 AND is_read = 0;
-- only if that changed 1 row:
UPDATE users SET unread = unread - 1 WHERE id = 42;
COMMIT;
```

With that check, five repeats gave 0, which is right.

**What it costs:** every place that adds or reads an alert must also change the number. And for something popular, everyone changes the same row, so they take turns.

**Keep a way to repair it.** The rows are the truth. A nightly job counts them again and corrects the number.

**Rule:** Count the rows until it's slow. Then store the number, change it with the row, and be able to rebuild it.

## Services: One owner, and copies that arrive late

Now `customers` is in a Customers service, and `orders` is in an Orders service. There is no join across two databases. Orders can ask Customers every time, or keep a copy.

| | Ask every time | Keep a copy |
|---|---|---|
| How fresh | Correct now | A little late |
| If Customers is down | The screen fails | The screen works |
| 20 orders on a screen | A call for the customers, each time | No calls |

If you keep a copy, three things must be true:

- **One owner.** Only the Customers service may change the city. Orders never edits its copy, not even to fix it
- **News of each change.** When the city changes, Customers sends "customer 42 is now in Kochi"
- **A version in the news.** Messages can arrive in the wrong order. So send a number that goes up, and ignore anything older than what you have

For a moment, the two disagree. That's **eventual consistency**: they will agree, a little later. A city that's two seconds old is fine. Whether an account is blocked is not, so for that, ask the owner.

**What it costs:** messages, a job that repairs what got lost, and screens that may be a moment behind.

**Rule:** One service owns the fact. Everyone else has a copy, and must be able to live with it being late.

## Choose: One home first, a copy only with a reason

| Ask | If yes |
|---|---|
| Would one change need many rows updated? | Move it to its own table |
| Is the slow query only missing an index? | Add the index, not a copy |
| Do you filter or sort by the other table's column, often? | Copy that one column |
| Is it a count of many rows, on every screen? | Store the number, and be able to rebuild it |
| Must it stay as it was that day? | It's a snapshot, a fact of its own |

If someone says "this list joins two tables and it's slow, fix it":

| | |
|---|---|
| What I chose | Keep one home and fix the index first. If the filter is on the other table, copy that one column |
| Which step fails without it | With copies everywhere, she moves, one table is updated, and two reports give different answers |
| What it costs | A join on every read. Or, with the copy, an extra write on every move |
| What would change my mind | If the value never changes after it's saved. Then a copy can't go old |

### Now one thing changes

"We copied the customer's *credit limit* into orders too. Now it must be right this second."

- A copy that's late by one second lets someone spend money they don't have
- So **go back to one home**. Read the limit from `customers`, in the same transaction as the order, with the row locked
- The city can stay copied. A late city is a small mistake. A late limit is lost money

You don't choose once for the whole table. You choose for each column: how wrong is a late value?

**Rule:** For each copied column, ask what goes wrong if it's a second late.
