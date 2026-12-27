---
type: topic
id: T2
title: Relationships
step: Entities
patterns: [1, 2, 4]
date: 2026-12-27
---

# T2. Relationships

## One column: The second dish has nowhere to go

Meera orders a masala dosa. You make a table for it, and it works:

| orders: id | customer | dish | quantity |
|---|---|---|---|
| 1 | Meera | Masala dosa | 2 |

Then she adds a filter coffee. Where does it go? A second row would make it a second order, with its own bill and its own delivery. A `dish_2` column works until someone orders for the whole family.

The table isn't badly written. It answers the wrong question. It says "an order has one dish", and that was never true.

```svg
<svg viewBox="0 0 880 200" role="img" aria-label="One order has many dishes, and one dish is in many orders. Ask how many in both directions.">
  <rect class="blue" x="30" y="60" width="200" height="80"/><text class="blue" x="130" y="108">an order</text>
  <rect class="green" x="650" y="60" width="200" height="80"/><text class="green" x="750" y="108">a dish</text>
  <path class="blue" d="M250 78 H626 M614 68 L628 78 L614 88"/><text class="blue" x="440" y="58">has how many dishes? many</text>
  <path class="green" d="M630 124 H254 M266 114 L252 124 L266 134"/><text class="green" x="440" y="164">is in how many orders? many</text>
</svg>
```

So before you make a column, ask **"how many?" in both directions**. An order has how many dishes? A dish is in how many orders? The two answers decide the tables:

| One way | The other way | It's called | What you build |
|---|---|---|---|
| One | One | 1:1 | A key with a unique rule |
| Many | One | 1:N | A key on the "many" side |
| Many | Many | M:N | A table in the middle |

Most people ask in one direction only. That's how you get `dish_2`.

**Rule:** Before you add a column, ask "how many?" in both directions.

## Nouns: What deserves its own table

Say what the app does in one sentence and mark the nouns: "A **customer** places an **order** for **dishes** from a **restaurant**, to an **address**, and pays the **amount**."

Not every noun is a table. Test each one:

| Ask | Yes means | Example |
|---|---|---|
| Can it exist without the others? | A table | A dish is on the menu before anyone orders it |
| Does it have details of its own? | A table | A restaurant has a name, a city and timings |
| Can there be more than one? | A table | A customer has a home and an office address |
| Is it just one detail of something else? | A column | The amount belongs to the order |

**The same word can be two things.** "Masala dosa" on the menu is one thing. "Two dosas in order 1, extra chutney" is another. The menu has one row for it, and orders have thousands. If a word feels confusing, check whether it's really a thing and something that *happened* to it. A train and today's journey are another pair.

**What it costs:** each table is one more join. So don't make one for something that will only ever be a single detail, such as a table of payment modes with three rows and nothing but names.

**Rule:** If it can exist alone, repeat, or have details of its own, give it a table.

## One to many: The key goes on the "many" side

A restaurant has many dishes. A dish belongs to one restaurant. Where do you store the link?

If the restaurant keeps a list of its dishes, one column has to hold many values. If each **dish** keeps the restaurant's id, each column holds just one:

```sql
CREATE TABLE dishes (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  restaurant_id BIGINT NOT NULL,
  name          VARCHAR(80) NOT NULL,
  price         INT NOT NULL,                       -- in paise
  FOREIGN KEY (restaurant_id) REFERENCES restaurants(id)
);
```

A **foreign key** makes MySQL check that the restaurant exists. I tried adding an item to an order that didn't exist, and it was refused with error 1452. It also refused to delete a dish that old orders still used (error 1451).

**One to one is the same, plus a unique rule.** A restaurant has one food licence:

```sql
CREATE TABLE licences (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  restaurant_id BIGINT NOT NULL UNIQUE,             -- one each, no more
  number        VARCHAR(20) NOT NULL,
  FOREIGN KEY (restaurant_id) REFERENCES restaurants(id)
);
```

Without `UNIQUE`, it's really one to many, and nobody notices until the second licence arrives.

**You may not need the second table.** Split only when the details are optional, private, or change at a different time.

**A table can also point to itself.** Food contains Sweets, and Sweets contains Laddu. Each category has one parent, so it's still one to many:

```sql
CREATE TABLE categories (
  id        BIGINT AUTO_INCREMENT PRIMARY KEY,
  name      VARCHAR(60) NOT NULL,
  parent_id BIGINT,                                 -- NULL at the top
  FOREIGN KEY (parent_id) REFERENCES categories(id)
);
```

"Everything under Food" then needs a recursive query (`WITH RECURSIVE`), because you don't know how deep it goes.

**It stops working when** the other side is also "many".

**Rule:** The "many" side holds the key. Add a unique rule, and it becomes one to one.

