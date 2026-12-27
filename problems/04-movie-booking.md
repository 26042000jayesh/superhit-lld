---
id: M4
title: Movie booking
hard: One seat, two people
asks: Design the backend for booking movie tickets. People pick a show, choose seats and pay.
---

## Clarify

### 1: I write the name, and wait

> Design the backend for booking movie tickets. People pick a show, choose seats and pay.
> *Testing: Do I start drawing, or do I ask first?*

My hand wants to draw tables at once, because I've booked tickets a hundred times. But I don't know *his* version yet. Maybe seats aren't numbered. Maybe nobody can cancel. If I guess, I may design the wrong thing for 40 minutes.

So I write only the name, and say: =="Before I design, can I ask a few questions about how it's used?"==

### 3: What's in, and what's out

I ask only what would change my tables. Not "which language?" or "how many cities?"

=="Can people choose exact seats, or does the system pick? How long do we keep a seat for someone who hasn't paid yet?"==

> Exact seats. For the time, you decide.
> *Testing: Can I decide, and move on?*

"You decide" isn't a trap. I say 10 minutes, a bit longer than paying takes, and at most 10 seats a booking. Then I put reviews, snacks and offers under OUT, so I don't drift there later.

=="And how busy is the worst moment?"==

> A big movie opens, and 50,000 people come to one show.
> *Testing: Do I ask for a number, and will I use it?*

I write that in red. It's not "a lot of traffic". It's a lot of people on **one show**, which is much harder.

### 5: One promise, in a box

Before I leave this step, I say the one thing that must never go wrong: =="A seat is never sold twice for the same show. If anything has to be slow or a little late, it won't be this."==

I draw a box around it. Everything from here has to protect that line. When I'm lost later, I'll look at the box.

**Moving on:** I could ask ten more questions. But I have what's in, what's out, a size and a promise, and that's enough to start.

**Rule:** Ask what would change your tables, then put one promise in a box.

## Entities

### 7: Boxes, with space inside

I say each thing while I draw it: =="A cinema has screens. A screen has seats. A movie has shows, and each show is on one screen."==

Why is a **show** its own box, and not a time on the movie? The same movie plays five times today, and people buy a ticket for one of those five. That's [Thing and occurrence](../patterns/01-thing-and-occurrence.md).

I leave the boxes almost empty. If I fill in columns now, I'll use up ten minutes and forget how the boxes connect.

### 10: A question mark is fine

Now bookings. One booking has many seats. And one seat, over many shows, has many bookings.

=="That's many on both sides, so something is missing between them. I don't know its name yet. I'll mark it, and fix it when I do the tables."==

I draw the line with "M : N ??" on it. Saying "I'll come back to this" is better than going quiet for two minutes. But I have to really come back.

**Moving on:** Every thing in the story has a box, and one question mark is waiting for me.

**Rule:** Draw boxes and lines first. Mark what you don't know, and come back to it.

## Endpoints

### 13: My first APIs

I follow the person through the app: find a show, see its seats, book, pay. For each step I write one call.

For the last two I write a single one, `POST /book`, which takes the seats and the money together. One tap for the user, one call for me.

> The bank takes 30 seconds to answer. The phone loses its network, and the app sends the same thing again. What happens?
> *Testing: Do I see that paying is slow, and can arrive twice?*

### 17: One call becomes two

I follow it, step by step: =="The first request is still waiting for the bank, with a transaction open. The second one starts from the beginning. She could be charged twice."==

So I cross it out and split it: =="Hold first, which is quick. Pay second, which is slow. The payment carries an [idempotency key](../patterns/09-idempotency-key.md), so a repeat finds the first one."==

Paying answers `202`: "I've started, ask me later". That's why there's a `GET /bookings/:id`.

I also write what the **loser** gets. `409`, seat taken, and the app draws the seats again. An API isn't finished until the unhappy reply is there.

**My mistake:** I joined a quick step and a slow one, only because it looked simpler.

