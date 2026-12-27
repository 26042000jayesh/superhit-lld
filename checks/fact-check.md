# Fact check

The lesson now says diyas and Rohan where the tests say mugs and Ben. Only the words changed, not the numbers.

- **Run on** 26 Dec 2026: MySQL 8.0.46, `REPEATABLE-READ`, one small machine, no network in between. Also PostgreSQL 16.16 for one row
- **Run again:** see the top of `run.py`. The output of this run is in `results.txt`
- **Not done:** no web access, so nothing was compared with the official docs

| Claim | Page | How checked | Result |
|---|---|---|---|
| Check, then insert: 39, 50, 29 bookings | P6 | Ran it: `race` | Confirmed |
| The same in a transaction: 15, 39, 26 | P6 | Ran it: `race` | Confirmed |
| Unique rule: 1 booking in every run | P6 | Ran it: `race` | Confirmed |
| The loser waits for the winner's transaction, then gets 1062 | P6 | Ran it: `wait` | 2.0 s |
| Node reports `ER_DUP_ENTRY` | P6 | Ran it: `mysql2` 3.27.0, by hand | Confirmed |
| `FOR UPDATE` held open: 50 s, then 1205 | T11 | Ran it: `lock_timeout` | Confirmed |
| 20 in stock, 50 buyers, four ways | T11 | Ran it: `stock` | Confirmed |
| Subtracting in code inside a transaction still sells all 50 | T11 | Ran it: `stock`, second run | 50 sold, 18 left, three times |
| A transfer that dies halfway: undone in a transaction, half-done without | T11 | Ran it: `halfway` | Confirmed |
| Limit of 1000, 20 orders of 300: 11 to 19 pass with no lock, 3 with the customer locked first | T11 | Ran it: `limit` | Confirmed |
| Reading something before the lock lets all 20 pass | T11 | Ran it: `limit` | Three times out of three |
| Opposite transfers deadlock, and sorting removes it | T11 | Ran it: `transfer` | 100 of 100, then 0 |
| At most two per customer, with a lock and a conditional update | T11 | Ran it, by hand | Never more than 2, never oversold |
| A lock in memory: right with one server, 29, 30 and 34 sold with two | T11 | Ran it: `services.py` | Confirmed |
| Stock first, then the order, in two databases: 26 to 33 mugs lost when it stops halfway | T11 | Ran it: `services.py` | Confirmed |
| Pending, hold, sell, confirm: nothing lost, even with repeated calls | T11 | Ran it: `services.py` | 0 lost, three times |
| All buyers of one row take turns | T11 | Not measured | Follows from the row lock an `UPDATE` takes |
| A deadlock gives 1213, and a retry works | PR4 | Ran it: `deadlock` | At most 5 retries |
| Several seats in one transaction: all or none | PR4 | Ran it: `deadlock` | 0 half bookings |
| Payment and expiry together: one winner | PR4 | Ran it: `hold` | 184 paid, 16 expired |
| The same payment report 20 times: 1 confirm, 19 ignored | PR4 | Ran it: `hold` | Confirmed |
| The same key 20 times: 1 row | PR4 | Ran it: `hold` | Confirmed |
| `CHECK` doesn't guard moves | Curriculum | Ran it: `states` | Confirmed |
| Cursor and offset | Curriculum | Ran it: `pages` | Confirmed |
| Two burgers, clustered index in InnoDB | Curriculum | Ran it: `keys` | Confirmed |
| PostgreSQL doesn't cluster on the primary key | Curriculum | Ran it, by hand | Confirmed |
| Filters on a DynamoDB index | Curriculum | Not checked | Look up before topic 9 |
| Caching the seat map copes with 50,000 readers | PR4 | Not checked | Design advice, not measured |

## The other 12 topics, 27 Dec 2026

Same MySQL and machine. `Ran it` names the check in `topics.py`. Its output is in `results-topics.txt`. Times are from one small machine with nothing else running, so read them as "about 10 times", not as exact numbers. Every SQL statement on the pages also ran: `page_sql.py`.

