---
type: topic
id: T1
title: Scoping
step: Clarify
patterns: []
date: 2026-12-27
---

# T1. Scoping

## The promise: Start with what must never break

"Design an app to book wedding halls." You have 45 minutes, and it sounds easy, so you start drawing.

<!-- moments -->
| Minute | You design | Still missing | What just happened |
|---|---|---|---|
| 2 | Search by city | Booking | It feels like a good start |
| 9 | Photos and reviews | Booking | Everyone likes photos |
| 18 | Offers and banners | Booking | More tables, all correct |
| 25 | A question arrives | Booking | "Two families pay for one hall on 5 December. What happens?" You have nothing |

Nothing you drew was wrong. It was the wrong part. Bad search is annoying. Two weddings in one hall on one day is a disaster.

```svg
<svg viewBox="0 0 880 200" role="img" aria-label="Many features sit around the outside. One promise sits in the middle: one hall, one date, one family.">
  <rect class="blue" x="20" y="16" width="190" height="62"/><text class="blue" x="115" y="55">search</text>
  <rect class="blue" x="20" y="116" width="190" height="62"/><text class="blue" x="115" y="155">photos</text>
  <rect class="mark" x="280" y="28" width="330" height="140"/>
  <text class="big" x="445" y="90">one hall, one date,</text><text class="big" x="445" y="126">one family</text>
  <rect class="green" x="680" y="16" width="180" height="62"/><text class="green" x="770" y="55">offers</text>
  <rect class="green" x="680" y="116" width="180" height="62"/><text class="green" x="770" y="155">reviews</text>
</svg>
```

Every system has one sentence like this: **the promise that must never break**. Its tables, its endpoints and its failures are the real design. The rest is ordinary work around it.

| System | The promise |
|---|---|
| Wedding halls | One hall and one date belong to one family |
| A wallet | Money is never lost, and never counted twice |
| Notifications | Nobody gets the same alert twice |

**How to find it:** ask "what mistake would make us phone the customer and say sorry?"

**Rule:** Find the one promise that must never break, and design that first.

## In and out: List everything, then cut out loud

You can't skip the other features without saying so. People will think you forgot them.

### Weak: Start with the first thing you think of
You go deep on search, because it came first. Time decides what gets left out, not you.

### Better: List every feature, and do them all
Nothing is forgotten. But eight features in 45 minutes means eight shallow answers.

### Best here: List, name the promise, then cut
Take two minutes to list. Say the promise. Then sort the list by it:

| Feature | In or out | Why |
|---|---|---|
| Book a hall for a date | **In** | It is the promise |
| Pay an advance | **In** | The date must wait while they pay |
| Cancel | **In** | It gives the date back |
| Search by city | In, but thin | One endpoint, one index |
| Photos, reviews, offers | Out | They can't break the promise |

"Out" doesn't mean "not important". It means "I can add this later without changing the core tables". That sentence is your test. If adding it later *would* change the core tables, keep it in, or at least leave room. Booking half a day is a good example: it changes what a "date" is.

**What it costs:** two or three minutes with an empty page. And you may cut something they care about, so say the list aloud and ask, "Is anything here more important than I think?"

**Rule:** Cut only what you can add later without changing the core tables.

## Questions: Ask only what changes the design

"Mobile or web?" "Which language?" These sound careful, but no answer would change a table. A good question has two answers that lead to two different designs.

| Ask | If one answer | If the other |
|---|---|---|
| Is it one special thing, or many of the same? | One hall: a unique rule | 200 chairs on rent: a count |
| Does it finish at once, or does someone take time? | At once: one transaction | They pay for 10 minutes: a hold that ends |
| Can it be undone? | No: two or three statuses | Yes: a cancelled status, a refund, a history |
| What can change later? | Nothing: just point to it | The price: copy it into the booking |
| Who uses it, and what does each do most? | Families search: indexes | Hall owners approve each request: one more status, and one more endpoint |

Five is enough. Each one maps to something you'll draw in the next 40 minutes.

**What if they say "you decide"?** Then decide, and say it: "I'll assume a hall is booked for a whole day." Write it at the top. An assumption you say aloud can be corrected. One you keep to yourself becomes a surprise in minute 35.

**When to stop asking:** when you can say the promise in one sentence, and you know what's in. More questions after that are a way of not starting.

**Rule:** Before you ask, check that the two answers would give you two different designs.

## Numbers: Rough numbers, only to rule things out

You don't need exact numbers. You need to know which problems you *don't* have.

Say there are 10,000 halls, and each is booked 120 days a year:

| Question | Rough working | What it tells you |
|---|---|---|
| Bookings a year | 10,000 × 120 = 12 lakh | One MySQL table is fine for years |
| Bookings a second | 12 lakh ÷ 365 ÷ 86,400 = 0.04 | Writing is not the problem |
| Views a second | 100 views per booking = 4 | Even 10 times that is small |

So there's no need to split the database, and no need for a queue in front of bookings. You just saved ten minutes.

But an average hides the crowd. On a lucky wedding date, 50 families may want the same hall in the same minute. The total is tiny. The fight for **one row** is real, and that's a concurrency problem, not a size problem.

So ask for two numbers: how many in total, and **how many want the same thing at the same moment**. The second one shapes the design far more often.

**What it costs:** a minute. If it's taking longer, round harder.

**Rule:** Total numbers tell you what to skip. The crowd on one item tells you what to design.

## Owners: Ask who owns which data

Sometimes you hear, "payments is a separate service." That changes your design, so ask three things about it:

| Ask | For wedding halls |
|---|---|
| Who is allowed to change this fact? | Payments owns "the advance is paid". You only keep a copy |
| What do I do when it doesn't answer? | Keep the date held, and ask again |
| Can its news arrive late, or twice? | Yes. So the same "paid" message must be safe to receive twice |

Then check one thing about your own side: **is the promise inside one database?** One hall, one date, one family needs a single table with a unique rule. If halls live in one service and dates in another, no unique rule can cover both, and you've made the hardest part harder.

**When not to split:** if nobody mentions services, start with one application and one database. Splitting is something you do for a reason, such as separate teams or very different traffic. It's not a sign of a better design.

**Rule:** Keep the promise inside one database, and ask who owns everything outside it.

## Choose: Five minutes, then draw

By minute five, you should have these four lines on the page:

| Line | For wedding halls |
|---|---|
| The promise | One hall and one date belong to one family |
| In | Book, pay an advance, cancel, thin search |
| Out | Photos, reviews, offers |
| I'm assuming | Whole days only, ₹ only, up to 50 families want one date at once |

If someone asks "what do you ask before you draw anything?", here's the answer:

| | |
|---|---|
| What I chose | Name the one promise first, then cut every feature that can't break it |
| Which step fails without it | I spend 25 minutes on search, and reach the double booking with no time left |
| What it costs | Three quiet minutes at the start, and some features I only mention |
| What would change my mind | If they say search is the hard part. Then that's the promise, and booking gets thin |

### Now one thing changes

"Forget double bookings, the hall owner sorts those out by phone. But we must never lose a payment." The screens look the same. The design doesn't:

- **The core table changes.** It was `bookings` with a unique rule. Now it's `payments`, where rows are added and never edited
- **The failure changes.** It was two families at the same moment. Now it's a payment that succeeds while your server is down
- **The questions change.** "How long is a date held?" goes. "How do we compare our records with the payment company's?" comes in

One sentence moved, and most of the design moved with it. That's why you find it first.

**Rule:** Say the promise, what's in, what's out and what you assume. Then draw.