**Moving on:** Each call has a reason and a "no". I'm skipping the calls for the cinema's own staff, and I say so.

**Rule:** Never join a quick step and a slow one. For every call, write what the loser gets.

## Tables

### 21: Filling the boxes

Now I go back to my boxes, and add columns. Most are easy. Then comes the important question: how do I know that a seat is sold?

The quickest idea is one more column on `seats`: `taken`, yes or no. I write it.

> This screen runs the movie at 6 and again at 9. What does "taken" mean then?
> *Testing: Do I know what's really being sold?*

### 24: The table that was missing

I say what's wrong before I fix it: =="F12 sold at 6 would look sold at 9. So 'taken' doesn't belong to the chair. It belongs to the chair *for one show*."==

And there's my question mark. I wipe it, and draw the table between bookings and seats. In `booking_seats`, a row **means** taken. And on `(show_id, seat_id)` I put a unique rule, so the database itself keeps the promise.

> The booking already has show_id. Why write it again?
> *Testing: Do I have a reason, or is it a habit?*

=="A unique rule only sees columns in its own table. That copy lets the database refuse the second sale. And a booking never moves to another show, so the copy can't go wrong."==

**My mistake:** I asked "is it taken?" before "taken for *what*?"

### 26: The booking's life

A booking isn't simply there or not there. It starts as `held`, and becomes `confirmed` or `expired`. So it gets a status, and an end time for the hold. That's [Hold and expire](../patterns/07-hold-and-expire.md).

I copy the amount too: =="If the price changes tomorrow, this booking doesn't."==

> Who ends a hold when she closes the app?
> *Testing: Do I know that no code runs when someone leaves?*

=="Nobody's phone will tell us. A small job looks for holds that are over, marks them expired, and deletes their seat rows."==

### 29: Payments, and two indexes

A payment can fail, and she can try again. So each try is a row in `payments`, and its key is unique.

Then I do something that takes 30 seconds and is easy to forget. I read my APIs again, and ask each one: which index do you need?

- Finding shows: `(movie_id, starts_at)`
- The job that ends holds: `(status, hold_exp)`
- The seat map: the unique rule starts with `show_id`, so it's already there

**Moving on:** The promise has a rule in the database, and each search has an index. Now I try to break it myself.

**Rule:** Put the promise into a unique rule. Then read your APIs again to find the indexes.

## Failures

### 31: My first answer is a lock

> Two people tap F12 together. What happens?
> *Testing: Can I follow both of them, step by step?*

I'm nervous, and I say the first thing that comes to mind: =="I'd lock the seat, let her pay, and then unlock it."==

It sounds right. I even write it down.

> And if she takes four minutes to pay?
> *Testing: Do I notice the slow step inside the lock?*

### 33: Two people, two lines

=="Then he waits four minutes, with a transaction open for each of them. That's bad."== I cross it out. When I'm unsure, I draw a line for each person, and write what the database does.

A inserts a row for F12, and commits. B inserts the same row. He waits until A commits, a few milliseconds, and gets error 1062. My code turns that into `409`. The four minutes happen *later*, with no lock at all.

I ran this with 50 people on one seat: 1 got it, 49 got `409`. That's [Unique rule decides](../patterns/06-unique-rule-decides.md).

> What if I want three seats, and one is taken?
> *Testing: All or nothing?*

=="One transaction, so all three or none. I insert them in the order of their ids, so two groups don't block each other. If there's still a deadlock, I try again."==

**My mistake:** The right rule was already on the board, and I still reached for a lock.

### 35: The same thing, twice

I don't wait for his question. I go through my own list: at once, **twice**, halfway, late.

- **She taps Pay twice.** Same key, so there's one payment row, and the second tap gets the first answer
- **The bank reports the same payment twice.** I change it from `pending` to `paid`. The second time that changes 0 rows, so I stop
- **She pays in two tabs.** Two different keys, so both go through. But only the first finds the booking still `held`. The other gets a refund

