# LLD handover

Everything needed to continue the low-level design (LLD) work in a new chat. Written 26 Dec 2026.

| | |
|---|---|
| Owner | Jayesh, backend engineer, about 3 years: Node.js, Express, MySQL, MongoDB, Kafka, Docker |
| Repo | `/Users/jayesh/RedisJSON` (personal learning repo, generic examples only, no employer details) |
| Old chat | https://claude.ai/chat/dfde4322-0aca-3acf-a6e3-2e73906cf9ec |
| State | **Planning is finished. No LLD content, tutor, curriculum or app has been written yet.** |

**Contents:** 1 Goal · 2 What is settled · 3 Topics · 4 Patterns · 5 Problems · 6 How he learns · 7 The tutor · 8 Syllabus corrections · 9 Tests already run · 10 The tool · 11 Next steps · 12 Reference answer: movie booking · Appendix A Test script · Appendix B Original syllabus

---

# 1. Goal

A personal tool that makes him confident to take any LLD interview problem (endpoints and data modelling) from beginning to end in 45 minutes. It should organize the fundamentals he already half knows, build mental models, and clear brain fog. The Redis course in the same repo did this for caching, and this is the LLD version.

**How he wants it**
- Short: bullet points and tables, plain words, no long explanations
- Simple. He rejected one process as "too complex" and the seat-map page as "very fancy"
- Agree the plan first, then build
- Read first, then answer. Content quality matters most

---

# 2. What is settled

| Item | Status |
|---|---|
| Interview layout as the backbone | He said yes to it |
| Patterns first, inside the original design | He asked for it |
| Ride sharing, reservation system and state machine in the problem list | He asked for them, and they are in |
| His 8 topics corrected, plus 5 new ones, and 12 patterns | Proposed and shown. He changed only the problem list |
| Final list of 9 problems | Proposed. He hasn't commented on it since |
| Tutor plan (section 7) | Proposed. He hasn't replied yet |
| MySQL for all examples | Assumed, because he works with it. Asked several times, never answered |
| New `low-level-design` folder in the repo | Proposed. He hasn't said yes yet |

**The layout, the same for every problem**

| Minutes | Step |
|---|---|
| 0–5 | Clarify |
| 5–12 | Entities |
| 12–20 | Endpoints |
| 20–30 | Tables |
| 30–40 | Failures |
| 40–45 | Tradeoffs |

---

# 3. Topics (13)

| Step | Topic | Know this | Stop here |
|---|---|---|---|
| **Clarify** | 1. Scoping *(new)* | 5 good questions, what's out, rough numbers | No detailed capacity maths |
| **Entities** | 2. Relationships | 1:1, 1:N, M:N, junction tables, snapshots | No UML notation |
| **Endpoints** | 3. API design *(new)* | Resources, replies, 409 and other errors | No GraphQL or gRPC |
| | 4. Pagination | Why offset is slow, cursor on `(created_at, id)` | No two-way cursors |
| **Tables** | 5. Keys | Surrogate or natural, UUID or BIGINT, unique rules | Only name Snowflake and ULID |
| | 6. Indexes | Leftmost prefix, index from a query | No page-split internals |
| | 7. Normalizing | 1NF to 3NF, when to copy data and its cost | No BCNF or 4NF |
| | 8. JSON columns | Read together: JSON. Filter or join: column | No JSON indexes |
| | 9. SQL or NoSQL | Design by relations or by queries | No storage engines |
| | 10. Money *(new)* | Store transactions, work out balances | No accounting theory |
| **Failures** | 11. Concurrency | Unique rule, conditional update, version, `FOR UPDATE`, states | No 2PC or sagas |
| | 12. Holds *(new)* | Reserve, expire, release | No scheduler internals |
| | 13. Safe retries *(new)* | Idempotency keys, late payments, outbox | No message broker internals |

Tradeoffs isn't a topic. He practises it in every problem.

---

# 4. Patterns (12)

| When you see | Think | Topic |
|---|---|---|
| The same thing happens many times | 1. Thing and occurrence | 2 |
| Many on both sides | 2. Table in the middle | 2 |
| Steps, and some moves not allowed | 3. State machine | 11 |
| A price may change later | 4. Snapshot | 2 |
| A balance must always be right | 5. Facts, not totals | 10 |
| Two people want the same thing | 6. Unique rule decides | 5, 11 |
| Someone may walk away | 7. Hold and expire | 12 |
| Two people edit one record | 8. Version check | 11 |
| A request may arrive twice | 9. Idempotency key | 13 |
| Save here and tell another system | 10. Outbox | 13 |
| A long list that keeps growing | 11. Cursor pages | 4 |
| Many look, few change | 12. Read copy | 7 |

Topics 6, 8 and 9 (indexes, JSON columns, SQL or NoSQL) have no pattern. They are choices made at the tables step.

---

# 5. Problems (9), easy to hard

| Problem | The hard part | Patterns |
|---|---|---|
| 1. Food ordering | Menu, cart, and prices that change | 2, 4, 12 |
| 2. Splitwise | Balances that always add up | 2, 5, 11 |
| 3. Order lifecycle *(state machine)* | Allowed moves, cancelling, returns, history, "delivered" arriving before "shipped" | 3, 8, 10 |
| 4. Movie booking | One seat, two people | 1, 6, 7, 9 |
| 5. Hotel reservation | Date ranges, room types rather than room numbers, overbooking | 1, 4, 7, 8 |
| 6. Flash sale stock | 100 items, 10,000 buyers | 7, 9, 10 |
| 7. Ride sharing | One driver, one trip, offers that expire. Uber-style, with a shared ride as the change request | 3, 4, 6, 7 |
| 8. Notifications | No duplicates, long lists, unread count | 9, 10, 11, 12 |
| 9. Wallet | Money is never lost or counted twice | 5, 8, 9, 10 |

Every pattern appears at least twice.

**Unseen tests (never teach these):** Meeting rooms, Parking lot, Coupons, Social feed, Chat, URL shortener.

---

# 6. How he learns

