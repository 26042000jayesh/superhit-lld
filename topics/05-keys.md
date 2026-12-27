---
type: topic
id: T5
title: Keys
step: Tables
patterns: [6]
date: 2026-12-27
---

# T5. Keys

## The change: The name on the row changed

Email looks like a perfect key. Everyone has one, no two are the same, and you already store it. So `users` uses the email as its primary key, and every order keeps the email of its customer.

Then Meera changes her email.

<!-- moments -->
| users | orders | Orders found for Meera | What just happened |
|---|---|---|---|
| meera@old.in | meera@old.in, five times | 5 | All good for a year |
| meera@new.in | meera@old.in, five times | **0** | She edited her profile. Her orders still point to the old name |

I ran it: 0 of 5 orders found, and no error. With a foreign key, MySQL would have refused the change instead, so she couldn't fix her own email.

```svg
<svg viewBox="0 0 880 190" role="img" aria-label="The email can change, but the number 42 stays, and the orders point to the number.">
  <rect class="mark" x="330" y="40" width="200" height="110"/><text class="big" x="430" y="88">42</text><text x="430" y="126">never changes</text>
  <rect class="blue" x="20" y="60" width="210" height="70"/><text class="blue" x="125" y="103">orders</text>
  <path class="blue" d="M240 95 H318 M306 85 L320 95 L306 105"/>
  <rect class="red" x="640" y="20" width="220" height="60"/><text class="red" x="750" y="58">meera@old.in</text><path class="red" d="M654 52 L846 48"/>
  <rect class="green" x="640" y="110" width="220" height="60"/><text class="green" x="750" y="148">meera@new.in</text>
  <path d="M540 95 L628 54 M540 95 L628 136"/>
</svg>
```

A **primary key** is the name that every other table uses for this row. If it changes, all of them are wrong at once. So the main question isn't "is it unique?" It's **"will it ever change?"**

**Rule:** A key is a name other tables remember, so it must never change.

## Made-up ids: Use an id that means nothing

A **natural key** comes from the real world: an email, a phone number, a vehicle number. A **surrogate key** is one you make up, and it means nothing.

Meaning is the problem. Anything that means something can be corrected, reused or changed:

| It looks permanent | Then |
|---|---|
| Phone number | She changes it, and the company gives the old one to someone else |
| Email | She gets married, or changes jobs |
| Vehicle number | The car is registered again in another state |
| Name and birthday | Two people share both |

So use a made-up id as the key, and protect the natural one with a unique rule:

```sql
CREATE TABLE users (
  id    BIGINT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(191) NOT NULL UNIQUE
);
```

Now they do separate jobs. The id says *which row*. The unique rule says *no two accounts with one email*. Meera can change her email in one place, and her orders don't care.

**Don't forget the unique rule.** An id alone lets you save the same person twice, as rows 42 and 43.

**What it costs:** one more column, and you join to see the email.

**When a natural key is fine:** the list is fixed by someone else and never changes, such as currency codes (`INR`) or state codes.

**Rule:** Make up an id for the key, and put a unique rule on the real-world value.

## UUID: A number inside, a UUID outside

Two ways to make up an id. `BIGINT AUTO_INCREMENT` counts 1, 2, 3. A **UUID** is a long random value that nobody has to hand out. I put 3 lakh rows in each:

| Key | Time to insert | Size, with two more indexes |
|---|---|---|
| BIGINT, counting up | 3.8 s | 44 MB |
| UUID, stored as 16 bytes | 7.7 s | 69 MB |
| UUID, stored as text | 8.6 s | 100 MB |

There are two reasons. A UUID is bigger (16 bytes against 8, or 36 as text), and **every other index stores the primary key too**, so you pay again for each index. And MySQL keeps rows in key order. A counting number goes at the end, but a random one goes somewhere in the middle, every time.

But the counting number has its own problem. Your link says `/orders/1041`. Anyone can try 1042. And if someone orders on Monday and again on Friday, the difference tells them how many orders you had.

So use both:

```sql
CREATE TABLE orders (
  id        BIGINT AUTO_INCREMENT PRIMARY KEY,   -- for joins, inside
  public_id BINARY(16) NOT NULL UNIQUE,          -- for links, outside
  user_id   BIGINT NOT NULL
);
```

**Make the UUID in your app,** with `crypto.randomUUID()` in Node. MySQL's own `UUID()` is built from the clock. I asked for three in a row, and only a few characters changed: `8e624b75-…`, `8e6255dc-…`, `8e625b3a-…`. That's easy to guess.

**What it costs:** one more index, and code that turns one into the other at the edge.

**A UUID doesn't replace a permission check.** It's hard to guess, but links get shared. Still check that the order belongs to the person asking.

**When a UUID as the key is right:** many places must create ids without asking a central database. The last part shows one.

**Rule:** Count inside, where size matters. Show a UUID outside, where guessing matters.

## Two columns: A pair can be the key, if it happens once

A student joins a course. The row *is* the pair, so the pair can be the key:

```sql
CREATE TABLE enrolments (
  student_id BIGINT NOT NULL,
  course_id  BIGINT NOT NULL,
  joined_on  DATE NOT NULL,
  PRIMARY KEY (student_id, course_id)
);
```

This is a **composite key**. No extra id, and MySQL refuses a second enrolment for you.

Now copy the idea to an order: `PRIMARY KEY (order_id, dish_id)`. Meera asks for one dosa plain and one with extra chutney. The second is **refused**, because it's the same pair. I tried it.