=="The key stops repeats of one request. The status stops everything else."==

### 37: It stops halfway

> Your server dies just after the bank took the money.
> *Testing: Did I write anything down before I called the bank?*

=="Before calling the bank, I save the payment as pending. So after a restart, we know that something was started."==

A job looks for payments that have been `pending` for more than two minutes, and asks the bank about each, using its key. It doesn't guess, and it doesn't charge again.

I also say one thing that he likes: =="I never call the bank inside a transaction."==

### 38: Late money

> The hold ends while the bank is still working. Who gets the seat?
> *Testing: What do I do when 0 rows change?*

Two pieces of code want the same booking. The payment wants to make it `confirmed`. The job wants to make it `expired`. Both say `WHERE status = 'held'`.

=="So whoever comes first wins, and the other one changes 0 rows. If the job won, she gets her money back."==

I raced them 200 times. Each time there was exactly one winner, never a confirmed booking without its seat.

=="And if her hold is over, but nobody has ended it yet? Then I accept the money. Nobody else is waiting."==

### 39: The number I'd forgotten

I look at the board, and see my red number. **50,000 people.** I wrote it down, and never used it.

=="Most of them only look at the seat map. So I keep each show's map in memory for two seconds. It may be a little old. That's fine, because the map never decides. The insert decides."==

On my small machine with 2 CPUs, MySQL could answer about 2,000 seat maps a second. With the two-second copy, it answers *one* every two seconds, however many people look.

**My mistake:** I asked for a number, and then forgot it for 35 minutes.

**Moving on:** Two at once, twice, halfway, late, and too many. Each has a fix on the board.

**Rule:** Go through the list yourself: two at once, twice, halfway, late, too many.

## Tradeoffs

### 40: I say the weak part first

=="The weakest part is the job that ends holds."== It's better that I say it than he does.

> OK. It's been down for an hour. What do people see?
> *Testing: Is the weak part only slow, or is it wrong?*

I think, and it's worse than I expected. Every abandoned seat still has its row, so the unique rule refuses everyone. The hall looks full, and it's half empty.

=="So the job shouldn't decide. When someone wants a seat, my code first ends any old hold on it, in the same transaction. Then the job only tidies up."==

I tested that with the job switched off: the next person got the seat.

### 41: What did I throw away?

> A customer calls: "I had F12 yesterday." Can you check?
> *Testing: Do I see what my delete costs?*

I can't. When a hold ends, I delete its seat rows. =="I lose the history, only to free the seat."==

So I keep the row, and add a column `active`. It's 1 while the seat is taken, and `NULL` when it's over. I add it to the unique rule. MySQL never sees two `NULL`s as equal, so any number of old rows can stay, but only one active one.

It's one small column, and support can see what happened.

### 42: He changes the rules

> Good. Now four friends book together, and each one pays for their own seat.
> *Testing: Does the design bend, or does it break?*

I wipe the bottom of the board to make space. And before I change anything, I say what **stays**: =="The seats, the show and the unique rule. A seat still can't be sold twice."==

Then the quick fix: allow four payments, and confirm the booking when they add up to the full amount.

> Three have paid. The fourth closed the app, and the ten minutes are over.
> *Testing: Can I find the real cause, or do I add another patch?*

### 44: One new box

With my quick fix, the whole booking expires. =="I'd refund three people who did nothing wrong."==

Can I put the status on each seat? Then one person who buys ten seats needs ten payments. That's not it either.

=="What ends together? The seats that *one person pays for*. That thing has no box yet."== I draw it, and call it a `share`. The status, the end time and the amount move there from the booking. A payment is now for a share.

A normal booking has one share, so nothing changes for it. The SQL stays almost the same: `bookings` becomes `shares`. I ran it: three paid and kept their seats, the fourth seat went to a stranger, and there were no refunds.