1. **Check:** 12 short situations. He names the pattern for each
2. **Learn:** read only the ones he missed
3. **Spot:** read a new problem and name its patterns before designing
4. **Design:** worked answer first, then hints, then 45 minutes alone
5. **Review:** scored by pattern and topic, not by problem
6. **Recall:** weak patterns come back until they stick

**Study order:** the check → topics 2, 5, 6, 11 → problems 1 to 4 → problems 5 to 9 with fewer hints → two unseen problems.

**Ready when** he finishes two unseen problems in 45 minutes each, with no weak topic.

---

# 7. The tutor

Start from `tutor-v3.md` in the repo root. It was written for Redis.

| Keep from tutor-v3 | Replace |
|---|---|
| Writing voice, one idea per part, short parts | Redis commands → tables, endpoints and SQL |
| Weak → better → best, with "Breaks when" | One long lesson → three short page types |
| Stickies, recall cards | Redis traps table → LLD traps, starting with section 8 below |
| Fact-check in three passes: run it, look it up, argue against it | Checks run on a real MySQL database |
| Review by decision, mechanism, cost, change my mind | Also scored by pattern |

**Three page types, always in the same order**

| Page | Fixed order |
|---|---|
| Topic (13) | Question it answers → what you must know → common mistake → where to stop → say it aloud |
| Pattern (12) | Sign → what breaks → pattern → cost → when not to use it → say it aloud |
| Problem (9) | Clarify → entities → endpoints → tables → failures → tradeoffs |

**Rules that clear the fog**
- **Failure first:** show what breaks before naming the fix
- **One home per idea:** other pages link to it and never re-explain it
- **Separate the look-alikes:** for example, version check or unique rule?
- **One line to remember:** "When you see X, use Y, because Z"
- **Reasons in worked answers:** every table and endpoint says why it exists
- **Less help each time:** full answer, then hints, then a blank page
- **Hard limits:** one page per pattern, two new terms at most, nothing past the "Stop here" column

**His known gap:** in Redis reviews he often named the consequence but stopped before the mechanism (which step collides with which). Check for that first.

**Sample of the standard: Unique rule decides**
- **Sign:** two people want the same single thing
- **What breaks:** the code checks that the seat is free, then inserts. 50 buyers for one seat, three runs: 10, 47 and 48 bookings
- **Pattern:** `UNIQUE (show_id, seat_id)`. Same test: 1 booking every time
- **Cost:** losers get an error, which you turn into a "seat taken" reply
- **Not when:** there are 100 identical items. Use a conditional update on the count
- **Say it:** "I let the database decide the winner, because my check can be out of date."

---

# 8. Corrections to the original syllabus

The syllabus is in Appendix B. Use its content, but teach these versions:

| Topic | It says | Teach instead | Checked? |
|---|---|---|---|
| Double booking | Lock the seat with `FOR UPDATE` when the user selects it | `UNIQUE (show_id, seat_id)` plus a hold that expires. A lock would stay open while they pay | Ran it (section 9) |
| Pagination | Skip the case of two equal timestamps | Rows get lost there. Use `(created_at, id)` as the cursor | Not yet |
| Pagination | A cursor is O(1) | An index lookup, O(log n). Fast at any depth | Not yet |
| Junction key | Key on `(order_id, menu_item_id)` | Fails for two burgers, one without onions. Give each line its own id | Not yet |
| Clustered index | Always created on the primary key | True for MySQL (InnoDB), not for PostgreSQL | Not yet |
| DynamoDB | An index that filters on `is_read=false` | The filter runs after the read, so you still pay. Index only the unread items | Not yet |

"Not yet" means it came from general knowledge. Test it or check the docs before teaching it.

---

# 9. Tests already run

MySQL 8.0.46, default isolation (`REPEATABLE-READ`), 50 connections at once, 3 runs each.

| Test | Result |
|---|---|
| Check in code, then insert, no unique rule | 10, 47 and 48 bookings for one seat |
| Same code with `UNIQUE (show_id, seat_id)` | 1 booking in every run. Losers got error 1062 or saw it was taken |
| Second `SELECT … FOR UPDATE` while the first is held open | Waited 50.0 s, then error 1205 (lock wait timeout, the default) |

The first row's numbers change from run to run. The script is in Appendix A.

---

# 10. The tool

**Four plain screens**
- **Patterns and topics:** the pages, plus the 12-situation check
- **Problem:** the six-step layout, a timer and a simple drawing area
- **Review:** the score for each pattern and topic
- **Recall:** cards for weak patterns

**Reuse from the Redis app** (`redis-json-caching-v3/app`): the lesson reader, notes, search, recall, reviews and content checker.

**Leave out:** seat map, animations, any decoration.

**Earlier experiments, for reference only**
- Movie booking practice page, "very fancy" in his words: https://claude.ai/artifact/LaoSLcJbov6PsvM6Bu9Mbw
- Splitwise concept video: https://claude.ai/artifact/Dnii3eXRbeivgtT9b2raGL

---

# 11. Next steps

1. Get his yes on the tutor plan, MySQL and the folder `low-level-design`
2. Write `curriculum.md` (sections 3 to 6 and 8, plus the syllabus content) and `tutor.md` (section 7)
3. Write one sample: the pattern "Unique rule decides", the topic Concurrency, and the problem Movie booking
4. He reads it and says where it's still foggy
5. Fix the tutor, then generate the rest
6. Build the tool on the Redis app

**Don't touch:** `.gemini/rules.md`, and `redis-json-caching-v3/data/state.json`, which holds his progress.

**Worth knowing:** `redis-json-caching-v3` and `tutor-v3.md` aren't committed to git yet, so back them up before changing anything there.

---

# 12. Reference answer: movie booking

The level of detail he liked. Use it as the starting point for problem 4.

**Clarify**
- Ask: how long is a seat held, how many seats per booking, what if payment fails, how big is the busiest moment
- In: see shows, see seats, hold, pay, cancel. Out: reviews, snacks, offers
- The one promise: a seat is never sold twice for the same show

**Entities**
- Movie, Screen, Seat, Show, User, Booking, BookingSeat, Payment
- "Taken" belongs to a seat for one show, not to the seat itself

