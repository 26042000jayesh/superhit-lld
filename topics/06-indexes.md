---
type: topic
id: T6
title: Indexes
step: Tables
patterns: []
date: 2026-12-27
---

# T6. Indexes

## The start: The index is there, and nobody uses it

Your `orders` table has 5 lakh rows and an index on `(customer_id, status, created_at)`. A new screen shows everything that's still waiting to be shipped:

```sql
SELECT * FROM orders WHERE status = 'placed';
```

It reads the whole table. The status is right there in the index. So why doesn't it help?

Think of a telephone directory, sorted by surname and then by first name. Find "Nair, Joseph": a few seconds. Now find everyone called Joseph. The book is still sorted, but not in a way that helps you. You'd have to read every page.

```svg
<svg viewBox="0 0 880 200" role="img" aria-label="The index is sorted by customer, then status, then date. If you know the customer you can jump. If you only know the status you must read all of it.">
  <rect class="mark" x="20" y="24" width="250" height="70"/><rect class="blue" x="20" y="24" width="250" height="70" style="fill:none"/><text class="blue" x="145" y="68">1. customer</text>
  <rect class="blue" x="290" y="24" width="250" height="70"/><text class="blue" x="415" y="68">2. status</text>
  <rect class="blue" x="560" y="24" width="250" height="70"/><text class="blue" x="685" y="68">3. date</text>
  <path class="green" d="M145 160 V108 M134 122 L145 106 L156 122"/><text class="note" x="166" y="150">Start here, and you can jump.</text>
  <path class="red" d="M500 160 V108 M489 122 L500 106 L511 122"/><text class="note" x="520" y="150">Start here, and you read everything.</text>
</svg>
```

An index is a **sorted list**. It's useful only if you know how your row *starts*. This is the **leftmost prefix** rule. With `(customer_id, status, created_at)`:

| You search by | Can it jump? |
|---|---|
| customer | Yes |
| customer and status | Yes |
| customer, status and date | Yes |
| customer and date | Only by customer. The date is then checked row by row |
| status, or date, alone | No. It read the whole table |

**Rule:** An index is a sorted list. If you skip its first column, it can't help you jump.

## The tree: It jumps instead of reading

Without an index, MySQL reads every row and asks "is this one?" That's a **full scan**. With one, it walks down a tree: "before or after this value?" A few steps are enough, even for crores of rows.

"The last 20 delivered orders of one customer", on 5 lakh rows, took **140 ms** without an index and **0.3 ms** with the right one.

A tree also keeps its rows in order. So the newest 20 are already next to each other, and MySQL doesn't need to sort.

**There are two kinds in MySQL:**

| | What's in it |
|---|---|
| **Clustered** index | The table itself. The whole row, stored in primary key order. There's exactly one |
| **Secondary** index | Your columns, plus the primary key |

So a search through your index has two steps: find the primary key in the small tree, then fetch the row from the big one. Fetching 20 rows is nothing. Fetching lakhs of them, one at a time, is slower than simply reading the whole table. Then no index is the better plan.

If the index already holds every column you ask for, the second step disappears. That's called a **covering** index.

**How to see what it did:** put `EXPLAIN` in front of the query.

| In `EXPLAIN` | It means |
|---|---|
| `type: ALL` | It reads the whole table |
| `key: NULL` | No index was used |
| `rows` | About how many it expects to read |
| `Using filesort` | It has to sort the result itself |

**Rule:** An index turns "read everything" into "jump, then read what matches".

## From the query: Don't index columns, index questions

Take the real question: *the newest 20 cancelled orders of one customer*.

### Weak: No index
140 ms, and it grows with the table.

### Better: One index per column
An index each on `customer_id`, `status` and `created_at`. MySQL picks one, the customer, and checks the rest row by row. For a normal customer, 1.3 ms. That looks solved.

But one customer is a hotel with 1 lakh orders. Now it read 650 to 1,000 rows to find 20.

### Best here: One index, built for this question

```sql
CREATE INDEX idx_customer_status_date
ON orders (customer_id, status, created_at);
```

It read **20 rows** to return 20. Build it in this order:

| Order | Which columns | Why |
|---|---|---|
| 1. Equal | `customer_id = 42`, `status = 'cancelled'` | Each one narrows to a single block |
| 2. Sort, or a range | `ORDER BY created_at`, `created_at > ...` | Inside that block, it's already in order |

**Why equal comes first.** After a range, the list is no longer sorted by the next column. I asked for all the hotel's cancelled orders since June:

