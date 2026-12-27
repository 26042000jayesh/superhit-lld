---
type: problem
id: PR4
title: Movie booking
hard_part: One seat, two people
patterns: [1, 6, 7, 9]
round: read
date: 2026-12-26
---

# PR4. Movie booking

**The problem:** Design the backend for booking movie tickets. People pick a show, choose seats and pay.

**Spot the patterns first**

| In the problem | Pattern |
|---|---|
| A movie plays many times | P1 Thing and occurrence |
| Two people want one seat | [P6 Unique rule decides](../patterns/06-unique-rule-decides.md) |
| Someone picks seats and leaves | P7 Hold and expire |
| "Pay" is tapped twice | P9 Idempotency key |

## 1. Clarify (0–5 min)

> **You:** How long do we keep a seat for someone who hasn't paid?
> **Interviewer:** You decide.
> **You:** 10 minutes. Up to 10 seats per booking, and cancelling is allowed before the show. How big is the busiest moment?
> **Interviewer:** 50,000 people open one show.
> **You:** Then the one promise I'll protect is: a seat is never sold twice for the same show.

- **In:** see shows, see seats, hold, pay, cancel
- **Out:** reviews, snacks, offers

## 2. Entities (5–12 min)

- **Cinema** 1:N **Screen** 1:N **Seat**
- **Movie** 1:N **Show**, and **Screen** 1:N **Show**
- **User** 1:N **Booking**, and **Booking** 1:N **Payment** (tries can fail)
- **Booking** M:N **Seat**, through **BookingSeat**

> **Interviewer:** Why not a "taken" column on the seat?
> **You:** The same chair is sold again at 9 pm. Taken belongs to a seat *for one show*, so it's a row that joins the two.

## 3. Endpoints (12–20 min)

| Endpoint | Why it exists | Replies |
|---|---|---|
| `GET /shows?movie=&city=&date=` | Find a show | `200` |
| `GET /shows/{id}/seats` | Draw the seat map. May be a few seconds old | `200` |
| `POST /bookings` `{show_id, seat_ids}` | **Holds** the seats before any money moves | `201` with `hold_expires_at`, or `409` seat taken |
| `POST /bookings/{id}/payments` with `Idempotency-Key` | Pays | `202` started, or `409` hold expired |
| `GET /bookings/{id}` | The app asks "am I confirmed yet?" | `200` |
| `DELETE /bookings/{id}` | Cancels and frees the seats | `204`, or `409` too late |

> **Interviewer:** Why not book and pay in one call?
> **You:** Paying is slow and can be retried. The hold has to commit first, so no transaction stays open while they pay.

## 4. Tables (20–30 min)

| Table | Columns | Why |
|---|---|---|
| `cinemas` | `id, name, city` | The search is by city |
| `screens` | `id, cinema_id, name` | Seats belong to a screen |
| `seats` | `id, screen_id, row_label, number` | The chair itself |
| `movies` | `id, title` | The thing |
| `shows` | `id, movie_id, screen_id, starts_at, price` | The occurrence. Index `(movie_id, starts_at)` for the search |
| `bookings` | `id, user_id, show_id, status, amount, hold_expires_at` | `held`, `confirmed`, `expired` or `cancelled`. `amount` is copied, so a later price change doesn't touch it. Index `(status, hold_expires_at)` for the expiry job |
| `booking_seats` | `id, booking_id, show_id, seat_id` | A row means "taken". **`UNIQUE (show_id, seat_id)`** keeps the promise |
| `payments` | `id, booking_id, status, idempotency_key` | One row per try. `UNIQUE (idempotency_key)` |

> **Interviewer:** `show_id` is already on the booking. Why repeat it?
> **You:** A unique rule only sees columns in its own table. That copy is what lets the database refuse the second sale.

## 5. Failures (30–40 min)

> **Interviewer:** Two people tap the same seat. What happens?
> **You:** Both inserts reach the database. The unique rule refuses the second, and that person gets a `409`.
> **Interviewer:** Why not lock the seat?
> **You:** The lock would stay open while they pay, so everyone else waits.

| What goes wrong | What happens |
|---|---|
| One of three seats is taken | One transaction, so all three or none |
| Big crowd on the same seats | Some get a deadlock (1213). Insert seats in id order, and retry |
| Someone leaves without paying | A job expires the hold and deletes its `booking_seats` rows |
| "Pay" is sent twice | Same key, one `payments` row, one charge |
| The payment service reports twice | The second report changes 0 rows in `payments` → ignore it |
| 50,000 people open the seat map | Cache the reads for a few seconds. The insert still decides |

> **Interviewer:** The payment succeeds just as the hold expires. Who wins?
> **You:** Both try to move the same status out of `held`. The first one does. The other changes 0 rows, so either the payment is refunded or the expiry job stops.

```sql
-- Payment succeeded (one transaction)
UPDATE payments SET status = 'succeeded' WHERE id = ? AND status = 'pending';  -- 0 rows: a repeat, stop
UPDATE bookings SET status = 'confirmed' WHERE id = ? AND status = 'held';     -- 0 rows: refund

-- Expiry job (one transaction)
UPDATE bookings SET status = 'expired'
 WHERE id = ? AND status = 'held' AND hold_expires_at <= NOW();                -- 0 rows: stop
DELETE FROM booking_seats WHERE booking_id = ?;
```

- **Measured:** 200 bookings, both at once: 184 confirmed, 16 expired with a refund. None confirmed without a seat
- **Never call the payment service inside a transaction.** Save the `pending` row, commit, call, then run the block above

## 6. Tradeoffs (40–45 min)

> **Interviewer:** What's the weakest part?
> **You:** Expiring and cancelling delete the `booking_seats` rows, so I lose which seats they were. If support needs that, I'd copy them to a history table.
> **Interviewer:** When would you design it differently?
> **You:** If seats weren't numbered. Then it's only a count, and a conditional update is enough.
> **Interviewer:** Now allow cancelling up to an hour before the show.
> **You:** `DELETE` moves `confirmed` to `cancelled` only if the show is more than an hour away, else `409`. The same transaction deletes the seat rows and marks the payment `refund_due`. A job sends the refund, so a slow payment service can't block the cancel.

**The cost I accept:** an expiry job. If it's late, a free seat looks taken a little longer.

## Say it aloud

> "The promise is that a seat is never sold twice for a show. A unique rule keeps it. A hold gives people time to pay, and the booking's status decides whether the payment or the expiry won."

## Your turn (no answer here)

Close this page and do both aloud, in five minutes.
1. A user pays from two tabs, with two different keys. Follow both payments through the tables.
2. The cinema wants to block 10 seats for repairs, for one evening. What changes?

## Recall

Why isn't "taken" a column on seats?::The same chair is sold again for the next show. Taken belongs to a seat for one show
The payment succeeds just as the hold expires. Who wins?::Whoever changes the status from held first. The other changes 0 rows: the payment is refunded, or the expiry job stops