**Endpoints**
- `GET /shows?movie=&city=&date=`
- `GET /shows/{id}/seats`
- `POST /bookings` holds the seats, and returns an expiry time or `409`
- `POST /bookings/{id}/payments` with an idempotency key
- `GET /bookings/{id}` and `DELETE /bookings/{id}`

**Tables**
- `shows (id, movie_id, screen_id, starts_at)`, index on `(movie_id, starts_at)`
- `seats (id, screen_id, row, number)`
- `bookings (id, user_id, show_id, status, amount, hold_expires_at)`
- `booking_seats (booking_id, show_id, seat_id)` with `UNIQUE (show_id, seat_id)`
- `payments (id, booking_id, status, idempotency_key UNIQUE)`

**Failures**
- Two people pick one seat: the unique rule refuses the second
- One of three seats is taken: one transaction, so all or nothing
- Someone leaves without paying: the hold expires and its `booking_seats` rows are deleted
- Payment is sent twice: same key, one charge
- Payment comes after the hold expired: refund it
- 50,000 people open the seat map: cache the reads, and let the database decide on the write

**Tradeoffs**
- Give one tradeoff with its cost, name the weakest part yourself, and handle one change, such as cancelling up to an hour before the show

---

# Appendix A. Test script

Needs a throwaway MySQL with a database and user both named `lld`. It drops the tables `bs` and `seats`, so never point it at real data.

```python
import pymysql,threading,time
C=lambda:pymysql.connect(unix_socket='/tmp/my.sock',user='lld',password='lld',database='lld',autocommit=True)
c=C();q=c.cursor()
q.execute('select version(),@@innodb_lock_wait_timeout,@@transaction_isolation');print(q.fetchone())
def fresh(u):
    q.execute('drop table if exists bs');q.execute('create table bs(id bigint auto_increment primary key,show_id int,seat_id int,user_id int'+(',unique(show_id,seat_id)' if u else '')+')')
def race(u,n=50):
    fresh(u);b=threading.Barrier(n);r=[]
    def go(i):
        k=C();z=k.cursor();b.wait();z.execute('select count(*) from bs where show_id=1 and seat_id=7')
        if z.fetchone()[0]==0:
            try:z.execute('insert into bs(show_id,seat_id,user_id) values(1,7,%s)',(i,));r.append('ok')
            except pymysql.err.IntegrityError as e:r.append(e.args[0])
        else:r.append('saw taken')
    T=[threading.Thread(target=go,args=(i,)) for i in range(n)];[t.start() for t in T];[t.join() for t in T]
    q.execute('select count(*) from bs');return q.fetchone()[0],{x:r.count(x) for x in set(r)}
for u in(0,1):print('unique' if u else 'check only',[race(u) for _ in range(3)])
q.execute('drop table if exists seats');q.execute('create table seats(id int primary key,taken int)');q.execute('insert into seats values(7,0)')
a=C();a.autocommit(False);x=a.cursor();x.execute('select * from seats where id=7 for update')
t=time.time()
try:
    k=C();z=k.cursor();z.execute('select * from seats where id=7 for update');print('got it')
except Exception as e:print('waited %.1f s'%(time.time()-t),e)
a.rollback();q.execute('drop table bs');q.execute('drop table seats')
```

---

# Appendix B. Original syllabus

His own file, unchanged. Where it disagrees with section 8, section 8 wins.

# Data Modeling & LLD — SDE II Interview Prep

> **Who this is for:** A developer targeting SDE II at a mid-size product company (Swiggy / Meesho / Flipkart tier). Data modeling comes up in Low Level Design (LLD) rounds — you'll be asked to design the schema for a real system (e.g. a ride-booking app, a notification service, an order management system) on a whiteboard or shared doc in 45 minutes.
> 
> **How to use this:** Each topic has three sections — _What to know_ (the actual content), _Depth limit_ (where to stop), and _Outcome mental model_ (what you should be able to say confidently in an interview). Study using Claude or Gemini with the prompts provided.

---

## Badge guide

|Badge|Meaning|
|---|---|
|`Non-negotiable`|Can't fumble this — interview is over if you do|
|`Differentiator`|Proves you have real-world production experience|

---

## Topic map

