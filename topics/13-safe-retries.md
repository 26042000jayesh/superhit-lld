---
type: topic
id: T13
title: Safe retries
step: Failures
patterns: [9, 10]
date: 2026-12-27
---

# T13. Safe retries

## The lost reply: She paid once, and it counted twice

Asha renews her monthly tiffin plan for ₹2,000. She's in a lift, and the network drops at a bad moment.

<!-- moments -->
| Asha's phone | Your server | Charged | What just happened |
|---|---|---|---|
| Sends "pay ₹2,000" | | 0 | |
| | Takes ₹2,000 | 1 | It worked |
| Hears nothing | Sends "done" | 1 | The reply is lost on the way back |
| Sends "pay ₹2,000" again | | 1 | The app tries again, as it should |
| "Done" | Takes ₹2,000 | **2** | To your server, it's a new request. Both were correct, and she paid twice |

```svg
<svg viewBox="0 0 880 190" role="img" aria-label="The request arrives, but the reply is lost, so the phone sends the request again.">
  <rect class="blue" x="20" y="30" width="180" height="130"/><text class="blue" x="110" y="102">phone</text>
  <rect class="green" x="680" y="30" width="180" height="130"/><text class="green" x="770" y="102">server</text>
  <path class="blue" d="M214 52 H664 M650 42 L666 52 L650 62"/><text class="blue" x="440" y="38">pay ₹2,000</text>
  <path class="green" d="M666 96 H470"/><path class="red" d="M440 82 L466 110 M466 82 L440 110"/><text class="red" x="340" y="104">reply lost</text>
  <path class="blue" d="M214 142 H664 M650 132 L666 142 L650 152"/><text class="blue" x="440" y="172">pay ₹2,000, again</text>
</svg>
```

If the app never tries again, some payments are lost. If it does, some arrive twice. No reply doesn't mean "it failed". It means **"I don't know"**.

So make the second arrival harmless. This is called being **idempotent**: doing it twice has the same effect as doing it once.

"Set the plan to *active*" already is. "Take ₹2,000" is not.

**Rule:** Anything can arrive twice. Make the second time change nothing.

## The key: Give each attempt a name

How can the server tell "Asha tries again" from "Asha pays for a second month"? The requests look the same. Only the app knows.

So the app makes up a random id **when she opens the pay screen**, and sends the same id with every try. This is the **idempotency key**. The server remembers which keys it has seen:

```sql
CREATE TABLE requests (
  idem_key  VARCHAR(64) PRIMARY KEY,
  user_id   BIGINT NOT NULL,
  body_hash CHAR(64) NOT NULL,       -- what was asked
  reply     JSON                     -- what we answered
);
```

The primary key is a unique rule. So if five copies arrive together, MySQL lets one in, and the others get error 1062.

**Where people go wrong:**

| Mistake | What happens |
|---|---|
| The app makes a new key for each try | Every try looks new. She pays twice |
| The server makes the key | It can't tell a retry from a new request either |
| The key is "user + amount" | Next month's real payment is refused |

**What it doesn't cover:** Asha opens the app on her phone *and* her laptop, and pays on both. Those are two keys, and to this table they're two honest payments. So the thing she's paying for must refuse as well: "this plan is already paid for January", with its own unique rule on `(user_id, month)`.

**Rule:** The app names each attempt once, before the first try, and sends that name every time.

## Together: Save the key with the work

You have the key and the work. In what order do you save them? I sent one payment five times at once, and once more later. One try stops halfway, like a server that restarts.

### Weak: Do the work, then save the key
"Have I seen this key? No? Take the money, then save the key." It's the gap again. All five looked before anyone saved. She was charged **5 times**.

### Better: Save the key first, then do the work
Now only one gets in. Charged once, unless the one that got in is the one that stops. Then the key is saved, the work isn't, and every later try hears "already done". She was charged **0 times**, and the app said "paid".

### Best here: Both in one transaction

```js
await db.beginTransaction();
await db.query(
  'INSERT INTO requests (idem_key, user_id, body_hash) VALUES (?, ?, ?)',
  [key, userId, hash]);              // 1062: a repeat, so send the saved reply
const [charge] = await db.query(
  'UPDATE accounts SET balance = balance - ? WHERE user_id = ? AND balance >= ?',
  [paise, userId, paise]);
const reply = { status: charge.affectedRows === 1 ? 'paid' : 'not_enough_money' };
await db.query('UPDATE requests SET reply = ? WHERE idem_key = ?',
  [JSON.stringify(reply), key]);
await db.commit();                   // any other error: roll back
```

**Look at `affectedRows` before you write "paid".** If she has only ₹1, the update changes 0 rows and gives no error. Skip that check, and you save "paid" for money you never took.

| How | Times charged, in three runs |
|---|---|
| Work, then key | 5, 5, 5 |
| Key, then work, and the first one stops | 0, 0, 0 |
| Both together | 1, 1, 1 |

If it stops anywhere, both are undone, and the next try starts clean.

**What it costs:** the repeats wait while the first one is working. So keep it short, and never call another company from inside it.

**Rule:** Save the key and the work in the same transaction, or one of them will lie.

## Same answer: A repeat isn't an error

The second request arrives, and the key is already there. What do you reply? Not `409`. From Asha's side, nothing is wrong. She never heard the first answer, so **give it to her now**. That's why the table keeps the reply.

