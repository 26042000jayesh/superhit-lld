---
type: topic
id: T3
title: API design
step: Endpoints
patterns: []
date: 2026-12-27
---

# T3. API design

## The loser: Say what the loser gets, not just the winner

Farhan and Gurpreet both want seat 7 for Sunday's cricket match. They tap "Book" in the same second. Your database does its job, and only Farhan gets it. Then the replies go out.

<!-- moments -->
| Farhan's app | Gurpreet's app | Seat 7 | What just happened |
|---|---|---|---|
| Sends "book seat 7" | Sends "book seat 7" | Free | Both ask |
| Gets `200` | | Farhan's | His booking is saved |
| | Gets `200`, with an error inside | Farhan's | The body says "seat taken", but the code says "fine" |
| Shows "Booked" | Shows "Booked" | Farhan's | His app only looked at the `200`. Two people travel to the ground, and there's one seat |

The data was right. The **reply** was wrong. An API is a contract, and the loser's half was never written.

```svg
<svg viewBox="0 0 880 190" role="img" aria-label="Two people send the same request. One gets 201 booked, the other gets 409 seat taken.">
  <rect class="blue" x="20" y="14" width="190" height="64"/><text class="blue" x="115" y="54">Farhan</text>
  <rect class="green" x="20" y="112" width="190" height="64"/><text class="green" x="115" y="152">Gurpreet</text>
  <rect class="mark" x="330" y="30" width="190" height="130"/><text class="big" x="425" y="105">seat 7</text>
  <path class="blue" d="M220 46 L318 74 M304 60 L320 75 L300 80"/><path class="green" d="M220 144 L318 116 M300 110 L320 115 L304 130"/>
  <path class="blue" d="M530 74 L640 46 M620 42 L642 46 L626 60"/><path class="red" d="M530 116 L640 144 M626 130 L642 144 L620 148"/>
  <text class="blue" x="750" y="54">201 booked</text><text class="red" x="750" y="152">409 taken</text>
</svg>
```

So for every endpoint, write two things: what the winner gets, and what everyone else gets. The second takes longer, and that's where the design is.

**Rule:** For every endpoint, write down what the loser sees.

## Things: Name the thing, and let the method be the verb

The first draft often looks like this: `POST /bookSeat`, `POST /cancelBooking`, `GET /getMyBookings`. Each one is a new word that callers must learn.

Name the **things** instead. The HTTP method already is the verb:

| Endpoint | What it's for | Safe to send twice? |
|---|---|---|
| `GET /matches/12/seats` | Show which seats are free | Yes, it changes nothing |
| `POST /bookings` | Book a seat | **No.** Each call may create a booking |
| `GET /bookings/88` | Show one booking | Yes |
| `PATCH /bookings/88` | Change part of it | If it *sets* a value, yes. If it *adds* ("two more seats"), **no** |
| `PUT /bookings/88` | Replace all of it | Yes, the end is the same |
| `DELETE /bookings/88` | Remove it | Yes, it's gone either way |

Look at the last column. Networks fail, and apps send again. Every **no** needs a plan for that. Timeouts, below, has it.

**What about actions?** "Cancel" isn't deleting, because you keep the booking for the refund. Two good ways:
- Change the status: `PATCH /bookings/88` with `{"status": "cancelled"}`
- If the action has its own data, make it a thing: `POST /bookings/88/refunds`

**Keep it short.** Five or six endpoints cover most designs. For each, say who calls it and why. If you can't, drop it.

**Changing it later:** old apps stay on people's phones for years. Adding a field is safe. Renaming or removing one breaks them. So put a version in the path (`/v1/bookings`), and start `/v2` only when you must break something.

**What it costs:** some actions feel forced as things. Being the same everywhere matters more.

**Rule:** Paths are things, methods are verbs, and anything that adds needs a plan for being sent twice.

## Codes: The number tells the app what to do next

An app reads the code first, often before the body. So each code should mean one *action*:

| Code | It means | The app should |
|---|---|---|
| `200` / `201` | Done / created | Show it |
| `202` | Accepted, not finished | Ask again later |
| `400` | The request itself is wrong | Fix the input. Sending it again won't help |
| `401` | I don't know who you are | Log in |
| `403` | I know you, and you may not | Stop |
| `404` | There's no such thing | Go back |
| `409` | A good request, but the situation says no | Show the new situation, and let them choose |
| `429` | Too many requests | Wait, then try again. `Retry-After` says how long |
| `500` / `503` | Our fault | Try again after a moment |

