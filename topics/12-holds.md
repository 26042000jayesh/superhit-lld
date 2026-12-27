---
type: topic
id: T12
title: Holds
step: Failures
patterns: [7]
date: 2026-12-27
---

# T12. Holds

## The empty berth: Taken by someone who left

It's the week before Pongal, and the train is nearly full. Kabir picks lower berth 7 and goes to pay. To stop anyone else from paying for it, your code marks the berth as taken.

<!-- moments -->
| Kabir | Everyone else | Berth 7 | What just happened |
|---|---|---|---|
| Picks berth 7 | | Taken | Good, nobody else can pay for it |
| Goes to pay | "Berth 7 is taken" | Taken | Still good |
| His phone rings. He closes the app | "Berth 7 is taken" | Taken | Your server hears nothing. Silence looks the same as thinking |
| | "Berth 7 is taken" | Taken | The train leaves with an empty berth, and 40 people were told no |

If you mark it only *after* the payment, two people can pay for one berth. If you mark it *before*, someone can walk away with it.

```svg
<svg viewBox="0 0 880 190" role="img" aria-label="A berth goes from free, to held for ten minutes, to sold. If time runs out, it goes back to free.">
  <rect class="green" x="30" y="30" width="180" height="76"/><text class="green" x="120" y="77">free</text>
  <rect class="mark" x="340" y="30" width="210" height="76"/><rect x="340" y="30" width="210" height="76" style="fill:none"/><text x="445" y="77">held till 10:10</text>
  <rect class="blue" x="680" y="30" width="180" height="76"/><text class="blue" x="770" y="77">sold</text>
  <path d="M222 60 H326 M314 50 L328 60 L314 70"/><text class="note" x="250" y="46">pick</text>
  <path class="blue" d="M562 60 H666 M654 50 L668 60 L654 70"/><text class="note" x="596" y="46">pay</text>
  <path class="red" d="M445 116 Q445 164 282 164 Q120 164 120 120 M110 134 L120 117 L131 134"/><text class="note" x="470" y="160">time's up: free again</text>
</svg>
```

You need something in between: a **hold**. It's a promise with an end time. "It's yours until 10:10. After that, others may take it."

Hotel rooms, cinema seats, the last kurta in the cart: anything a person needs a few minutes to finish needs a hold.

**Rule:** If someone needs time to finish, give them a promise that ends by itself.

## The clock: Save the end time, and let one statement decide

Put two things on the berth: who holds it, and until when.

```sql
UPDATE berths
SET status = 'held', hold_id = 501, held_until = NOW() + INTERVAL 10 MINUTE
WHERE journey_id = 5 AND berth_no = 7
  AND (status = 'free' OR (status = 'held' AND held_until < NOW()));
```

Read the last line aloud: "if it's free, or if the last hold has run out". One row changed means that it's yours. None changed means someone has it, so reply `409`.

I sent 50 people for berth 7 at the same moment:

| Berth 7 was | Got it | Refused |
|---|---|---|
| Free | 1 | 49 |
| Held, but the time ran out a second ago | 1 | 49 |
| Held for another minute | 0 | 50 |

It's the conditional update from Concurrency, with a clock in it. Use the **database's** clock (`NOW()`), not each app server's. Server clocks differ, and two of them could disagree about whether time is up.

**How long?** Long enough to pay, short enough that others don't give up. Ten minutes is a common choice. Show the countdown, so that people know. If they keep starting again to hold it forever, limit how many holds one person can have.

**What it costs:** for ten minutes, you turn away people who would have paid. A hold is never free, and that's why it's short.

**Rule:** A hold is a name and an end time, taken in one statement, by the database's clock.

## Release: Who sets it free?

The time is over. Does something have to happen? People often begin with a job that runs every minute and frees old holds. Then the job stops one night, and all the berths stay held.

Look at the statement again. It already treats an old hold as free. **Nobody has to release it.** I tested it with no job running at all, and the next person got the berth.

So do it in this order:

| | Its work | If it breaks |
|---|---|---|
| The check, inside each `UPDATE` | It decides. An old hold counts as free | It can't. It's part of the statement |
| The same check, inside each list | "Free berths" must include old holds | The screen says full when it isn't |
| A job, every minute or so | Tidies up: sets old holds to `free` | Nothing serious. It catches up later |

People forget the second row. If the berth *can* be taken but the screen shows it as taken, nobody will try.

**Free it early when you can.** If Kabir presses "Back", or his payment fails, release it at once. But don't count on it. Closing the app sends you nothing.

```sql
UPDATE berths SET status = 'free', hold_id = NULL, held_until = NULL
WHERE journey_id = 5 AND berth_no = 7 AND hold_id = 501 AND status = 'held';
```

The `hold_id` matters. Without it, a late "Back" from Kabir could release the hold of the person who came next.

**Rule:** The end time does the releasing. The job only tidies up.

## The tie: He pays just as time runs out

At 10:10:00, two things happen together. Kabir's payment succeeds, and Meera takes the berth, because his hold just ended. Who gets it?

Let the berth's own row decide. When the money arrives, ask: **is it still his, or is it free?**

```sql
UPDATE berths SET status = 'sold', hold_id = 501
WHERE journey_id = 5 AND berth_no = 7
  AND (status = 'free' OR (status = 'held' AND hold_id = 501));
```