1. [Entity-Relationship Mapping](https://claude.ai/chat/3e75708e-7f6f-4e98-9107-3fdba028905b#1-entity-relationship-mapping--the-core-blueprint) — `Non-negotiable`
2. [Key Design & Constraints](https://claude.ai/chat/3e75708e-7f6f-4e98-9107-3fdba028905b#2-key-design--constraints--data-integrity) — `Non-negotiable`
3. [Indexing Strategy](https://claude.ai/chat/3e75708e-7f6f-4e98-9107-3fdba028905b#3-indexing-strategy--read-performance) — `Non-negotiable`
4. [Concurrency Control & State Management](https://claude.ai/chat/3e75708e-7f6f-4e98-9107-3fdba028905b#4-concurrency-control--state-management) — `Differentiator`
5. [Normalization vs Denormalization](https://claude.ai/chat/3e75708e-7f6f-4e98-9107-3fdba028905b#5-normalization-vs-intentional-denormalization) — `Differentiator`
6. [SQL vs NoSQL Access Patterns](https://claude.ai/chat/3e75708e-7f6f-4e98-9107-3fdba028905b#6-sql-vs-nosql-access-patterns) — `Differentiator`
7. [Pagination Patterns at Scale](https://claude.ai/chat/3e75708e-7f6f-4e98-9107-3fdba028905b#7-pagination-patterns-at-scale) — `Differentiator`
8. [Handling Semi-Structured Data](https://claude.ai/chat/3e75708e-7f6f-4e98-9107-3fdba028905b#8-handling-semi-structured-data--json-columns) — `Differentiator`

---

## High Priority — The Non-Negotiables

_If you fail these, the interview is usually over. Master these first._

---

### 1. Entity-Relationship Mapping — The Core Blueprint

**Badge:** `Non-negotiable`

#### Background context (share this with Claude/Gemini when studying)

> I am a developer preparing for SDE II LLD interviews at product companies like Swiggy or Meesho. I need to get fast at translating a system description into a database schema. Explain how to identify entities (tables) from requirements, and how to model the three types of relationships — 1:1, 1:N, and M:N. For M:N, explain junction/mapping tables in detail — what columns they have, what the primary key should be, and why. Use a food delivery app (users, restaurants, orders, menu items) as the example. Do not go into UML notation — just table names, columns, and types.

#### What to know

**Step 1 — Identify entities from nouns in requirements** Every noun in the problem statement is a candidate table. "A user places an order at a restaurant containing menu items" → `users`, `orders`, `restaurants`, `menu_items`. Filter out nouns that are attributes (e.g. "address" is a column on `users`, not its own table — unless you need to store multiple addresses per user).

**Step 2 — Model the three relationship types**

**1:1 (One-to-One)** One row in Table A corresponds to exactly one row in Table B. Rare in practice. Implementation: put a foreign key on either side, or merge into one table. Example: `users` and `user_profiles` — a user has exactly one profile.

```
users          user_profiles
------         -------------
id (PK)   →   user_id (FK, UNIQUE)
email          bio
              avatar_url
```

**1:N (One-to-Many)** One row in Table A corresponds to many rows in Table B. Implementation: foreign key goes on the "many" side. Example: one restaurant has many menu items.

```
restaurants       menu_items
-----------       ----------
id (PK)      ←   restaurant_id (FK)
name              name
                  price
```

**M:N (Many-to-Many)** Many rows in Table A correspond to many rows in Table B. Implementation: a junction/mapping table with foreign keys to both sides. Example: an order contains many menu items; a menu item can appear in many orders.

```
orders        order_items (junction)     menu_items
------        ----------------------     ----------
id (PK)  ←   order_id (FK)         →   id (PK)
              menu_item_id (FK)          name
              quantity                   price
              unit_price (snapshot!)
```

**Why `unit_price` on the junction table?** The price of a menu item can change after the order is placed. You snapshot it at order time so historical orders remain accurate.

**Primary key on junction tables:** Use a Composite Primary Key of `(order_id, menu_item_id)` — this naturally prevents duplicate line items in the same order.

#### Depth limit

- Be able to rapidly sketch a schema for any standard system — identify entities, relationships, and the correct FK placement.
- Know the junction table pattern cold, including why you snapshot prices/values.
- Write `Table Name`, `Columns`, and `Types` clearly — that's all an interviewer needs to see.
- **Do not** memorize strict UML or ER diagram notation (crow's foot, etc.) — it wastes time and interviewers don't expect it.
- **Do not** over-normalize in a timed interview — get the structure right first, then discuss trade-offs.

#### Outcome mental model

After studying, you should be able to answer:

> "Design the schema for a food delivery app — users, restaurants, menus, and orders."

**Strong answer:** "I'd start by identifying the core entities: `users`, `restaurants`, `menu_items`, and `orders`. A restaurant has many menu items — 1:N, so `restaurant_id` is a FK on `menu_items`. A user places many orders — 1:N, so `user_id` is a FK on `orders`. The tricky part is the order-to-menu-items relationship — that's M:N. I'd create an `order_items` junction table with `order_id` and `menu_item_id` as a composite PK, plus `quantity` and `unit_price`. The `unit_price` is snapshotted at order time because menu prices can change — I don't want historical orders to reflect future price changes."

---

### 2. Key Design & Constraints — Data Integrity

**Badge:** `Non-negotiable`

#### Background context (share this with Claude/Gemini when studying)

> I am a developer preparing for SDE II LLD interviews. Explain database key design decisions. Cover: natural keys vs surrogate keys (when to use each), the performance trade-offs between UUID and auto-incrementing BIGINT as a primary key, when to use a composite primary key vs a unique constraint, and what a foreign key constraint actually enforces. Use concrete examples. Do not go into distributed ID generators like Snowflake or ULID — just mention they exist.

#### What to know

**Natural keys vs surrogate keys**

||Natural Key|Surrogate Key|
|---|---|---|
|What it is|A real-world attribute that uniquely identifies a row (e.g. `email`, `phone_number`, `pan_number`)|A system-generated ID with no business meaning (e.g. `id BIGINT AUTO_INCREMENT`)|
|Pros|No extra column needed; self-documenting|Stable — never changes even if the real-world value changes|
|Cons|Can change (user changes email), may be long/slow for indexing|Extra column; meaningless without joining|
|Use when|The value is truly immutable and unique (rare)|Default choice for almost everything|

**UUID vs Auto-increment BIGINT**

||UUID (`uuid`)|Auto-increment BIGINT|
|---|---|---|
|Size|16 bytes|8 bytes|
|Index performance|Poor — random values cause B-Tree fragmentation (index pages split constantly)|Excellent — sequential inserts go to the end of the B-Tree|
|Security|Good — IDs are not guessable, don't expose row count|Exposes business metrics (`order_id=1052` reveals you have ~1000 orders)|
|Distributed systems|Works across multiple DB instances without coordination|Requires a single sequence — coordination needed at scale|
|Use when|Public-facing IDs, distributed systems, or when you don't want sequential IDs exposed|Internal tables, high-write-volume tables where insert performance matters|

**Composite Primary Key vs Unique Constraint**

- **Composite PK:** Use on junction tables for M:N relationships. `PRIMARY KEY (order_id, menu_item_id)` enforces uniqueness AND signals to the reader that these two columns together are the identity of the row.
- **Unique Constraint:** Use when a column (or combination) must be unique but is NOT the primary key. Example: `users` table has `id` as PK, but `email` should also be unique — add `UNIQUE (email)`. This also creates an index automatically.

**Foreign key constraints** A FK constraint enforces referential integrity at the DB level — you cannot insert a row that references a non-existent parent. Trade-off: FKs add overhead on writes and can cause lock contention at scale. Some high-volume product companies drop FK constraints and enforce integrity at the application layer instead.

#### Depth limit

- Know natural vs surrogate keys and when to choose each.
- Know UUID vs BIGINT trade-offs cold — this is a very common interview question.
- Know when to use composite PK vs unique constraint and why.
- Know what a FK constraint enforces and the scale trade-off.
- **Do not** go into distributed ID generators (Snowflake, ULID, Twitter Snowflake) — just mention they solve the UUID randomness problem while remaining sortable.

#### Outcome mental model

After studying, you should be able to answer:

> "Should you use UUID or auto-increment integer as a primary key?"

**Strong answer:** "It depends on the context. Auto-increment BIGINT is better for insert-heavy internal tables — sequential values mean B-Tree inserts always go to the end, no page splits, excellent write performance. But it exposes business metrics and doesn't work across multiple DB instances without coordination. UUID is better for public-facing IDs — they're non-guessable and work in distributed systems. The downside is random inserts fragment the B-Tree index, which hurts write performance at scale. A common middle ground is using BIGINT internally as the PK and exposing a UUID externally — best of both worlds."

---

### 3. Indexing Strategy — Read Performance

**Badge:** `Non-negotiable`

#### Background context (share this with Claude/Gemini when studying)

> I am a developer preparing for SDE II LLD interviews. Explain database indexing — specifically B-Tree indexes. Cover: how a B-Tree index works at a high level (without diving into page-split internals), the difference between a clustered (primary) index and a non-clustered (secondary) index, and the Leftmost Prefix Rule for composite indexes. Then show me how to look at a SELECT query with a WHERE and ORDER BY clause and decide exactly what index to create. Use a concrete example like querying orders by user and status, sorted by created_at. Do not go into bitmap indexes, hash indexes, or full-text indexes.

#### What to know

**How B-Tree indexes work (high level)** A B-Tree is a sorted, balanced tree structure. Think of it like a phone book — data is sorted alphabetically so you can binary-search to the right page instead of reading every entry. The database uses the index to jump directly to the matching rows instead of doing a full table scan.

Without an index on `user_id`, a query like `SELECT * FROM orders WHERE user_id = 42` scans every row in the table. With an index, it jumps directly to the matching rows in O(log n).

**Clustered vs Non-Clustered indexes**

||Clustered (Primary) Index|Non-Clustered (Secondary) Index|
|---|---|---|
|What it does|Physically sorts the table rows by this key|Separate structure that points back to the actual rows|
|How many|One per table|Many per table|
|Default|Auto-created on the Primary Key|Created manually with `CREATE INDEX`|
|Performance|Fastest for range scans on PK|Adds a lookup step to get the actual row data|

**The Leftmost Prefix Rule — critical** For a composite index `(A, B, C)`, the database can use the index only if the query filters from the left:

- ✅ Filter on `A` alone
- ✅ Filter on `A` and `B`
- ✅ Filter on `A`, `B`, and `C`
- ❌ Filter on `B` alone — index not used
- ❌ Filter on `C` alone — index not used
- ❌ Filter on `B` and `C` — index not used

**How to design an index from a query:**

Given this query:

```sql
SELECT * FROM orders
WHERE user_id = 42
  AND status = 'delivered'
ORDER BY created_at DESC
LIMIT 20;
```

Think: equality filters first, then range/sort columns.

- `user_id` = equality filter → goes first
- `status` = equality filter → goes second
- `created_at` = ORDER BY → goes last

**Optimal index:** `CREATE INDEX idx_orders_user_status_date ON orders (user_id, status, created_at DESC);`

This index lets the DB jump to user 42's delivered orders, already sorted by date — no full scan, no sort step.

#### Depth limit

- Know how B-Trees work conceptually (sorted structure, binary search, no full scan).
- Know clustered vs non-clustered and the one-per-table limit on clustered.
- Know the Leftmost Prefix Rule cold — this is tested directly.
- Know how to derive an index from a WHERE + ORDER BY query.
- **Do not** go into how B-Tree pages split internally or fill factor tuning.
- **Do not** go into bitmap indexes, hash indexes, partial indexes, or covering indexes in depth — know they exist.

#### Outcome mental model

After studying, you should be able to answer:

> "Your query fetching a user's delivered orders sorted by date is slow. What do you do?"

**Strong answer:** "First I'd look at the query — if it's filtering on `user_id` and `status` and sorting by `created_at`, without an index on those columns it's doing a full table scan and then sorting in memory. I'd create a composite index on `(user_id, status, created_at DESC)` — equality filters first, sort column last. The Leftmost Prefix Rule means the DB can use this index for any query that starts with `user_id`. With this index, the DB jumps directly to that user's delivered orders, already in the right sort order — no scan, no in-memory sort."

---

## Medium Priority — SDE II Differentiators

_Nailing these proves you have real-world production experience._

---

### 4. Concurrency Control & State Management

**Badge:** `Differentiator`

#### Background context (share this with Claude/Gemini when studying)

> I am a developer preparing for SDE II LLD interviews. Explain concurrency control in databases — specifically how to prevent race conditions through schema design and SQL locking. Cover optimistic locking (using a version column) and pessimistic locking (SELECT ... FOR UPDATE) — for each one explain how it works, when you'd use it, and what the failure mode looks like. Use a concrete example like two users trying to book the last seat on a bus at the same time. Do not go into distributed transaction protocols like two-phase commit (2PC) or saga pattern.

#### What to know

**The problem — race conditions** Two requests read the same row simultaneously. Both see "1 seat available." Both proceed to book. Now you've sold the same seat twice. This is a classic race condition — a read-modify-write sequence that isn't atomic.

**Optimistic Locking** Assume conflicts are rare. Don't lock anything on read. Instead, add a `version` column to the table. When updating, check that the version hasn't changed since you read it. If it has — someone else updated it first — abort and retry.

```sql
-- Read
SELECT id, seats_available, version FROM buses WHERE id = 1;
-- Returns: seats_available=1, version=5

-- Update — only succeeds if version is still 5
UPDATE buses
SET seats_available = seats_available - 1, version = version + 1
WHERE id = 1 AND version = 5;

-- If 0 rows affected → someone else updated first → retry or show error
```

- Best for: Read-heavy systems where conflicts are rare (most reads don't conflict).
- Failure mode: Under high contention, many retries → poor user experience.

**Pessimistic Locking** Assume conflicts will happen. Lock the row on read so no one else can modify it until you're done.

```sql
BEGIN;
SELECT * FROM buses WHERE id = 1 FOR UPDATE; -- locks the row
-- Now safely update
UPDATE buses SET seats_available = seats_available - 1 WHERE id = 1;
COMMIT; -- lock released
```

- Best for: Write-heavy systems with high contention (e.g. flash sales, seat booking).
- Failure mode: Lock contention → other requests wait → slower throughput → potential deadlocks.

**State machine design** For entities with complex lifecycles (orders, payments, bookings), model the state explicitly and enforce valid transitions. An order shouldn't go from `cancelled` back to `delivered`.

```
orders table:
status ENUM('pending', 'confirmed', 'dispatched', 'delivered', 'cancelled')
```

Enforce valid transitions at the application layer, and add a `CHECK` constraint or trigger if the DB supports it.

#### Depth limit

- Know optimistic vs pessimistic locking, how each works, and when to choose each.
- Know how the `version` column pattern prevents lost updates.
- Know how to model a state machine in a schema (ENUM column + valid transitions).
- **Do not** go into distributed transactions (2PC, saga pattern) — just acknowledge they exist for cross-service transactions.
- **Do not** go into deadlock detection algorithms or lock escalation.

#### Outcome mental model

After studying, you should be able to answer:

> "How would you prevent double-booking in a seat reservation system?"

**Strong answer:** "There are two approaches. Pessimistic locking: when a user selects a seat, I immediately `SELECT ... FOR UPDATE` on that row — it's locked until their transaction commits or rolls back. No one else can book it. Good for high-contention scenarios but reduces throughput. Optimistic locking: I add a `version` column. I read the seat's current version, then update with `WHERE seat_id = X AND version = Y`. If 0 rows are affected, someone else got there first — I show an error and let the user pick again. Better for lower-contention cases. For a seat booking system at scale, I'd lean pessimistic — the contention is real and the user experience of retrying is bad."

---

### 5. Normalization vs Intentional Denormalization

**Badge:** `Differentiator`

#### Background context (share this with Claude/Gemini when studying)

> I am a developer preparing for SDE II LLD interviews. Explain database normalization — 1NF, 2NF, and 3NF — as practical concepts I can apply, not academic definitions. Then explain denormalization: when and why you'd intentionally break normalization rules in a production system to improve read performance. Give me a concrete example of a table that starts normalized and then gets denormalized with a clear reason why. Use a social media or e-commerce context. Do not cover BCNF or 4NF — they are out of scope.

#### What to know

**Normalization — the practical mental model**

Normalization is about eliminating redundancy so that each piece of data lives in exactly one place. This makes writes clean (update one place, not many) but reads expensive (many joins to reassemble data).

**1NF — No repeating groups** Each column holds one atomic value. No arrays, no comma-separated lists in a column.

```
❌ Bad:  orders(id, items="item1,item2,item3")
✅ Good: order_items(order_id, item_id, quantity)
```

**2NF — No partial dependencies (applies to composite PKs)** Every non-key column must depend on the entire primary key, not just part of it.

```
❌ Bad:  order_items(order_id, item_id, item_name)
         item_name only depends on item_id, not the full composite PK
✅ Good: item_name lives in the items table — order_items just has the FK
```

**3NF — No transitive dependencies** Non-key columns should not depend on other non-key columns.

```
❌ Bad:  orders(id, user_id, user_city)
         user_city depends on user_id, not on order id
✅ Good: user_city lives in the users table — look it up via JOIN when needed
```

**Denormalization — when and why to break the rules**

At scale, expensive JOINs across large tables become a bottleneck. The fix is intentional denormalization: duplicate a column into another table to eliminate a JOIN on the hot read path.

**Example — feed generation:** Normalized: to show a post in a feed, you JOIN `posts → users` to get the author's name and avatar. At 10M posts, this JOIN runs millions of times per second.

Denormalized: copy `author_name` and `author_avatar_url` into the `posts` table. Now the feed query is a single table scan — no JOIN.

**The trade-off you must acknowledge:** If the user updates their name, you now have to update it in two places. This is acceptable when reads vastly outnumber writes — which is almost always true for feed/display data.

#### Depth limit

- Know 1NF, 2NF, 3NF as practical rules, not academic definitions.
- Know when and why you'd denormalize — and be able to name the specific JOIN you're eliminating.
- Always explain the write trade-off when you propose denormalization — this shows maturity.
- **Do not** learn BCNF or 4NF — they are out of scope for SDE II.
- **Do not** propose denormalization in an interview without justifying it — it looks like a mistake without the "why."

#### Outcome mental model

After studying, you should be able to answer:

> "Your post feed query is slow because of a JOIN between posts and users. How do you fix it?"

**Strong answer:** "I'd denormalize — duplicate `author_name` and `author_avatar_url` directly into the `posts` table. The feed query becomes a single table read with no JOIN. The trade-off is a write fan-out: if a user updates their display name, I need to update it in the `users` table and backfill it in `posts`. But display names rarely change, and feeds are read millions of times per second — the read gain far outweighs the write complexity. This is a deliberate, justified denormalization, not a design error."

---

### 6. SQL vs NoSQL Access Patterns

**Badge:** `Differentiator`

#### Background context (share this with Claude/Gemini when studying)

> I am a developer preparing for SDE II LLD interviews. Explain the fundamental design philosophy difference between SQL and NoSQL databases. Specifically explain query-driven design in NoSQL — why you design the table structure based on how you'll read the data, not how entities relate. Correct the common misconception that NoSQL is for "unstructured data." Then explain when you'd choose SQL vs NoSQL for a feature, covering ACID compliance vs high-throughput flexible storage. Use DynamoDB or Cassandra as the NoSQL example. Do not go into the internal storage engines of any database.

#### What to know

**The core philosophy difference**

- **SQL = Schema-driven design.** You model entities and their relationships first. Queries are flexible — you can JOIN any tables, filter on any column (with an index). Schema is defined upfront and enforced by the DB.
    
- **NoSQL = Query-driven design.** You decide what your application's read patterns are first, then design the table to serve those exact reads as efficiently as possible. There are no JOINs — data that's read together must be stored together.
    

**The misconception:**

> ❌ "NoSQL is for unstructured data." ✅ NoSQL is for **query-driven design at scale**. DynamoDB tables are highly structured — you just structure them around access patterns, not around entity relationships.

**Query-driven design in practice (DynamoDB example)**

You're building a notification system. Two read patterns:

1. Get all notifications for a user, sorted by time.
2. Get unread notifications for a user.

In DynamoDB, you'd design one table with:

- Partition key: `user_id` (so all notifications for a user are co-located)
- Sort key: `created_at` (so they're naturally sorted)
- A GSI (Global Secondary Index) with partition key `user_id` and filter on `is_read=false` for pattern 2.

You designed the table to match your reads — not to model "what a notification is."

**When to choose SQL vs NoSQL**

|Choose SQL when|Choose NoSQL when|
|---|---|
|You need ACID transactions (e.g. payments, inventory)|You need massive write throughput (e.g. event logging, clickstream)|
|Data relationships are complex and query patterns are varied|Access patterns are known, fixed, and high-volume|
|Schema is stable and well-defined|Schema varies per record (e.g. product attributes differ by category)|
|You need flexible ad-hoc queries|You're optimising for single-digit millisecond reads at any scale|

#### Depth limit

- Know the schema-driven vs query-driven design distinction cold.
- Be able to explain why NoSQL has no JOINs and what that forces you to do.
- Know the SQL vs NoSQL decision criteria with at least two examples each.
- **Do not** go into the internal storage engines of DynamoDB, Cassandra, or MongoDB.
- **Do not** go into CAP theorem in depth — just know that NoSQL systems often trade consistency for availability/partition tolerance.

#### Outcome mental model

After studying, you should be able to answer:

> "Would you use SQL or NoSQL for a notification system? Why?"

**Strong answer:** "It depends on the scale and access patterns. If it's a simple system with low volume, SQL is fine — flexible queries, easy to reason about. At Swiggy scale — hundreds of millions of notifications per day — I'd lean NoSQL. The access patterns are predictable and fixed: fetch all notifications for a user sorted by time, mark as read. DynamoDB is a natural fit — partition by `user_id` for co-location, sort by `created_at`. It handles the write throughput easily and gives single-digit millisecond reads. The trade-off is rigidity — if we need a new access pattern, we may need a new index or table design. That's the NoSQL bargain."

---

### 7. Pagination Patterns at Scale

**Badge:** `Differentiator`

#### Background context (share this with Claude/Gemini when studying)

> I am a developer preparing for SDE II LLD interviews. Explain database pagination — specifically the performance difference between offset pagination and cursor/keyset pagination. Explain why LIMIT 10 OFFSET 100000 is slow at the database level — what the DB actually does internally. Then explain how cursor pagination works, why it's fast, and what its limitations are. Show me the SQL for both approaches. Use an order history or notification feed as the example.

#### What to know

**Offset pagination — how it works and why it's slow**

```sql
SELECT * FROM orders WHERE user_id = 42
ORDER BY created_at DESC
LIMIT 10 OFFSET 100000;
```

What the DB actually does: scans and counts 100,000 rows, discards them, then returns the next 10. The work grows linearly with the offset — page 1 is fast, page 10,000 is slow. At `OFFSET 100000`, you're paying the cost of reading 100,000 rows every time.

- ✅ Simple to implement, supports jumping to arbitrary pages ("go to page 50")
- ❌ Slow at high offsets — O(offset) cost every time
- ❌ Inconsistent — if a new row is inserted between page 1 and page 2 fetches, you'll see duplicates or skip rows

**Cursor/Keyset pagination — how it works and why it's fast**

Instead of "skip N rows," you use the last seen value as an anchor.

```sql
-- First page
SELECT * FROM orders WHERE user_id = 42
ORDER BY created_at DESC
LIMIT 10;
-- Returns rows with created_at values, last one is '2024-01-15 10:30:00'

-- Next page — using the cursor (last seen created_at)
SELECT * FROM orders WHERE user_id = 42
  AND created_at < '2024-01-15 10:30:00'
ORDER BY created_at DESC
LIMIT 10;
```

With an index on `(user_id, created_at)`, the DB jumps directly to the cursor position — no rows are scanned and discarded. Cost is O(1) regardless of how deep you are in the result set.

- ✅ Fast at any depth — O(1) with the right index
- ✅ Consistent — new inserts don't shift the cursor
- ❌ Cannot jump to arbitrary pages ("go to page 50") — cursor-based is forward-only
- ❌ Cursor must be on an indexed, unique (or near-unique) column

**When to use which:**

|Use offset when|Use cursor when|
|---|---|
|Total result set is small (< a few thousand rows)|Large or unbounded result sets (feeds, history)|
|Users need to jump to arbitrary page numbers|Infinite scroll / "load more" UX|
|Simplicity matters more than scale|Consistency under concurrent writes matters|

#### Depth limit

- Know exactly why offset is slow at the DB level (scans + discards N rows).
- Know the cursor pattern SQL and why it's O(1) with an index.
- Know the trade-off: cursor is fast but can't jump to arbitrary pages.
- **Do not** go into bi-directional cursor pagination or time-based cursor collision handling (two rows with the same timestamp) — just know the problem exists.

#### Outcome mental model

After studying, you should be able to answer:

> "How would you implement pagination for a user's order history that has 10,000 orders?"

**Strong answer:** "I'd use cursor-based pagination. Offset pagination would work for page 1 but by page 100 the DB is scanning and discarding thousands of rows on every request — it gets slower as users scroll deeper. With cursor pagination, the client sends the `created_at` of the last order they saw. The next query is `WHERE user_id = X AND created_at < cursor ORDER BY created_at DESC LIMIT 20`. With a composite index on `(user_id, created_at)`, the DB jumps straight to the cursor position — constant time at any depth. The trade-off is you can't jump to an arbitrary page, but for an infinite scroll UX that's fine."

---

### 8. Handling Semi-Structured Data — JSON Columns

**Badge:** `Differentiator`

#### Background context (share this with Claude/Gemini when studying)

> I am a developer preparing for SDE II LLD interviews. Explain when to use JSON or JSONB columns in a relational database instead of creating separate tables. Cover: what problem JSON columns solve, what they are good at, and what they are bad at. Then explain when you should NOT use a JSON column and create a proper table instead. Give me two concrete examples — one where JSON columns are the right choice and one where they are the wrong choice. Do not go into JSON indexing with GIN indexes or JSON schema validation in depth.

#### What to know

**What problem JSON columns solve** Sometimes entities have attributes that vary wildly between records — you'd need 20 optional columns (mostly NULL) or 10 separate lookup tables to model them properly. JSON columns let you store a flexible payload alongside structured columns.

Modern SQL databases (Postgres `JSONB`, MySQL `JSON`) store JSON natively and let you query inside it.

**When JSON columns are the right choice**

_Example 1 — User preferences:_ A user's notification preferences might include email frequency, push settings, theme preference, timezone. These vary, are always read together, rarely queried individually, and change as the product evolves.

```sql
-- Clean: one flexible column instead of 15 nullable columns
users(
  id BIGINT PRIMARY KEY,
  email TEXT,
  preferences JSONB   -- {"email_digest": "weekly", "push": true, "theme": "dark"}
)
```

_Example 2 — Product attributes:_ An electronics product has `wattage`, `voltage`, `connector_type`. A clothing product has `size`, `color`, `material`. Completely different attributes per category — JSON is a natural fit.

**When JSON columns are the wrong choice**

❌ **Querying on individual fields frequently:** `WHERE preferences->>'city' = 'Bangalore'` is slow without special indexing. If you filter or join on a field regularly, it should be a proper column with a standard index.

❌ **Updating individual nested fields frequently:** Updating one key inside a JSON column requires rewriting the entire JSON blob. For frequently-updated fields, a dedicated column is far more efficient.

❌ **Relationships between JSON data and other tables:** You can't do a real JOIN on a field inside a JSON column. If the data needs to relate to other tables, it should be a proper normalized column with a FK.

**The decision rule:**

> Store together, read together → JSON column. Filter on it, join on it, update it individually → proper column or table.

#### Depth limit

- Know the two criteria: "store and retrieve together" = JSON, "filter/join/update individually" = proper column.
- Know the two good examples and two bad examples above.
- Be able to make the call quickly in an interview when someone describes flexible or varying attributes.
- **Do not** go into GIN indexes for JSON querying, JSON path expressions, or JSON schema validation.

#### Outcome mental model

After studying, you should be able to answer:

> "How would you store product attributes that differ by category — electronics have voltage and wattage, clothing has size and color?"

**Strong answer:** "This is a classic flexible-attributes problem. I'd use a JSONB column called `attributes` on the `products` table. Each product stores its category-specific attributes as a JSON blob — `{"wattage": 60, "voltage": 220}` for electronics, `{"size": "L", "color": "red"}` for clothing. This avoids a sparse table with 50 nullable columns or a complex EAV (Entity-Attribute-Value) table. The trade-off: I shouldn't filter on these attributes frequently — `WHERE attributes->>'color' = 'red'` is slow at scale without special indexing. If I know I'll need to filter on `color` for a search feature, `color` should be a proper indexed column instead."

---

## Review Flashcards

|Question|Answer|
|---|---|
|When should you use a Composite Primary Key?|In a junction/mapping table for a Many-to-Many (M:N) relationship — it naturally enforces that the same pair can't appear twice (idempotency).|
|Why is UUID sometimes problematic for performance?|It's 16 bytes (vs 8 for BIGINT) and random — random inserts cause constant B-Tree page splits (index fragmentation), hurting write performance at scale.|
|What is the Leftmost Prefix Rule?|For a composite index (A, B, C), the DB can only use the index if queries filter starting from the left: A alone, A+B, or A+B+C. Filtering on B or C alone bypasses the index entirely.|
|What is the main drawback of Offset Pagination?|The DB scans and discards all skipped rows before returning the requested page — cost grows linearly with offset. `LIMIT 10 OFFSET 100000` scans 100,000 rows every time.|
|Optimistic vs Pessimistic locking — when to use each?|Optimistic (version column): low contention, read-heavy systems — conflicts are rare so no locks needed. Pessimistic (SELECT FOR UPDATE): high contention, write-heavy systems — conflicts are expected and retrying is a bad UX.|
|What is denormalization and when is it justified?|Intentionally duplicating data (e.g. copying `author_name` into `posts`) to eliminate an expensive JOIN on a hot read path. Justified when reads vastly outnumber writes and the JOIN is a measurable bottleneck.|
|What is the core difference between SQL and NoSQL design?|SQL = schema-driven (model entities and relationships first, queries are flexible). NoSQL = query-driven (decide read patterns first, design the table to serve them — data read together is stored together).|
|When should you use a JSON column instead of a proper table?|When attributes vary per record, are always read together as a blob, and you never need to filter or join on individual fields. If you filter or join on a field — it should be a proper column.|
|Why do you snapshot `unit_price` in an order_items junction table?|Menu prices can change after an order is placed. Snapshotting the price at order time ensures historical orders always reflect what the customer actually paid.|
|What is 3NF in practical terms?|No non-key column should depend on another non-key column. E.g. storing `user_city` in the `orders` table is wrong — it depends on `user_id`, not on the order itself. It belongs in the `users` table.|

---

## Suggested study order

1. Start with **topic 1 (ER Mapping)** — practice sketching schemas for 3–4 different systems until it feels automatic.
2. Then **topic 3 (Indexing)** — practise deriving indexes from SELECT queries with WHERE + ORDER BY.
3. Then **topic 2 (Key Design)** — UUID vs BIGINT comes up in almost every schema design discussion.
4. Then **topic 4 (Concurrency)** — the double-booking problem is a classic interview scenario.
5. Then **topics 5, 6, 7, 8** — do these in one pass. They're the "why" behind design decisions.

> **Practice drill:** Pick any app (Zomato, Instagram, Uber) and try to sketch its full schema in 10 minutes — entities, relationships, PKs, FKs, and one index per table. Then ask Claude or Gemini to critique it.