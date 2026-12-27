# Low-level design: curriculum

**Status:** final, 26 Dec 2026. Topic plans and the reading-only scope were added the same day. Change it only when Jayesh says so.

**Setting:** India. Indian names, places, rupees and everyday examples wherever they fit.

What to teach. How to teach it is in [`tutor.md`](tutor.md). All examples use MySQL 8.0 (InnoDB).

**Goal:** take any LLD problem from start to finish in 45 minutes.

## The app has three parts, all for reading

| Part | What it teaches | Pages |
|---|---|---|
| 1. Topics | One concept, and how to choose | 13 |
| 2. Patterns | One tool, and when to reach for it | 12 |
| 3. Problems | A whole interview from the candidate's side, with mistakes, questions and a whiteboard | 9 |

No timed rounds, scores or recall cards. Problems are read, not answered (changed by Jayesh on 27 Dec).

## The layout, the same for every problem

| Minutes | Step | Topics used |
|---|---|---|
| 0–5 | Clarify | 1 |
| 5–12 | Entities | 2 |
| 12–20 | Endpoints | 3, 4 |
| 20–30 | Tables | 5 to 10 |
| 30–40 | Failures | 11 to 13 |
| 40–45 | Tradeoffs | None. Practised in every problem |

## Reading order

1. **Topics** 1 to 13. Short of time? Start with 2, 5, 6 and 11
2. **Patterns** 1 to 12
3. **Problems** 1 to 9, easy to hard

---

# Topics

Read "Teach" as the full list. Nothing past "Stop here" gets taught.

**Picture, What breaks, Steps** and **Then one thing changes** are the starting plan for each page. A page can have more steps if the basics need them. Test what they claim before writing it.

**With several services** is only on the topics that need it. Where it's missing (4, 6 and 8), don't bring it up.

### Clarify

**1. Scoping** ([written](topics/01-scoping.md))
- **Picture:** Find the one promise that must never break
- **What breaks:** You spend 25 minutes on search and offers. Then someone asks how a seat can't be sold twice
- **Steps:** List every feature → ask about limits → name the promise first, then cut
- **Then one thing changes:** The promise changes from "never oversell" to "never lose a payment". Different tables, different failures
- **With several services:** Ask which service owns which data
- **Teach:** 5 good questions · what's in and out · rough numbers · the one promise that must never break
- **Stop here:** no detailed capacity maths
- **Answer aloud:** "What do you ask before you draw anything?"

### Entities

**2. Relationships** ([written](topics/02-relationships.md))
- **Picture:** Ask "how many?" in both directions
- **What breaks:** The order has one item column. The second item has nowhere to go
- **Steps:** Extra columns → a comma-separated list → a table in the middle
- **Then one thing changes:** A course had one teacher. Now it can have two
- **With several services:** No foreign key across services. Keep the other one's id, and copy what you must not lose
- **Teach:** nouns become tables, unless they're only a detail of another · 1:1 (foreign key with `UNIQUE`) · 1:N (key on the "many" side) · a table that points to itself · M:N (table in the middle) · copying a price at order time
- **Stop here:** no UML notation
- **Answer aloud:** "Design the schema for a food delivery app"

### Endpoints

**3. API design** ([written](topics/03-api-design.md))
- **Picture:** Say what the winner gets, and what the loser gets
- **What breaks:** Two people book one seat, and both apps say "Booked"
- **Steps:** `200` with an error inside → `400` for everything → `409` with the reason
- **Then one thing changes:** The work now takes 30 seconds, so reply `202` and let the app ask later
- **With several services:** The call timed out. Did it happen or not? Design the reply for that
- **Teach:** resources, not actions · which method when · replies · `400`, `401`, `403`, `404`, `409`, `429` · what each endpoint is for · changing it later
- **Stop here:** no GraphQL or gRPC
- **Answer aloud:** "Two people book the same seat. What does the API reply?"

**4. Pagination** ([written](topics/04-pagination.md))
- **Picture:** Remember the place, not the page number
- **What breaks:** A new order arrives while you scroll, so page 2 repeats a row
- **Steps:** Offset → cursor on the time → cursor on time and id
- **Then one thing changes:** An admin wants "go to page 50" of a small list. Offset is right
- **Teach:** offset reads and throws away every skipped row · new rows shift the pages · cursor on `(created_at, id)` · when offset is fine: small lists, "go to page 50"
- **Stop here:** no two-way cursors
- **Answer aloud:** "A user has 10,000 orders. How do you page through them?"

### Tables

**5. Keys** ([written](topics/05-keys.md))
- **Picture:** A name that never changes
- **What breaks:** Email is the key. She changes her email, and her orders point to nobody
- **Steps:** Email → UUID everywhere → BIGINT inside, UUID outside
- **Then one thing changes:** Two databases must create ids without asking each other
- **With several services:** Ids that several services can create without asking each other
- **Teach:** surrogate by default, natural only if it never changes · BIGINT or UUID: size, insert order, guessable ids · BIGINT inside with a UUID outside · composite key or unique rule · what a foreign key enforces and costs · choosing column types · deleting safely
- **Stop here:** only name Snowflake and ULID
- **Answer aloud:** "UUID or auto-increment?"

