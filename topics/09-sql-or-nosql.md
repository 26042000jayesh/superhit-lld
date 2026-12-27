---
type: topic
id: T9
title: SQL or NoSQL
step: Tables
patterns: []
date: 2026-12-27
---

# T9. SQL or NoSQL

## The question: Do you know what you'll be asked?

A tiffin service delivers lunch across the city. The first screen is "my orders", so the data is stored in just that shape: all of a customer's orders sit together, newest first. It's very fast.

A month later, the kitchens ask for a screen: "all orders for *our kitchen*."

<!-- moments -->
| Question | The data is arranged by | Time | What just happened |
|---|---|---|---|
| Orders of customer 42 | Customer | 0.3 ms | They're all in one place |
| Orders of customer 97 | Customer | 0.3 ms | Same again |
| Orders of kitchen 42 | Customer | **80 ms** | They're spread over everybody. It read all 5 lakh orders |

Same data, same machine. Only the question changed.

```svg
<svg viewBox="0 0 880 200" role="img" aria-label="Orders are stored in one box per customer. A question about one customer opens one box. A question about one kitchen opens every box.">
  <rect class="mark" x="40" y="30" width="180" height="76"/><rect class="blue" x="40" y="30" width="180" height="76" style="fill:none"/><rect class="blue" x="250" y="30" width="180" height="76"/><rect class="blue" x="460" y="30" width="180" height="76"/><rect class="blue" x="670" y="30" width="180" height="76"/>
  <text class="blue" x="130" y="76">Meera's</text><text class="blue" x="340" y="76">Farhan's</text><text class="blue" x="550" y="76">Joseph's</text><text class="blue" x="760" y="76">Asha's</text>
  <path class="green" d="M130 160 V118 M120 132 L130 116 L140 132"/><text class="note" x="40" y="188">"Meera's orders": one box.</text>
  <path class="red" d="M340 146 H760 M340 146 V118 M550 146 V118 M760 146 V118 M330 132 L340 116 L350 132 M540 132 L550 116 L560 132 M750 132 L760 116 L770 132"/><text class="note" x="400" y="188">"Our kitchen's orders": every box.</text>
</svg>
```

(I tested this in MySQL, with a table that has only one way in. No NoSQL database was tested, so what this page says about them is general knowledge, not my own result.)

That's the choice between the two. **SQL** lets you store the facts and ask anything later. **NoSQL** asks you to know the questions first, and then stores the data in the shape of the answers.

**Rule:** The first question isn't "what does my data look like?" It's "do I know what I'll be asked?"

## SQL: Store the facts, ask anything

In MySQL you design from the *relations*: customers, kitchens, orders, dishes. You don't have to know the screens yet. When the kitchens ask their question, you add one index, and it's fast. The data stays the same.

**What you get:**

| You get | So that |
|---|---|
| Joins | Each fact has one home |
| Transactions over many rows and tables | An order and its payment are saved together, or not at all |
| Unique rules and foreign keys | The database refuses bad data, even when your code has a bug |
| Any question, at any time | "Which kitchens were late on rainy days?" can be answered |

**What it costs:** one main server takes all the writes and holds all the data. How far does that go? On my small test machine, with 2 CPUs, MySQL saved about **4,000 alerts a second**, one at a time. That's over 30 crore a day. You can also buy a bigger server, and add copies that only serve reads. Most products never go past this.

When even that isn't enough, you split the rows over several servers (**sharding**). Then joins and transactions across servers become your problem, and you've given up much of what you chose SQL for.

**It stops fitting when** the data or the writes are more than one server can hold, *and* you need only a few fixed questions.

**Rule:** With SQL, you design from the relations, and new questions need only a new index.

## NoSQL: Write the questions first

"NoSQL" covers several kinds. In an interview, it mostly means a store that spreads data over many servers, such as DynamoDB, Cassandra or MongoDB.

You choose a key with two halves:

| | It decides | For alerts |
|---|---|---|
| **Partition key** | Which server the row lives on | `user_id` |
| **Sort key** | The order of the rows inside that group | `created_at`, then the id |

So Meera's alerts sit together on one server, already in order of time:

| user_id | created_at, id | text |
|---|---|---|
| 42 | 26 Dec 20:15, 9013 | Your tiffin is on its way |
| 42 | 26 Dec 13:02, 8850 | Payment received |
| 42 | 25 Dec 20:11, 8402 | Your tiffin is on its way |

"Meera's newest 20" goes to one server, starts at the end, and reads 20 rows. With 3 servers or 300, it's the same work. That's where the size comes from.

But "every alert sent at 20:15" has no partition key in it, so it must ask *every* server. So you design backwards: **list each read, find its key, and keep a copy arranged for each one.** For the tiffin orders, that's one copy by customer and one by kitchen. With the second copy, the kitchen's question took 0.4 ms instead of 80 ms.

**What it costs:**
- **A new question may need a new copy,** filled from all the old data
- **Copies can disagree,** and your code has to repair them
- **A popular key is a hot spot.** If one kitchen gets half of all orders, one server does half the work

**Rule:** Put what you always know in the partition key, and what you sort by in the sort key.

## Documents: Put it inside, or point to it?