| Claim | Page | How checked | Result |
|---|---|---|---|
| Numbers for wedding halls and alerts | T1, T9 | Worked out | 0.04 bookings a second, about 580 alerts a second |
| A list in one column against a middle table, 200,000 orders | T2 | Ran it: `relationships` | About 33 ms and 0.3 ms |
| An old bill changes with the menu, ₹190 to ₹230 | T2 | Ran it: `relationships` | Confirmed |
| A foreign key refuses a missing parent (1452) and a used one (1451) | T2, T5 | Ran it: `relationships` | Confirmed |
| A call that timed out was saved, and sending it again makes two | T3 | Ran it: `api` | 2 bookings, and 1 with a request id |
| Two new orders repeat 2 rows. Two deleted ones hide 2 rows | T4 | Ran it: `pages` | Confirmed |
| Offset, and three ways to write the cursor | T4 | Ran it: `pages` | The short form is as slow as offset |
| 7 of 40 rows never shown with the time alone | T4 | Ran it: `pages` | Confirmed |
| BIGINT, UUID as bytes, UUID as text: time and size | T5 | Ran it: `keys` | Confirmed |
| MySQL's `UUID()` gives neighbours that look alike | T5 | Ran it, by hand | Confirmed |
| An insert waits while the parent row is being changed | T5 | Ran it: `keys` | 1205 after the 1 s limit in the test |
| FLOAT, dates as text, DATETIME and time zones | T5, T10 | Ran it: `keys` | Confirmed |
| `UNIQUE (email, active)` with NULL | T5 | Ran it: `keys` | Confirmed |
| `TIMESTAMP` ends in January 2038 | T5 | Not checked | Well known. Look it up |
| No index, one per column, one for the query. Rows read | T6 | Ran it: `indexes` | Confirmed |
| Equal before range: 9,000 entries against 74,000 | T6 | Ran it: `order` | 18 ms against 25 ms. MySQL chose a full scan in some runs, so the page says so |
| A function on the column, a number against text, `LIKE '%…'` | T6 | Ran it: `indexes`, `odd` | Full scans |
| An index on a common status is slower than a full scan | T6 | Ran it: `odd` | 312 ms against 94 ms, and MySQL chose it |
| Five more indexes make inserts over twice as slow | T6 | Ran it: `indexes` | Confirmed |
| Join by key, and a filter on the other table | T7 | Ran it: `copies` | Confirmed |
| She moves, and one table is updated | T7 | Ran it: `copies` | Kochi and Pune |
| Search inside JSON, wrong names accepted, one key at a time | T8 | Ran it: `json` | Confirmed |
| Arranged by customer, asked by kitchen | T9 | Ran it: `stores`, **in MySQL** | A stand-in. No NoSQL database was tested |
| NoSQL: partition and sort keys, hot spots, embedding, MongoDB's 16 MB limit, transactions with limits, CAP | T9 | Not checked | General knowledge, and the page says so |
| One MySQL saves about 4,000 alerts a second, one at a time. 3.8 TB a year at 5 crore a day | T9 | Ran it: `writes` | 3,845 to 4,190 a second |
| Stored count against counting. Five repeats give −4 | T7 | Ran it: `counts` | 12 ms against 0.1 ms for 1 lakh |
| A table that points to itself, and everything under it | T2 | Ran it: `tree` | Confirmed |
| `IN`, and `OR` with one or two indexes | T6 | Ran it: `several` | 118 ms against 3 ms |
| The printed code: 5 repeats charge once, and too little money isn't "paid" | T13 | Ran it: `retries.mjs`, `nomoney` | Confirmed |
| A late payment after the job freed the berth | T12 | Ran it: `tie` | The old statement refunded him while the berth was free |
| A kept, cancelled booking blocks its seat | T11 | Ran it, by hand | 1062 |
| One balance and its history, saved separately: ₹50 and ₹40 | T10 | Ran it: `money` | Confirmed |
| Both sides add up to zero, and the query finds a broken one | T10 | Ran it: `money` | Confirmed |
| ₹1,000, and 50 payments of ₹300 at once | T10 | Ran it: `money` | 3 paid |
| 50 people for one berth. An old hold needs no job | T12 | Ran it: `holds` | 1 each time |
| Payment, the next person and the job at the same moment | T12 | Ran it: `tie` | One winner, 300 of 300 |
| Three jobs release the same holds: 140 slots, or 100 | T12 | Ran it: `holds` | Confirmed, three times |
| Work then key, key then work, both together | T13 | Ran it: `retries` | 5, 0 and 1 charges, three times each |
| An outbox: nothing lost, some sent twice | T13 | Ran it: `retries` | 82 against 100 heard, 116 messages |