It doesn't look at the time. The clock only says that others *may* take it. If nobody has, there's no reason to refuse him.

**Don't forget `status = 'free'`.** The tidying job may have released his hold a second ago. Ask only "is it still his?", and the answer is no. I tried that: he'd get a refund while the berth stayed empty.

Meera's update and Kabir's change the same row, so MySQL lets one go first, and the other changes 0 rows. I made both of them and the job collide 300 times. **Exactly one person got the berth, every time.**

| Kabir's update changes | It means | Then |
|---|---|---|
| 1 row | It's his | Send the ticket |
| 0 rows | Someone else has it | He has paid for nothing, so refund him |

**The refund isn't an error. It's part of the design.** Money can always arrive late. Record the payment first, then try to confirm. If that fails, or he had already cancelled, refund him and tell him honestly.

To make it rare, give the payment page a shorter limit than the hold: 8 minutes to pay, 10 minutes held.

**One trap:** the same "paid" message can come twice. The second changes 0 rows, because the berth is already sold, to him. That's *not* a reason to refund. So check if you've handled this payment before you look at the berth.

**Rule:** When payment and expiry meet, the row decides, and the loser gets a refund.

## Outside: Never keep a transaction open while someone pays

There's another way that looks simpler: start a transaction, lock the berth, let him pay, commit. The lock protects the berth, and if he leaves, it rolls back.

It works on your laptop. In real life, the lock is held as long as a person needs to find their phone. In my test, the next buyer waited 50 seconds and then got an error. Each open transaction also keeps one database connection busy, and you only have so many.

So use two short transactions, with the slow part between them:

| Step | Where | How long |
|---|---|---|
| 1. Hold the berth, save the booking as `pending` | Transaction 1 | Milliseconds |
| 2. He pays | **No transaction. Nothing is locked** | Minutes |
| 3. Save the payment, sell the berth, confirm the booking | Transaction 2 | Milliseconds |

The hold does the work of a lock, but it's a *row you can see*, not a lock inside MySQL. It survives a restart. It ends by itself. And the others get "taken" at once, instead of waiting.

| | A database lock | A hold |
|---|---|---|
| Lasts | Until commit | Until its end time |
| Others | Wait | Get an answer immediately |
| Server restarts | Gone | Still there |
| Good for | Milliseconds | Minutes |

**The same goes for any call to another system,** even a fast one. A payment service that usually takes 200 ms will one day take 30 seconds.

**Rule:** Lock for milliseconds, hold for minutes, and never call anyone from inside a transaction.

## Services: The hold is here, the payment is there

The berths are in a Booking service. The money is in a Payments service, with its own database. No transaction covers both, so the hold is what joins them.

| Step | Service | If it stops after this |
|---|---|---|
| 1. Hold berth 7, booking `pending` | Booking | The hold runs out by itself |
| 2. Take the money for booking 88 | Payments | Booking asks Payments later, and learns that it was paid |
| 3. Sell the berth, booking `confirmed` | Booking | Done |
| 3b. Or: the hold was lost | Booking, then Payments | Refund |

**The dangerous place is after step 2.** The money has moved, and Booking doesn't know. Payments sends a message, but it can get lost. So Booking also **asks**: a job looks at bookings that are still `pending` when the hold is about to end, and asks Payments, "what happened with booking 88?" There are three answers:

- **Paid:** confirm it
- **Not paid, and closed:** release the berth
- **No answer:** ask again. Don't guess, and don't refund what you haven't confirmed

**Try the one that's easy to undo first.** Releasing a hold is free. A refund takes days, and annoys people. That's why the hold comes before the payment, never after.

**Don't split for this.** If bookings and payment records can live in one database, step 3 is one transaction, and most of this table disappears. The payment company is still outside, though, so you still have to ask.

**Rule:** Hold first, charge second, and if you don't hear back, ask.

## Choose: What happens when they close the app?

| Ask | If yes |
|---|---|
| Does it finish in milliseconds? | No hold. One statement or one transaction |
| Does a person, or another company, take time? | A hold with an end time |
| Is it one special thing? | Put the hold on its own row |
| Are they all the same? | Hold a count. See below |

"They pick a seat and close the app. What happens?"

| | |
|---|---|
| What I chose | A hold with an end time on the berth's row. An old hold counts as free |
| Which step fails without it | He picks, the berth is marked taken, he leaves, and no code ever runs again to free it |
| What it costs | Ten minutes of saying no to others, and sometimes a refund |
| What would change my mind | If nobody competes for it. Then let them pay first, and check at the end |

### Now one thing changes

"It isn't one berth. It's 100 lunch slots, and all of them are the same." Nobody cares *which* slot they get.

- Keep a count of free slots, and one row for each hold with its quantity. In one transaction: `free = free - 2 WHERE free >= 2`, then insert the hold. With 80 people each taking 2, exactly 50 got them
- Now the count must be **given back** when a hold ends. The clock alone doesn't change a number, so here the job really is needed
- And it must be given back **once**. I let three jobs release the same ten old holds, and 100 slots became **140**. So first change the hold from `held` to `expired`, and add to the count only if that changed 1 row. Then it was 100, every time

**Rule:** One special thing: the clock frees it. A count: give it back exactly once.