## Middle table: When it's many on both sides

An order has many dishes, and a dish is in many orders. Neither can hold the other's id. People usually get here in three steps.

### Weak: More columns
`dish_1`, `dish_2`, `dish_3`. The fourth dish doesn't fit, and "who ordered a dosa?" has to look in every column.

### Better: A list in one column
`dish_ids = '1,2,7'`. Now any number fits. But the database sees only text. It can't check that dish 7 exists, there's no place for a quantity, and an index can't help. Finding every order with dish 7 among 200,000 orders took 33 ms, because MySQL read them all.

### Best here: A table in the middle

```sql
CREATE TABLE order_items (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  order_id   BIGINT NOT NULL,
  dish_id    BIGINT NOT NULL,
  quantity   INT NOT NULL,
  note       VARCHAR(100),
  FOREIGN KEY (order_id) REFERENCES orders(id),
  FOREIGN KEY (dish_id)  REFERENCES dishes(id)
);
```

One row means "this dish, in this order". The same search took 0.3 ms.

**The middle table is a real thing.** It holds facts that belong to the *pair*: the quantity, the note. Give it a real name if you can: `order_items`, not `orders_dishes`.

**Should the pair be unique?** Ask whether the same pair can happen twice. A student joins a course once, so make `(student_id, course_id)` unique. But Meera may want one dosa plain and one with extra chutney. When I made `(order_id, dish_id)` unique, the second dosa was refused. So here, each line has its own id.

**Rule:** Many on both sides means a table in the middle, and it holds the facts about the pair.

## Copied price: Keep what was true that day

Meera's bill was ₹190: two dosas at ₹80 and a coffee at ₹30. Next month, the dosa goes up to ₹100. She opens her old bill:

| How the bill is worked out | Before | After the price change |
|---|---|---|
| Join to the menu's price | ₹190 | **₹230** |
| Use the price saved in the order | ₹190 | ₹190 |

The join was correct SQL. It answered "what would this cost today?" The bill needs "what did she pay?"

These are two different facts that happened to be equal on the first day. So save the second one at order time:

```sql
ALTER TABLE order_items ADD unit_price INT NOT NULL;   -- the price that day
```

This is a **snapshot**. Take one for anything an old record must keep: the price, the tax rate, the delivery address.

**What it costs:** a little space, and one decision per column. Copy too much and nobody knows which one to trust. So ask: "If this changes tomorrow, should last month's order change too?" If not, copy it. A corrected spelling *should* appear everywhere, so just point to it.

**Rule:** If an old record must not change when the original does, copy the value at that moment.

## Services: When the other table isn't yours

The app grows. A Menu service now owns `dishes`, and an Orders service owns `orders`, each with its own database.

A foreign key works only inside one database. So three things that MySQL did for you now become your job:

| MySQL did this | Now you do this |
|---|---|
| Checked that the dish exists | Ask Menu once, when the order is placed |
| Refused to delete a used dish | Menu never really deletes. It marks the dish as "not sold any more" |
| Joined to get the name and price | Copy the name and price into the order |

You still store `dish_id`, as a plain number. And the snapshot now does two jobs: it keeps the bill honest, and it lets you show an old order when Menu is down.

**What it costs:** the id might point to something that's gone, and no error will tell you. Your screens must work with the copied name alone.

**Don't split for this.** If both tables can live in one database, a foreign key does all of it for free.

**Rule:** Across services, keep the id, and copy what you can't afford to lose.

## Choose: Say the count, then the table

| Ask | If yes |
|---|---|
| Is it one detail, and only ever one? | A column |
| Can one side have many? | The key goes on the "many" side |
| Can both sides have many? | A table in the middle |
| Must an old record keep the old value? | Copy it there |

If someone says "design the schema for a food delivery app", start with restaurants, dishes, customers, orders and order items. Then defend the interesting one:

| | |
|---|---|
| What I chose | `order_items` between orders and dishes, with the price copied in |
| Which step fails without it | The second dish has no column. And when the dosa goes up to ₹100, last month's bill changes from ₹190 to ₹230 |
| What it costs | One more join for every order, and a price stored in two places |
| What would change my mind | If an order could only ever have one item, such as one auto ride |

### Now one thing changes

"A course had one teacher. From this year, it can have two." The table has `courses.teacher_id`.

- "How many?" went from one to many, and a teacher already had many courses. So it's now many on both sides
- Add `course_teachers (course_id, teacher_id)`, copy the present teachers into it, change the code, then drop the old column
- Ask what the *pair* needs to know. Is one of them the main teacher? That belongs in the middle table

A change from one to many is the most common change of all. So for every 1:1 and 1:N, ask: "Could this become many?"

**Rule:** Say "one order has many dishes, and one dish is in many orders" aloud. The tables follow from it.