### Corrected after a review, 27 Dec

| Page | It was wrong because |
|---|---|
| T13 | The code saved "paid" without looking at the rows changed |
| T12 | It refunded a late payer even if the berth was free |
| T9 | It called 580 writes a second a reason to leave MySQL. The size is the reason |
| T3 | It said only POST needs a plan for repeats. A PATCH that adds does too |
| T10 | One purchase was right in part 1 and a mistake in part 6 |

### Added beyond the curriculum

He approved keeping these on 26 Dec. They're now in the curriculum too.

| What | Where |
|---|---|
| `401`, `403`, and hiding with `404` | T3, "Codes" |
| Choosing column types | T5, "Types" |
| Deleting safely | T5, "Deleting" |
| Both sides of a transfer in one transaction | T10, "Together" |
| No open transaction while someone pays | T12, "Outside" |

### Left out

The DynamoDB correction, since it still couldn't be looked up.

## Patterns, 27 Dec 2026

`patterns.py` measures, and `recipes.mjs` runs the Node code printed on the page. Output: `results-patterns.txt`.

| Claim | Page | Result |
|---|---|---|
| 50 families, one hall, one date | P6 | Over 70 runs of each. Check first: 5 to 50 bookings. In a transaction: 4 to 50. With the rule: always 1 |
| The printed code | P6 | One 201 and 49 409s. An error from another unique rule isn't called "taken" |
| Adding the rule to a table with doubles | P6 | Refused, 1062 |
| Cancelled with `active = NULL` | P6 | The next family gets it, a third is refused |
| Three days in one insert, the third taken | P6 | Nothing saved |
| Two families, the same three days | P6 | Opposite order: 99 or 100 deadlocks in 100. Sorted: 0 to 2. So the page says to retry too |
| A range in two columns | P6 | 6 to 8 December accepted while 5 to 7 was booked |
| Locking the hall, 50 different dates | P6 | 1.4 s, against 0.3 s with the rule |
| The loser waits for the winner's commit | P6 | 2.0 s |
| `FOR UPDATE` or `SERIALIZABLE`, then insert, no rule | P6 | 1 booking and 49 deadlocks, 10 runs each |
| `FOR UPDATE` on `READ COMMITTED` | P6 | 36 to 50 bookings |
| The locks on the index entry | P6 | Read from `performance_schema.data_locks`: X granted, S waiting. A rollback lets the second in |
| The loser still holds a lock after 1062 | P6 | Changing the winner's row waited until the loser's transaction ended |
| `INSERT IGNORE`, `ON DUPLICATE KEY UPDATE` | P6 | 31 February saved as 0000-00-00. The date went to the second family |
| 49 refused inserts use up ids | P6 | The next id was 51 |
| Partitioned by family, unique on hall and date | P6 | Refused, 1503. By hall: accepted |
| PostgreSQL: a unique index with `WHERE`, and an exclusion constraint | P6 | Both work, on PostgreSQL 16: `ranges_postgres.sh` |
| A Redis lock can run out while the work goes on | P6 | Not tested. It follows from having a time limit |

### The other 11

Each number on the pages comes from `patterns.py` or `recipes.mjs`, and its output is in `results-patterns.txt`. The printed SQL ran too: `page_sql.py`. Every recipe was tried with many requests at once, repeats, a missing record and a stop halfway.

### Fixed after the SDE 2 review, 27 December