**6. Indexes** ([written](topics/06-indexes.md))
- **Picture:** A sorted list. Useless if you don't know how it starts
- **What breaks:** The index is there, but the query skips its first column and reads the whole table
- **Steps:** No index → one per column → one built from the query
- **Then one thing changes:** The table is written all day and read once. Drop the index
- **Teach:** a sorted tree, so it jumps instead of scanning · clustered or secondary · leftmost prefix · building one from a query: equal first, then sort or range · each index slows writes · what `IN` and `OR` do
- **Stop here:** no page-split internals. Name covering and partial indexes only
- **Answer aloud:** "A user's delivered orders, newest first, is slow. What do you do?"

**7. Normalizing** ([written](topics/07-normalizing.md))
- **Picture:** One fact, one home
- **What breaks:** Her city is in two tables. She moves, and now there are two answers
- **Steps:** Copy everything → one home and a join → copy one column on purpose
- **Then one thing changes:** The copied value must now be right this second. Go back to one home
- **With several services:** One service owns the fact. The others keep a copy, and accept that it's a little late
- **Teach:** 1NF: one value per column · 2NF: depends on the whole key · 3NF: depends only on the key · when to copy data: name the join it removes and the extra write it adds · stored counts
- **Stop here:** no BCNF or 4NF
- **Answer aloud:** "The feed joins posts and users, and it's slow. Fix it"

**8. JSON columns** ([written](topics/08-json-columns.md))
- **Picture:** A sealed box: easy to carry, hard to search
- **What breaks:** The shop filters by color, and color is inside the JSON
- **Steps:** 40 mostly empty columns → everything in JSON → columns for what you filter, JSON for the rest
- **Then one thing changes:** A field nobody searched becomes a search filter. Move it out
- **Teach:** read together: JSON · filter, join or change alone: a column · good: preferences, attributes that differ by category · bad: city you filter on
- **Stop here:** no JSON indexes
- **Answer aloud:** "Electronics have voltage, clothes have size. Where does that go?"

**9. SQL or NoSQL** ([written](topics/09-sql-or-nosql.md))
- **Picture:** Do you know the questions in advance?
- **What breaks:** The table answers "by user". A month later someone asks "by restaurant"
- **Steps:** Pick by fashion → pick by the data's shape → pick by the questions
- **Then one thing changes:** 100 times more data, with two fixed reads. Work out the numbers. NoSQL fits once it outgrows one server
- **With several services:** Each service can choose its own database
- **Teach:** SQL: design by relations, query freely · NoSQL: list the reads, then design for them, with no joins · partition key and sort key · embed or reference · "NoSQL is for unstructured data" is wrong · SQL for money and changing queries, NoSQL for huge volume and fixed reads
- **Stop here:** no storage engines. One line on CAP
- **Answer aloud:** "Which one for notifications, and why?"

**10. Money** ([written](topics/10-money.md))
- **Picture:** Keep the receipts, work out the total
- **What breaks:** The balance says 400, and nobody can say why
- **Steps:** One balance column → balance and history saved separately → rows are the truth
- **Then one thing changes:** An account has a million rows. Keep a running total, checked against them
- **With several services:** Your records and the payment company's must be compared
- **Teach:** store transactions, work out balances · whole paise, never floats · every movement has two sides · both sides saved in one transaction · correct with a new row, never an edit
- **Stop here:** no accounting theory
- **Answer aloud:** "The balance looks wrong. How do you find out why?"

### Failures

**11. Concurrency** ([written](topics/11-concurrency.md))
- **Picture:** The gap between looking and writing
- **What breaks:** 50 diyas sold. There were 20
- **Steps:** The gap → transactions → one statement → unique rule → version check → lock → several services → choose
- **Then one thing changes:** At most two diyas per customer. One statement isn't enough any more
- **With several services:** Stock and orders in two databases, with no shared transaction
- **Teach:** read, decide, write · unique rule · conditional update · version · `FOR UPDATE` · states and allowed moves
- **Stop here:** no 2PC. Name a saga and show its steps, no more
- **Answer aloud:** "How do you stop a double booking?"

**12. Holds** ([written](topics/12-holds.md))
- **Picture:** A promise with an end time
- **What breaks:** He picks a seat and closes the app. It stays empty all evening
- **Steps:** Mark it taken → hold it until a time → let the status decide when payment and expiry meet
- **Then one thing changes:** 100 identical items. Hold a count, not a thing
- **With several services:** The hold is in one service and the payment in another
- **Teach:** reserve, expire, release · who frees it · payment and expiry at the same moment · no open transaction while someone pays
- **Stop here:** no scheduler internals
- **Answer aloud:** "They pick a seat and close the app. What happens?"