Two pairs get mixed up:

**`400` or `409`?** Would the same request have worked a minute ago? Seat "banana" is never valid: `400`. Seat 7 was free a minute ago: `409`.

**`403` or `404`?** Gurpreet opens booking 88, which is Farhan's. `403` tells him that booking 88 exists. If that itself is private, reply `404`. And check the owner on every call that has an id in it. Logging in only says who he is, not that 88 is his.

**What it costs:** you must agree on the list and stay with it. This many is plenty.

**Rule:** Choose the code by what the app should do next.

## Reasons: One 409 can mean three different things

### Weak: `200` with an error inside
Every app must remember to look in the body. One of them forgets, and Gurpreet's screen says "Booked".

### Better: `400` for everything that goes wrong
Now failure looks like failure. But the app can't tell "you typed it wrong" from "someone was faster", so it can only say "Something went wrong".

### Best here: `409`, with a reason the code can read

```json
{
  "error": "seat_taken",
  "message": "Seat 7 was just booked by someone else.",
  "seats_left": [6, 11, 12]
}
```

| Part | For whom |
|---|---|
| `error` | The app's code. A short word that never changes |
| `message` | The person. You can improve the words at any time |
| The extra data | The next step, without another call |

The short word matters, because one endpoint has several reasons to say `409`: `seat_taken`, `sale_closed`, `limit_reached`. Each needs a different screen. If apps have to compare the message text, fixing a spelling mistake breaks them.

**Where it comes from:** your database already knows. A unique rule gives error 1062, so reply `seat_taken`. A conditional update changes 0 rows, so read the row again and say why.

**Don't say too much.** Not who took the seat, and never a raw SQL error.

**Rule:** Give the code for the machine, a fixed word for the reason, and a sentence for the person.

## Timeouts: When there is no reply at all

Your API calls a Seats service. It has three possible endings, not two: yes, no, and **silence**.

I made an app that gives up after half a second, and a server that needs longer:

| | The app saw | In the database |
|---|---|---|
| First try | "Timed out" | **The booking was saved** |
| Sent again, as a new request | `201` | 2 bookings |
| Sent again, with the same request id | `200`, and the first booking | 1 booking |

A timeout doesn't mean "it failed". It means "I don't know". So the reply for that has to be designed too:

- **The caller sends an id** that it made up before the first try, usually in a header called `Idempotency-Key`
- **You keep it, with a unique rule.** If it comes again, return the first answer
- **The caller can also ask:** `GET /bookings?request_id=r-1`

**What your own API says while it doesn't know:** not `201`, and not `500` either. Save the booking as `pending`, reply `202`, and find out in the background.

**What it costs:** a column, a unique rule, and callers who must send the id. Do it for every `POST` that creates something or moves money. Safe retries explains how to store it.

**Rule:** A timeout means "I don't know". Make every call that adds something safe to send again.

## Choose: Write the contract for one endpoint

For the main endpoint, write this much. For the others, one line each is enough.

| | `POST /bookings` |
|---|---|
| What it's for | Book one seat for one match |
| Sends | `match_id`, `seat_id`, and an `Idempotency-Key` header |
| Winner | `201`, with the booking |
| Loser | `409 seat_taken`, with seats that are still free |
| Sent twice | `200`, with the same booking |
| Not allowed | `401` if not logged in |

"Two people book the same seat. What does the API reply?"

| | |
|---|---|
| What I chose | `201` for the first. `409` with `seat_taken` for the second |
| Which step fails without it | The second app gets `200`, doesn't read the body, and shows "Booked" |
| What it costs | A fixed list of reasons that I can't rename later |
| What would change my mind | A waiting list. Then the second person isn't a loser, and gets `201` with a place in the queue |

### Now one thing changes

"Booking now needs a check with the stadium, and that takes 30 seconds." If you keep the connection open, the app gives up and nobody knows what happened.

- Save the booking as `pending` and reply at once: `202`, with `"status": "pending"` and its address, `/bookings/88`
- The app asks `GET /bookings/88` every few seconds. It sees `pending`, then `confirmed` or `refused`
- The loser now finds out **later**, so "refused" becomes a status and not a code. The screen must never say "Booked" while it's `pending`

**Rule:** Winner, loser, sent twice, and no reply: design all four.