| Was wrong | Page | Now |
|---|---|---|
| A retry after buying the last bags got "not enough stock" | P5 | 200. Ten at once: ten 200s, nothing sold twice |
| A plain `SELECT` before the lock: 11 sold of 10 | P5 | The page says to lock first, and why |
| An ended hold blocked her next one (1062) | P7 | An end time on her row. 1 of 20, and a new one after it ends, with no job |
| Late news turned "cancelled" into "shipped" | P3 | Refused. 100 shuffled parcels: 0 wrong |
| Only the price was compared, and `INT` made 2.5% into 3% | P4 | Tax too, in hundredths of a percent. Splitting 1,000 orders: 0 wrong sums |
| Joins and reviews on *different* rows deadlocked: about 7 and 500 to 750 a second | P2, P12 | About 3,000 and 2,300 |
| `ORDER BY id` over 1 lakh sent rows: one worker locked all 400 | P10 | `ORDER BY next_try, id` locks 10 |
| The winner's retry got "date taken" | P6 | 200, with the same booking |
| `W/"1"` broke the save. Merging had no code | P8 | Both tested |
| The job could turn `paid` into `failed` | P9 | Only a `started` row changes |

The three new parts on each page come from `stops.mjs` (`results-stops.txt`) and `limits.mjs` (`results-limits.txt`). The limits are from one small machine with 2 CPUs, so they show *what* becomes slow, not what a real server can do. Leaving a batch (P2) and deleting a review (P12), ten times at once, each counted once. The job that confirms paid holds (P7) is only reasoned: it calls the same `confirm`.

| Not tested, only reasoned or general knowledge | Page |
|---|---|
| Redis can lose recent data on a restart. A Redis lock or key ends by time | P6, P7, P9 |
| Two-phase commit isn't supported by most queues. Tools can read MySQL's change log. Kafka still needs an outbox | P10 |
| How long bills must be kept by law | P4 |
| RRULE, and calendars that use it | P1 |
| Splitting data over several servers | P6, P11 |

## The nine problems

`problems.mjs` runs the tables and code printed on each last page, with crowds, races, repeats, late events and a cut after each step. The output of one full run is in `results-problems.txt` (M1 to M9). Speeds are from a small machine with 2 CPUs, and the pages round them to what every run reached.

| Not tested, only reasoned | Problem |
|---|---|
| Redis at the door, and splitting one number into ten rows | M6 |
| Offering to the nearest driver first, and the job for rides that nobody takes | M7 |
| Deleting old push rows, and counting again at night | M8 |
| The nightly check of all wallets, asking the bank, and the daily limit | M9 |
| Changing a stay's dates, and the manager's version on a night | M5 |
| Returns as parcels that travel backwards | M3 |
| Who pays whom with the fewest payments, and paying baht in rupees | M2 |

### Movie booking


| Claim | Result |
|---|---|
| 50 people, one seat | 1 booking, 49 get 409 |
| 500 people, 1 to 4 seats each of the same 40 | Nothing sold twice, no booking with only some of its seats. 30 to 60 deadlocks, all tried again |
| The bank reports a payment ten times | Confirmed once |
| Two tabs, two keys | The second gets a refund |
| Payment and expiry at the same moment, 200 times, both orders | Always one winner. Seat kept with a confirmed share, free with an expired one |
| The job is down | The next person still gets the seat. Late money from the first is refunded |
| Four friends, three pay | Three confirmed, the fourth seat sold to a stranger, no refunds |
| The connection is cut after each step | Nothing half saved |
| Seat maps of 300 seats | 1,800 to 2,500 a second on 2 CPUs |

Only reasoned: the two-second copy of the seat map, asking the bank about `pending` payments (P9 tests the same idea), and cancelling. The board before minute 44 has the status on `bookings`. The tests ran the final version, with `shares`.

## Different from the handover

| Where | Handover | Page | Why |
|---|---|---|---|
| PR4 tables | No city anywhere | Added `cinemas` with `city` | `GET /shows` searches by city |
| PR4 tables | `seats.row` | `row_label` | `ROW` is a reserved word in MySQL 8 |
| PR4 failures | No deadlocks | Seats in id order, and retry on 1213 | Found while testing |
| PR4 failures | Late payment is refunded | Checks the `payments` row first | A repeated report would refund a good booking |
| P6 numbers | 10, 47, 48 | 39, 50, 29 | From this run. They change every time |