**13. Safe retries** ([written](topics/13-safe-retries.md))
- **Picture:** Sent twice, counted once
- **What breaks:** The reply is lost, the app sends "Pay" again, and she's charged twice
- **Steps:** Work first, then save the key → key first, then work → both in one transaction
- **Then one thing changes:** Another system must be told as well. Use an outbox
- **With several services:** The heart of this topic: every call between services can arrive twice, late or never
- **Teach:** idempotency keys, saved together with the work · late payments · the same report twice · outbox
- **Stop here:** no message broker internals
- **Answer aloud:** "The user tapped Pay twice. Prove they're charged once"

---

# Patterns

| When you see | Think | Topic |
|---|---|---|
| The same thing happens many times | [P1. Thing and occurrence](patterns/01-thing-and-occurrence.md) | 2 |
| Many on both sides | [P2. Table in the middle](patterns/02-table-in-the-middle.md) | 2 |
| Steps, and some moves not allowed | [P3. State machine](patterns/03-state-machine.md) | 11 |
| A price may change later | [P4. Snapshot](patterns/04-snapshot.md) | 2 |
| A balance must always be right | [P5. Facts, not totals](patterns/05-facts-not-totals.md) | 10 |
| Two people want the same thing | [P6. Unique rule decides](patterns/06-unique-rule-decides.md) | 5, 11 |
| Someone may walk away | [P7. Hold and expire](patterns/07-hold-and-expire.md) | 12 |
| Two people edit one record | [P8. Version check](patterns/08-version-check.md) | 11 |
| A request may arrive twice | [P9. Idempotency key](patterns/09-idempotency-key.md) | 13 |
| Save here and tell another system | [P10. Outbox](patterns/10-outbox.md) | 13 |
| A long list that keeps growing | [P11. Cursor pages](patterns/11-cursor-pages.md) | 4 |
| Many look, few change | [P12. Read copy](patterns/12-read-copy.md) | 7 |

**With several services:** say what changes in P4 (copy it, so you don't have to ask), P6 (works inside one database only), P7, P9, P10 and P12 (the copy arrives late), and in P3 (news can arrive in the wrong order). Not in P1, P2, P5, P8 and P11.

Topics 6, 8 and 9 have no pattern. They are choices made at the tables step.

---

# Problems

| Problem | The hard part | Patterns |
|---|---|---|
| 1. [Food ordering](problems/01-food-ordering.md) | Menu, cart, and prices that change | 2, 4, 12 |
| 2. [Splitwise](problems/02-splitwise.md) | Balances that always add up | 2, 5, 11 |
| 3. [Order lifecycle](problems/03-order-lifecycle.md) | Allowed moves, cancelling, returns, history, "delivered" arriving before "shipped" | 3, 8, 10 |
| 4. [Movie booking](problems/04-movie-booking.md) | One seat, two people | 1, 6, 7, 9 |
| 5. [Hotel reservation](problems/05-hotel-reservation.md) | Date ranges, room types not room numbers, overbooking | 1, 4, 7, 8 |
| 6. [Flash sale stock](problems/06-flash-sale-stock.md) | 100 items, 10,000 buyers | 7, 9, 10 |
| 7. [Ride sharing](problems/07-ride-sharing.md) | One driver, one trip, offers that expire. A shared ride is the change request | 3, 4, 6, 7 |
| 8. [Notifications](problems/08-notifications.md) | No duplicates, long lists, unread count | 9, 10, 11, 12 |
| 9. [Wallet](problems/09-wallet.md) | Money is never lost or counted twice | 5, 8, 9, 10 |

**Kept for later, never taught or used as examples:** Meeting rooms, Parking lot, Coupons, Social feed, Chat, URL shortener.

---

# Corrections to the original syllabus

The syllabus is Appendix B of `reference/lld-handover.md`. Where it disagrees with this table, this table wins.

| Topic | It says | Teach instead | Checked |
|---|---|---|---|
| 11 | Lock the seat with `FOR UPDATE` when the user selects it | `UNIQUE (show_id, seat_id)` and a hold that expires | Ran it |
| 4 | Skip the case of two equal timestamps | Use `(created_at, id)`. On `created_at` alone, 7 of 40 rows were never shown | Ran it |
| 4 | A cursor is O(1) | An index lookup, O(log n). After 100,000 rows: 1.5 ms, against 17 ms for offset | Ran it (timings) |
| 5 | Key `order_items` on `(order_id, menu_item_id)` | Give each line its own id. The second burger, without onions, was refused | Ran it |
| 6 | Tables are always clustered on the primary key | True for InnoDB. Not for PostgreSQL | Ran it, on both |
| 9 | A DynamoDB index that filters on `is_read=false` | The filter runs after the read, so you still pay. Index only the unread items | **Not checked** |
| 11 | A `CHECK` can enforce allowed moves *(new)* | It sees only the new value. "Delivered" went back to "placed". Put the old status in the `WHERE` | Ran it |

**Tested since:** the index, UUID and JSON claims from the syllabus. See `checks/fact-check.md`. "Changing one JSON key rewrites the whole value" wasn't tested, so no page says it.
