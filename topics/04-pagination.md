---
type: topic
id: T4
title: Pagination
step: Endpoints
patterns: [11]
date: 2026-12-27
---

# T4. Pagination

## The repeat: Page 2 shows a row you've already seen

Lakshmi runs a kirana shop. Her app lists orders, newest first, ten at a time. She reads page 1 and scrolls. In between, two new orders come in.

<!-- moments -->
| Lakshmi | The list | What just happened |
|---|---|---|
| Reads rows 1 to 10 | 10 newest orders | Page 1 is right |
| Still reading | 2 new orders on top | Everything moves down by two |
| Asks for rows 11 to 20 | Counts 10 from the *new* top | Her last two rows are now 11 and 12 |
| Sees two orders again | | She packs the same order twice |

I ran it: with two new orders, page 2 repeated two rows. With two orders *deleted* in between, two rows were **never shown at all**. That's worse, because nobody notices a missing row.

```svg
<svg viewBox="0 0 880 210" role="img" aria-label="New rows push the list down, so row number ten is a different row now. A bookmark stays with its row.">
  <rect class="red" x="30" y="16" width="240" height="38"/><text class="red" x="150" y="43">2 new orders</text>
  <rect class="blue" x="30" y="60" width="240" height="38"/><rect class="blue" x="30" y="104" width="240" height="38"/><rect class="mark" x="30" y="148" width="240" height="44"/><rect class="blue" x="30" y="148" width="240" height="44" style="fill:none"/>
  <text class="blue" x="150" y="178">last one I saw</text>
  <path class="red" d="M300 20 V120 M290 106 L300 122 L310 106"/>
  <text class="note" x="330" y="76">"Skip 10" counts from the top,</text><text class="note" x="330" y="102">and the top has moved.</text>
  <path class="green" d="M320 170 H284 M296 160 L282 170 L296 180"/><text class="note" x="330" y="177">"After this one" still finds the right place.</text>
</svg>
```

"Page 2" isn't a place. It's a count from the top, and the top keeps moving. What you want to say is **"continue after the last one I saw"**.

**Rule:** In a list that changes, a page number points to a different place each time.

## Offset: Simple, and it reads what it skips

The usual way:

```sql
SELECT id, created_at FROM orders
WHERE customer_id = 1
ORDER BY created_at DESC, id DESC
LIMIT 10 OFFSET 100000;
```

`OFFSET 100000` sounds like a jump. It isn't. MySQL walks through 100,010 rows, throws away the first 100,000, and gives you ten. On a list of 2 lakh orders, with the right index:

| Rows skipped | Time |
|---|---|
| 0 | 2 ms |
| 10,000 | 3 ms |
| 100,000 | 18 ms |

The deeper you go, the slower it gets. It's rarely one person going that deep. It's a script that exports everything, page after page, and does all that walking again each time.

**The total costs too.** "Page 1 of 20,000" needs a `COUNT(*)`. That took 20 ms here, ten times as long as the page itself. If nobody needs the exact total, show "Load more".

**It's fine when** the list is small, or hardly changes, or people really need to jump to a page.

**It stops working when** the list keeps growing at the top, which is most lists that people scroll.

**Rule:** Offset reads every row it skips. Use it only when the list is short or people need to jump.

## Cursor: Remember the place, not the number

A bookmark doesn't say "page 212". It sits next to the last line you read. A **cursor** is the same: the app sends back the last row it saw, and asks for what comes after.

```sql
SELECT id, created_at FROM orders
WHERE customer_id = 1
  AND created_at < '2026-05-01 10:30:00'   -- the last one I saw
ORDER BY created_at DESC
LIMIT 10;
```

With an index on `(customer_id, created_at)`, MySQL jumps to that moment and reads ten rows. New orders at the top don't matter, because you aren't counting from the top.

**What it looks like in the API:**

```json
{ "orders": [ ... ], "next": "MjAyNi0wNS0wMVQxMDozMHwxNzI4MA" }
```

The app sends it back: `GET /orders?after=MjAy...`. Turn the values into one opaque string, so that no app starts building its own, and you can change what's inside later. If `next` is empty, that was the last page. A handy trick: ask the database for 11 rows and show 10. If the 11th exists, there's more.

**What it costs:** no "go to page 50", no "page 3 of 90", and it only goes forward from where you are.

**It stops working when** two orders have the same time. That's the next part.

**Rule:** Send back the last row you saw, and ask for what comes after it.

## Ties: Time alone loses rows

Four orders arrive in one second. The page ends after the second of them. The cursor says "before 10:30:00", so the other two, also at 10:30:00, are skipped for good.

I made 40 rows, with up to four in the same second, and walked through all the pages. **7 of 40 were never shown.** No error, no gap you could see.

So the cursor needs something that never repeats. Add the id:

```sql
SELECT id, created_at FROM orders
WHERE customer_id = 1
  AND created_at <= '2026-05-01 10:30:00'
  AND (created_at < '2026-05-01 10:30:00' OR id < 172800)
ORDER BY created_at DESC, id DESC
LIMIT 10;
```

Read it as: "an earlier time, or the same time with a smaller id". Now all 40 rows appear. The index should match: `(customer_id, created_at, id)`.

**A trap.** You'll see a shorter form, `(created_at, id) < (?, ?)`. It gives the right rows. But on MySQL 8.0 it didn't use the index to jump. After 100,000 rows:

| How it's written | Time |
|---|---|
| Offset | 18 ms |
| Cursor, short form | 21 ms |
| Cursor, as written above | 2 ms |

It looks like a cursor and costs like an offset. Check with `EXPLAIN` or a deep page, not with page 2.

**Sort by something that stays still.** If you sort by "last updated", a row can jump to the top while she reads, and be missed or repeated. The time it was created never changes.

**Rule:** The cursor is the time and the id together, because time can repeat.

## Choose: Ask how people use the list

| Ask | If yes, use |
|---|---|
| Does the list grow while people scroll? | Cursor |
| Can it get very long, or will a script read all of it? | Cursor |
| Do people need "go to page 50", and is the list small? | Offset |
| Will it always be under a hundred or so? | Neither. Send all of it |

And always set a largest page size, such as 100. Otherwise someone will ask for `limit=1000000`.

"A user has 10,000 orders. How do you page through them?"

| | |
|---|---|
| What I chose | A cursor on `(created_at, id)`, with an index that starts with the customer |
| Which step fails without it | A new order pushes the list down between two calls, so page 2 repeats the end of page 1. With a delete, it skips a row |
| What it costs | No page numbers, no total, and a longer `WHERE` |
| What would change my mind | A small list where people jump to a page |

### Now one thing changes

"The office team needs a table of our 400 suppliers, with page numbers, sorted by any column."

- 400 rows. The deepest page skips 390, which costs nothing you could measure
- They want to jump, and to sort by name today and city tomorrow. A cursor would need a new index and a new `WHERE` for each sort
- Suppliers are added twice a month, so rows hardly ever move

So **offset is the right answer here**, and saying so shows that you know what each one is for. The mistake isn't using offset. It's using it on a list that grows.

**Rule:** Scrolling a growing list: cursor. Jumping around a small one: offset.
