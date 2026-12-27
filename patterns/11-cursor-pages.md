---
type: pattern
id: P11
title: Cursor pages
hear: The list keeps growing while people scroll
topics: [4]
date: 2026-12-27
---

# P11. Cursor pages

## The clue: Listen for "while they scroll"

> "New flats ==keep arriving== ==while people scroll== through the list."

A rent app shows flats in Kochi, newest first. **Keep arriving** means the top of the list moves. **While people scroll** means they come back for page 2 after it has moved. So "page 2" is a different place each time.

You need a bookmark, and not a page number.

<!-- shapes -->
| Where | It grows at the top | The bookmark |
|---|---|---|
| Flats for rent | New flats | `(created_at, id)` |
| My orders | Today's orders | `(created_at, id)` |
| Alerts | Every minute | `(created_at, id)` |
| An export of all users | It's long, not fast | `(id)` |
| Flats by rent | Prices change | `(rent, id)` |
| Looks the same, but isn't | 40 suppliers in an office table | Page numbers are fine. It's short and hardly moves |

**Rule:** If the list moves or is very long, remember the last row, not the page number.

## The switch: Ten pages, one new flat each time

Someone reads ten pages of 20. While they read each page, one new flat is added.

<!-- switch -->
| Switch | Seen twice | What happened |
|---|---|---|
| Without | 9 | flats seen twice in ten pages. With deletes instead, 18 flats were never shown |
| With a cursor | 0 | flats seen twice, and none missed |

| They try | What goes wrong | Why |
|---|---|---|
| `OFFSET 20`, `40`, `60` | Repeats and gaps, and it gets slow | It counts from a top that has moved, and reads every row it skips |
| `created_at < ?` only | Rows with the same second disappear | Time isn't unique |
| `(created_at, id) < (?, ?)` | Right rows, but slow | MySQL 8.0 didn't jump with this form |
| Save the list of ids for each person | It works for a short list | A lakh of ids for each scroller. Good for search results, not for a feed that never ends |

The third row is worth knowing, because it *looks* right. This is the page after 1 lakh rows:

| How it's written | Index entries read | Time |
|---|---|---|
| `OFFSET 100000` | 1,00,020 | 23 ms |
| `(created_at, id) < (?, ?)` | 1,00,021 | 25 ms |
| `created_at <= ? AND (created_at < ? OR id < ?)` | **21** | 0.8 ms |

An index is a sorted tree, and its lowest level is one long row of entries. A good cursor walks down the tree once, lands on the bookmark, and reads the next 20 to its right. The first condition, `created_at <= ?`, is what tells MySQL where to land.

**Rule:** A cursor is fast only if the database can jump to it. Count the rows it reads, not only the rows it returns.

## The recipe: The bookmark goes out and comes back

**The promise:** A flat that was there when she started, and didn't change, is shown exactly once.

```sql
CREATE TABLE flats (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  city       VARCHAR(20) NOT NULL,
  rent       INT NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  KEY newest (city, created_at, id)
);
```

```js
const pack = (r) =>
  Buffer.from(JSON.stringify([r.created_at, r.id])).toString('base64url');
const unpack = (s) => {
  try {
    const [at, id] = JSON.parse(Buffer.from(s, 'base64url'));
    if (typeof at === 'string' && Number.isInteger(id)) return [at, id];
  } catch { /* falls through */ }
  throw Object.assign(new Error('bad cursor'), { status: 400 });
};

async function list(city, after, size = 20) {
  const n = Math.min(Math.max(size, 1), 100);
  const [at, id] = after ? unpack(after) : [];
  const from = after ? 'AND created_at <= ? AND (created_at < ? OR id < ?)' : '';
  const [rows] = await db.query(
    `SELECT id, city, rent, created_at FROM flats
     WHERE city = ? ${from}
     ORDER BY created_at DESC, id DESC LIMIT ?`,
    [city, ...(after ? [at, at, id] : []), n + 1]);
  const more = rows.length > n, page = rows.slice(0, n);
  return { flats: page, next: more ? pack(page.at(-1)) : null };
}
```

**One row extra** tells you if there's a next page, without a `COUNT(*)`.

**The cursor is input.** It comes from outside, so check it, and never put it into the SQL as text. Base64 hides nothing. It only says "don't build this yourself".

**A Node trap.** By default, `mysql2` turns a `DATETIME` into a JavaScript `Date`. That drops the microseconds, and in JSON it becomes different text, with a `T` and a `Z`. The bookmark no longer matches the column. With 200 flats, the list showed **20 and then simply ended**, with no error. Set `dateStrings: true` when you connect, and all 200 appeared.

**If it stops halfway:** There's nothing to undo. The bookmark is on her phone, not on the server, so any server can answer the next page, even after a restart.

**Rule:** The cursor must hold the exact values that you sort by, to the last digit.

## Hard cases: Filters, going back, and sorting by rent

**A filter.** "Only flats that allow pets", and 1 in 100 does. The cursor still works, but MySQL walks through the flats that don't match: 2,630 entries for one page. With `pets` in the index, before the date, it's 20. So the rule from [Indexes](../topics/06-indexes.md) holds: equal columns first, then the ones you sort by. You can't have an index for every mix of filters, so choose the ones people use most.

**The filter changes halfway.** A bookmark from "all flats" means nothing in "pets only". Start again from the top. Put the filter inside the cursor, and reply `400` if they don't match.

**Going back.** Flip *both* the comparison and the sort order, take 20, and then reverse them in your code. If you flip only the comparison, you get the 20 at the very top. From page 6, that jumped to page 1.

**Sorting by rent.** The bookmark becomes `(rent, id)`. Two things to know:
- A rent can *change* while someone scrolls. That flat may be seen twice, or missed. For most lists, that's acceptable. Say so
- If a rent can be `NULL`, the list just stops. Nothing is greater than `NULL`. With 8 unknown rents out of 40, and pages of 5, it showed **5 flats and ended**. Sort by `COALESCE(rent, 999999)`, or don't allow `NULL`

**The bookmarked flat is deleted.** Nothing breaks. You compare with its *values*, and don't look for the row.

**Rule:** Whatever you sort by must be exact, never NULL, and in the index after the filters.

## The choice: Defend it, and the questions that follow

"A user scrolls through a lakh of flats. How do you page through them?"

| | |
|---|---|
| What I chose | A cursor on `(created_at, id)`, with an index that starts with the city |
| Which step fails without it | A flat is added between two pages, everything moves down by one, and page 2 repeats the end of page 1 |
| What it costs | No "go to page 50", no total, and one index for each way of sorting |
| Its limit | The same at any depth: 21 entries, about 1 ms, and 800 or more pages a second on 2 CPUs |
| What would change my mind | A short list, where people jump around and sort by any column. Then offset |

| The question | The answer |
|---|---|
| They want a total | Show "1,000+", or count once in the background. An exact count reads every entry |
| They want page numbers *and* a long list | Offset for the first 50 pages or so, and ask them to filter after that. Nobody reads page 4,000 |
| How do new flats appear? | At the top, with a "12 new flats" button. The bookmark only goes down |
| The data is on many servers | Ask each for 20 after the bookmark, merge, and keep 20. With offset, each would have to send everything before it |
| An export of everything | A cursor on `id` alone. It can stop and carry on later |

**Don't use it** for a small table that people want to jump around in.

Next station: some rows in that list belong to many lists. That's a [Table in the middle](02-table-in-the-middle.md).

**Rule:** Jump to a bookmark, read what you show, and stop.