| Index | Entries it walks | Time |
|---|---|---|
| `(customer_id, status, created_at)` | 9,000, all of them matches | 18 ms |
| `(customer_id, created_at, status)` | 74,000, to find the same 9,000 | 25 ms, or 123 ms |

The same three columns. In the second, the date comes too early, so it walks every order since June and checks each status. And in one run of three, MySQL gave up on that index and read the whole table. The right order is faster, and it's also *steady*.

**One good index often serves several questions.** This one also answers "all orders of customer 42". So before adding one, see if you can extend one you have.

**Rule:** Build the index from the query: equal columns first, then the one you sort or range on.

## Hidden: Ways to have an index and not use it

These all look harmless. Each one hides the sorted order from MySQL.

```sql
SELECT * FROM orders WHERE DATE(created_at) = '2026-03-01';   -- reads all
SELECT * FROM orders WHERE created_at >= '2026-03-01'
                       AND created_at <  '2026-03-02';        -- jumps
```

They ask the same thing. The first took 124 ms and the second 7 ms. The index is sorted by `created_at`, not by `DATE(created_at)`, and MySQL won't work that out for you.

| You write | Why it can't jump | Write instead |
|---|---|---|
| `DATE(created_at) = ...` | A function around the column | A range on the plain column |
| `name LIKE '%kumar'` | You don't know how it starts | `LIKE 'kumar%'`, or a search tool |
| `phone = 98450` when `phone` is text | It has to convert every row | Compare text with text |
| `status = 'delivered'` when most are | It can jump, but there's too much to fetch | Add a column that narrows more |

The last one can even hurt. 6 in 10 orders are delivered. Reading them through an index on status alone took 312 ms, and reading the whole table took 94 ms. MySQL chose the index anyway. After the customer, though, status is very useful. So judge a column by what's left after the ones before it.

**`IN` and `OR` behave differently:**

| You write | What happened |
|---|---|
| `status IN ('placed', 'shipped')` | It jumps once for each value. But the two lists must then be sorted together, so `ORDER BY` isn't free any more |
| `customer_id = 42 OR phone = '98…'`, only one of them indexed | **Reads the whole table,** 118 ms. The other half could be anywhere |
| The same, with an index on each | It uses both and joins the results, 3 ms |

**When a query is slow:** run `EXPLAIN`, look for `ALL` or a huge `rows`, and compare the `WHERE` with the index from left to right.

**Rule:** Leave the column bare, and give each side of an OR its own index.

## The price: Every index slows every write

Each index is another sorted list that must stay sorted. Insert one order, and MySQL updates the table *and* every index.

| Extra indexes | Time for 1 lakh inserts |
|---|---|
| 0 | 0.9 s |
| 1 | 1.2 s |
| 5 | 2.2 s |

They also take space, on disk and in memory, and memory is where it hurts first.

So an index has to earn its place. Ask which query it's for, and how often that query runs. If nobody can name the query, it's a candidate to drop.

**Indexes that are nearly free, because you need them anyway:**
- The primary key
- A unique rule. It *is* an index, so don't add another on the same columns
- A foreign key. MySQL creates one if there isn't any

**Watch for doubles.** If you have `(customer_id, status)`, then `(customer_id)` alone is usually wasted. The longer one starts with it.

**Rule:** Every index makes all writes a little slower, so each one needs a query it can name.

## Choose: From slow query to one index

"A user's delivered orders, newest first, is slow. What do you do?" Do it in this order:

| Step | For this query |
|---|---|
| 1. `EXPLAIN` it | `type: ALL`, 5 lakh rows, `Using filesort` |
| 2. Write down the equal columns | `customer_id`, `status` |
| 3. Then the sort or range | `created_at` |
| 4. See if an existing index can grow | `(customer_id)` can become this one |
| 5. `EXPLAIN` again | It uses the new index, and doesn't sort |

| | |
|---|---|
| What I chose | One index on `(customer_id, status, created_at)` |
| Which step fails without it | MySQL reads all 5 lakh orders, keeps the few that match, and then sorts them to find 20 |
| What it costs | Each insert, and each change of status, also updates this index |
| What would change my mind | A table that's written all day and hardly read |

### Now one thing changes

"This is now a log. We write to it all day, and one report reads it at night."

- The index saves time on one query a day, and costs time on every single write
- The report reads most of the rows anyway, and for that a full scan is the *right* plan
- So **drop the index**. Keep the primary key. If the report needs only yesterday, keep one index on `created_at` and nothing else

An index is a trade: slower writes for faster reads. When the reads go away, so does the reason.

**Rule:** Name the query, build the index from it, and drop the ones that have no query.