In MongoDB, one record is a document, and it can hold lists. So for each relation there's a new choice. Do you **embed** it (put it inside) or **reference** it (keep its id)?

```json
{
  "_id": 88,
  "customer_id": 42,
  "items": [
    { "dish": "Masala dosa", "quantity": 2, "unit_price": 8000 },
    { "dish": "Filter coffee", "quantity": 1, "unit_price": 3000 }
  ]
}
```

The items are inside. The customer is only an id. Ask these:

| Ask | Embed | Reference |
|---|---|---|
| Do you always read them together? | Yes: an order and its items | No |
| Can the list grow without end? | No | Yes: a customer and all her orders |
| Does it change on its own? | No | Yes: a customer's address |
| Do many records share it? | No | Yes: a dish on the menu |

**What you gain:** one read brings the whole order, with no join. And one document is saved completely or not at all, so many small transactions aren't needed.

**What goes wrong:** people embed a list that never stops growing, such as all orders inside the customer. Every read gets slower, and MongoDB refuses a document over 16 MB.

You've seen this before. Embedding is the same decision as a JSON column, and an embedded price is a snapshot.

**Rule:** Embed what is read together and stays small. Reference what grows, is shared, or changes alone.

## Myths: Four reasons that don't hold up

These come up often, and they're weak answers.

**"Our data is unstructured, so NoSQL."** Look closer. An order has a customer, items and an amount. That's structure. If some details differ from row to row, a JSON column in MySQL handles it. And in NoSQL you plan the structure *more* carefully, because the questions depend on it.

**"NoSQL is faster."** For one row by its key, both are fast. MySQL took 0.3 ms above. NoSQL is good at staying that fast when the data no longer fits on one server.

**"SQL doesn't scale."** 12 lakh orders a year is one insert every 26 seconds, and my small machine did 4,000 a *second*. Work out your number before you say this.

**"NoSQL has no transactions."** Many now have them, with limits. The real difference is whether you can depend on them everywhere, cheaply. Check the one you'd use.

**And the CAP theorem?** One line is enough: when the network between servers breaks, a system must either refuse some requests or risk giving old answers. So ask: "for this data, which is worse?" For a bank balance, an old answer. For a list of alerts, no answer.

**Rule:** Never choose by fashion or by "unstructured". Choose by the questions, the size, and what must be exact.

## Services: Each one can choose its own

If you have several services, there's no single answer. Each one owns its data, so each can have the database that fits:

| Service | Its questions | A good fit |
|---|---|---|
| Orders and payments | Change often, and must be exact | MySQL |
| Notifications | "My newest 20", "how many unread" | MySQL. NoSQL, once the data outgrows one server |
| Where each rider is now | The latest position, tens of thousands of writes a second | A key-value store |
| Search for dishes by name | Words, spelling mistakes | A search engine, filled from MySQL |

Only the first one is the **source of truth** for money. The search engine is a copy. If it breaks, you build it again from MySQL.

**What it costs:** every new database is one more thing to run, back up, watch and learn, at 3 in the morning too. No transaction covers two of them. So "each can choose" doesn't mean "each should choose differently".

**A sensible start:** one MySQL for everything. Move one part out when you can point to the number that forced you.

**Rule:** Each service may choose its own database, but each new kind needs a number that justifies it.

## Choose: Three questions, in this order

| Ask | SQL | NoSQL |
|---|---|---|
| Will new questions keep coming? | Yes | No, a short fixed list |
| Must several rows change together, exactly? | Yes, such as money | Rarely |
| Is it more than one server can hold, or write? | No | Yes, and I have the number |

If you're not sure, choose SQL. It's easier to move a few well-known questions out later than to add joins to something that has none.

"Which one for notifications, and why?"

| | |
|---|---|
| What I chose | MySQL to begin with. One table, with an index on `(user_id, created_at, id)` |
| Which step fails without it | If I pick NoSQL and arrange it by user, "everyone who got this alert" has to read all users, or needs a second copy |
| What it costs | All writes go to one main server, and one day I may have to move |
| What would change my mind | More data than one server can hold, and still only two reads: "my newest 20" and "my unread count" |

### Now one thing changes

"We now send 100 times as many alerts." It was 5 lakh a day. Now it's 5 crore. Most people say "NoSQL!" here. Work it out first:

| | The number | Is it a problem for one MySQL? |
|---|---|---|
| Writes | 5 crore ÷ 86,400 = 580 a second | **No.** My small machine did 4,000 |
| A festival evening, 10 times that | 5,800 a second | A bigger server, or insert many at once |
| Data | 210 bytes each = **3.8 TB a year,** 1,825 crore rows | **Yes.** A backup, or one new column, now takes very long |

So it's the *size* that hurts, not the speed. Then ask one more question: **how long must we keep them?**

- **30 days:** 150 crore rows, about 0.3 TB. Stay with MySQL, and drop old days in bulk
- **For ever:** it grows past any one server. The reads are still two, and both start with the user. No money, no joins. Now **NoSQL fits**: `user_id` as the partition key, the time as the sort key

The orders and payments stay in MySQL either way.

**Rule:** NoSQL when the data outgrows one server and the questions are fixed. Until then, SQL.