**My mistake:** I added payments before I asked whose status it was. And I should have asked *him*: "if one doesn't pay, do the others keep their seats?"

### 45: Thirty seconds to finish

He looks at the clock. I don't add anything new. I point at the box, and say it once more:

=="The promise is that a seat is never sold twice for a show, and a unique rule keeps it. A hold gives people time to pay. The status decides who wins when things arrive late or twice. What I pay for that is a job to tidy up, and a refund now and then."==

**Moving on:** With ten more minutes, I'd ask about cancelling. It's the same kind of move: `confirmed` to `cancelled`, and the seat's `active` becomes `NULL`.

**Rule:** First say what stays. Then look for the thing that has no box yet.

## After

### The framework, filled in

| Step | I asked myself | My answer here |
|---|---|---|
| Clarify | What must never go wrong? | A seat sold twice for one show |
| Entities | What are the things, and how many of each? | A chair, and that chair *for one show* |
| Endpoints | Who calls it, and what does the loser get? | Hold, then pay. The loser gets `409` |
| Tables | Which rule keeps the promise? | `UNIQUE (show_id, seat_id, active)` |
| Failures | What if it's two at once, twice, halfway or late? | 1062, a key, a `pending` row, and "0 rows means refund" |
| Tradeoffs | What does it cost, and what if one thing changes? | A job to tidy up. Each friend pays: one new table |

### What I'd take to the next problem

- **"Taken for what?"** If something is sold again and again, look for the table in the middle
- **A quick step and a slow step** never share a call or a transaction
- **"What ends together?"** The status belongs there
- **0 rows changed** is an answer. Decide what it means each time

### Where the patterns were

| On the board | Pattern |
|---|---|
| `shows`, next to `movies` | [Thing and occurrence](../patterns/01-thing-and-occurrence.md) |
| `UNIQUE` on `booking_seats` | [Unique rule decides](../patterns/06-unique-rule-decides.md) |
| `held` and `hold_exp` | [Hold and expire](../patterns/07-hold-and-expire.md) |
| `idem_key` | [Idempotency key](../patterns/09-idempotency-key.md) |

### Try these with the same six questions

No answers here. Take one, a blank page and a pen.

1. A badminton court that people book by the hour
2. A seat on a night bus that stops in five towns. Someone rides only from the second to the fourth

### The finished tables

`cinemas`, `screens`, `movies` and `users` are left out, because nothing hard happens there.

```sql
CREATE TABLE seats (
  id        BIGINT AUTO_INCREMENT PRIMARY KEY,
  screen_id BIGINT NOT NULL,
  row_label CHAR(2) NOT NULL,
  number    INT NOT NULL,
  UNIQUE (screen_id, row_label, number)
);

CREATE TABLE shows (
  id        BIGINT AUTO_INCREMENT PRIMARY KEY,
  movie_id  BIGINT NOT NULL,
  screen_id BIGINT NOT NULL,
  starts_at DATETIME NOT NULL,
  price     BIGINT NOT NULL,                    -- in paise
  KEY (movie_id, starts_at)
);

CREATE TABLE bookings (
  id      BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,                      -- who booked
  show_id BIGINT NOT NULL,
  FOREIGN KEY (show_id) REFERENCES shows(id)
);

CREATE TABLE shares (                           -- the seats one person pays for
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  booking_id BIGINT NOT NULL,
  payer_id   BIGINT NOT NULL,
  amount     BIGINT NOT NULL,                   -- a copy
  status     VARCHAR(10) NOT NULL DEFAULT 'held',
  hold_exp   DATETIME(3) NOT NULL,
  KEY (status, hold_exp),
  FOREIGN KEY (booking_id) REFERENCES bookings(id)
);

CREATE TABLE booking_seats (
  id       BIGINT AUTO_INCREMENT PRIMARY KEY,
  share_id BIGINT NOT NULL,
  show_id  BIGINT NOT NULL,
  seat_id  BIGINT NOT NULL,
  active   TINYINT DEFAULT 1,                   -- NULL once it's over
  UNIQUE KEY sold_once (show_id, seat_id, active),
  FOREIGN KEY (share_id) REFERENCES shares(id),
  FOREIGN KEY (seat_id) REFERENCES seats(id)
);

CREATE TABLE payments (
  id       BIGINT AUTO_INCREMENT PRIMARY KEY,
  share_id BIGINT NOT NULL,
  idem_key VARCHAR(64) NOT NULL UNIQUE,
  status   VARCHAR(10) NOT NULL DEFAULT 'pending',
  FOREIGN KEY (share_id) REFERENCES shares(id)
);
```