So ask: **can this pair honestly happen twice?**

| Pair | Twice? | Use |
|---|---|---|
| Student and course | No | The pair as the key |
| Hall and date | No | A unique rule on the pair |
| Order and dish | Yes, with another note | An id for each line |

**Key, or an id plus a unique rule?** Both refuse duplicates. Give the row its own id when other tables point to it, because carrying two columns everywhere is painful. If nothing points to it, the pair alone is enough.

**The order of the columns matters.** `(student_id, course_id)` finds a student's courses fast, but not a course's students. That needs another index, the other way round.

**Rule:** Use the pair as the key only if it can never honestly happen twice.

## Foreign keys: What they protect, and what they cost

A foreign key says "this id must exist over there". You get two things. MySQL refuses an order for a customer who doesn't exist (error 1452). And it refuses to delete a customer who has orders (error 1451). Your code can have bugs, and the data still stays whole.

**What it costs,** measured:

| | Without | With |
|---|---|---|
| 1 lakh inserts | 0.6 s | 0.7 s |
| Adding an order while someone is changing that customer's row | Goes through | **Waits** until they commit |

The first is small. The second surprises people. To check that the customer exists, MySQL takes a light lock on the customer's row. If another transaction is holding that row, your insert waits. Keep transactions short and you won't notice.

**`ON DELETE CASCADE`** deletes the children too. It's fine for things that mean nothing alone, such as the lines of a cart. Never use it on orders or payments, where one wrong delete takes the history with it.

**When you can't have one:** the other table is in another database. Then your code does the check.

**Rule:** Use a foreign key inside one database. It's a cheap guard that still works when your code has a bug.

## Types: Pick a type that can't tell a lie

The type is a rule too. Three choices cause most of the trouble:

| Value | Wrong type | What I got | Use |
|---|---|---|---|
| Money | `FLOAT` | ₹0.10 added 1 lakh times gave ₹10,000.000149 | Whole paise in `BIGINT`, or `DECIMAL` |
| A date | `VARCHAR` | Sorted: 10 Jan 2026, 2 Dec 2025, 9 Jan 2026 | `DATE` |
| A moment | `DATETIME`, in local time | Saved at 09:00 in India. A server on UTC also reads "09:00", which is 5½ hours wrong | Save in UTC, or use `TIMESTAMP` |

A float can't hold 0.10 exactly, so tiny errors add up. Text sorts letter by letter, so "10" comes before "2". And `DATETIME` stores the clock on the wall, without saying which wall. `TIMESTAMP` gave the UTC server 03:30, which is the same moment. But it ends in January 2038, so don't use it for a loan's last date.

**`NULL` means "we don't know".** If every row must have a value, say `NOT NULL`.

**Rule:** Money in whole paise, dates as dates, moments in UTC.

## Deleting: Mark it, then fix the unique rule

Meera closes her account. Her old orders still point to user 42, so you can't just remove the row. The usual answer is a **soft delete**: keep the row and set `deleted_at`.

Then she comes back and signs up with the same email. It's refused with error 1062. The old row still holds it.

A unique rule doesn't know about `deleted_at`. But it does ignore `NULL`, so use that:

```sql
CREATE TABLE members (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  email      VARCHAR(191) NOT NULL,
  deleted_at DATETIME,
  active     TINYINT DEFAULT 1,            -- 1, or NULL once deleted
  UNIQUE (email, active)
);

UPDATE members SET deleted_at = NOW(), active = NULL WHERE id = 42;
```

Two active accounts with one email: refused. An active one next to any number of deleted ones: allowed. I tested both.

**What it costs:** every query must remember `deleted_at IS NULL`. Forget once, and deleted people appear in a list. So do it only where history needs the row. For a cart item, really delete it. If she asks you to erase her personal details, a soft delete isn't enough either. Blank out the name and email, and keep the id.

**Rule:** If history points to it, mark it deleted, and make sure the unique rule lets the name be used again.

## Choose: Go down the list for every table

| Ask | If yes |
|---|---|
| Will other tables or links remember it? | A made-up id |
| Do people outside see it? | A UUID next to the number |
| Is the real-world value unique? | A unique rule on it as well |
| Is the row just a pair that happens once? | The pair is the key |
| Is it in the same database? | A foreign key |
| Is it money, a date or a moment? | Whole paise, `DATE`, or a moment in UTC |
| Must history keep it after it's deleted? | Mark it, and let the unique rule ignore it |

"UUID or auto-increment?"

| | |
|---|---|
| What I chose | `BIGINT` as the key, and a separate `public_id` UUID for links |
| Which step fails without it | With only the number, someone changes `/orders/1041` to 1042. With only a UUID, every insert lands in a random place, and every index carries 16 bytes more |
| What it costs | One more unique index, and turning one id into the other at the edge |
| What would change my mind | Ids that must be created in many places at once |

### Now one thing changes

"The app must work without a network in villages, and send its orders later." Or two databases both create orders. Both of them count 1, 2, 3, and when the rows meet, they clash.

- Nobody can hand out the next number, so each device must create an id that no other will. That's what a UUID is for
- It also makes sending safe. The phone makes the id *before* it sends, so if the same order arrives twice, the key refuses the second
- To keep inserts near the end, use an id that starts with the time. **UUIDv7, ULID and Snowflake** are names for this

Two services that share ids are the same case.

**Rule:** One database that counts: a number. Many places that create: a UUID.