| The key is | You reply |
|---|---|
| New | Do the work |
| Known, and finished | The saved reply, the same as the first time |
| Known, and the first is still working | Nothing yet. The insert waits, gets 1062, and then the reply is there |
| Known, but the request is different | `422`. A bug in the app |

**The last row is important.** If the key says ₹2,000 and now it asks for ₹5,000, don't return the old reply. She would think that ₹5,000 was paid. Compare the saved hash of the request, and refuse if it's different.

**Check whose key it is.** Keep the user next to it, so that nobody can send someone else's key and read their reply.

**Should you save failures too?** Save a final "no", such as "not enough money". She adds money and presses Pay again, and that's a new attempt with a new key. Don't save "our server had a problem".

**How long to keep keys?** Longer than anyone would retry. A day or two is enough for an app. Then a job can delete old ones.

**Rule:** A repeat gets the first answer again, and the same key with a different request is refused.

## Reports: The news comes twice, or late

A payment company sends *you* a message: "payment 9001 succeeded". It tries again until you say "got it". So it can come twice, or late.

You didn't choose a key here, but they did: **their payment id**. Give it a unique rule, and use it in the same way:

1. Insert the payment with its id. If it's already there, reply `200` and stop
2. In the same transaction, change the plan, but only from the right status:

```sql
UPDATE plans SET status = 'active'
WHERE id = 88 AND status = 'waiting_for_payment';
```

I sent the same report 20 times at once to a table like this. One did the work, and 19 changed nothing.

**When it comes late,** the plan may already be `cancelled`, so 0 rows change. But this payment is *new*. You've taken money for something that's gone, so refund it. That's why step 1 comes first:

| Payment | Plan | It means |
|---|---|---|
| Already saved | Any | A repeat. Do nothing |
| New | Waiting | Normal. Turn it on |
| New | Cancelled | Late. Refund it |

Without step 1, a repeat looks like a late payment, and you'd refund a good one.

**Reply `200` for repeats.** If you send an error, they'll keep sending.

**Rule:** Use the sender's id as the key. First ask "have I seen this?", then ask "does the status allow it?"

## Outbox: Save here, and tell someone else

Asha has paid, and now the kitchen must hear about it. The kitchen is another service. So: save the order, then send the message. If the program stops in between, the order exists and nobody cooks.

Send first, then save? Then they may cook for an order that doesn't exist.

So write the message down **in your own database**, in the same transaction as the order. This table is called an **outbox**:

```sql
START TRANSACTION;
INSERT INTO orders (id, user_id) VALUES (88, 42);
INSERT INTO outbox (order_id, message) VALUES (88, 'order_paid');
COMMIT;
```

A separate job reads the outbox, sends each message, and marks it as sent. If the job stops, it carries on later.

100 orders, with the program stopping about one time in five:

| How the kitchen was told | Orders it heard about | Messages it got |
|---|---|---|
| Directly, after saving | **82** | 82 |
| Through an outbox | 100 | 116 |

Nothing was lost, but 16 came twice. The job sent them, then stopped before marking them. **You swap "sometimes never" for "sometimes twice"**, and twice is something you know how to handle. The kitchen uses the message's id as its key.

**What it costs:** a table, a job, and a delay of a second or so.

**Rule:** Save the message with the work, send it later, and expect it to arrive twice.

## Services: Every call can arrive twice, late or never

With several services, this is true of every call, not only payments:

| It arrives | What protects you |
|---|---|
| Twice | A key with a unique rule, on the side that **receives** |
| Late, or in the wrong order | The status must allow it, or a version number says it's old |
| Never | The sender keeps it and tries again. An outbox, or a job that asks |

**The sender keeps trying, and the receiver ignores repeats.** You need both halves.

**Pass the same key along.** Asha's request reaches Orders, which calls Payments. If Orders makes a new key each time it retries, Payments sees new requests. Build the key from something that stays the same: `order-88-pay`.

**Try again politely.** Wait longer each time: 1 second, 2, 4, 8, plus a bit of randomness. Stop after a few tries, and put it where a person can see it. And don't retry a `400`. It will never work.

"Exactly once delivery" really means this: delivered at least once, and *counted* once.

**Rule:** The sender keeps trying, the receiver ignores repeats, and both use the same key.

## Choose: Prove that she's charged once

| Situation | Use |
|---|---|
| An app may send the request again | A key from the app, saved with the work |
| Another company sends you news | Their id as the key, then the status |
| You must tell another service | An outbox |
| It only sets a value | Nothing. It's already safe |

"The user tapped Pay twice. Prove they're charged once."

| | |
|---|---|
| What I chose | A key made when the pay screen opens, with a unique rule, saved in the same transaction as the charge |
| Which step fails without it | The money is taken, the reply is lost, the app sends again, and the server takes it as new |
| What it costs | A table of keys, a job that cleans it, and repeats wait for the first one |
| What would change my mind | If it only sets a value, such as "plan is active". Then a repeat changes nothing anyway |

### Now one thing changes

"The money isn't in our database. A payment company takes it." Their charge can't be inside your transaction. So the best way above isn't possible any more.

- Save first: the payment as `pending`, with a key. Commit. A repeat now finds it `pending`, so reply `409`, "still working on it"
- Call the payment company **with that same key**. Now they're the ones who refuse to charge twice, so look for a company that supports this
- Save the result. If you stop before that, a job finds the `pending` payment and asks them: "what happened to this key?"

When both can't be saved together, write down what you're about to do, do it with a name, and be able to ask later.

**Rule:** Name it, save the name with the work, and let the second one get the first one's answer.