### The code that keeps the promise

`tx` runs everything in one transaction, and undoes it all on an error. I tested this code with crowds, races, late money and a server that stops after each step.

```js
// groups: [{ payer: 42, seats: [7, 8] }], one for each person who pays
async function hold(userId, showId, groups, tries = 3) {
  const seats = groups.flatMap((g) => g.seats);
  if (!seats.length || seats.length > 10) return { code: 400 };
  try {
    return await tx(async (c) => {
      await endOld(c, showId, seats);
      const [b] = await c.query(
        'INSERT INTO bookings (user_id, show_id) VALUES (?, ?)', [userId, showId]);
      for (const g of groups) {
        const [s] = await c.query(
          `INSERT INTO shares (booking_id, payer_id, amount, hold_exp)
           SELECT ?, ?, price * ?, NOW(3) + INTERVAL 10 MINUTE
           FROM shows WHERE id = ?`, [b.insertId, g.payer, g.seats.length, showId]);
        const [r] = await c.query(             // only seats of this show's own screen
          `INSERT INTO booking_seats (share_id, show_id, seat_id)
           SELECT ?, sh.id, s.id FROM shows sh JOIN seats s USING (screen_id)
           WHERE sh.id = ? AND s.id IN (?) ORDER BY s.id`,
          [s.insertId, showId, g.seats]);
        if (r.affectedRows !== g.seats.length) throw new Error('no_such_seat');
      }
      return { code: 201, bookingId: b.insertId };
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return { code: 409, error: 'seat_taken' };
    if (err.code === 'ER_LOCK_DEADLOCK' && tries) {
      return hold(userId, showId, groups, tries - 1);
    }
    throw err;
  }
}

async function endOld(c, showId, seats) {      // so nobody waits for the job
  const [old] = await c.query(
    `SELECT DISTINCT s.id FROM booking_seats bs JOIN shares s ON s.id = bs.share_id
     WHERE bs.show_id = ? AND bs.seat_id IN (?) AND bs.active = 1
       AND s.status = 'held' AND s.hold_exp < NOW(3)`, [showId, seats]);
  for (const { id } of old) await expire(c, id);
}

async function expire(c, shareId) {            // the job calls this too
  const [r] = await c.query(
    `UPDATE shares SET status = 'expired'
     WHERE id = ? AND status = 'held' AND hold_exp < NOW(3)`, [shareId]);
  if (r.affectedRows === 1) {
    await c.query(
      'UPDATE booking_seats SET active = NULL WHERE share_id = ?', [shareId]);
  }
}

async function paid(paymentId) {               // the bank says yes, maybe twice
  return tx(async (c) => {
    const [p] = await c.query(
      `UPDATE payments SET status = 'paid'
       WHERE id = ? AND status = 'pending'`, [paymentId]);
    if (p.affectedRows === 0) return 'repeat';
    const [s] = await c.query(
      `UPDATE shares SET status = 'confirmed' WHERE status = 'held'
       AND id = (SELECT share_id FROM payments WHERE id = ?)`, [paymentId]);
    if (s.affectedRows === 1) return 'confirmed';
    await c.query(
      "UPDATE payments SET status = 'refund_due' WHERE id = ?", [paymentId]);
    return 'refund';
  });
}
```
