---
id: M5
title: Hotel reservation
hard: Nights, room types, and giving rooms back
asks: Design a hotel's booking system. Guests choose dates and a type of room, and pay to confirm.
---

## Clarify

### 1: A room, or a kind of room?

> Design a hotel's booking system. Guests choose dates and a type of room, and pay to confirm.
> *Testing: Do I hear the words "type of room"?*

He said "a type of room", not "room 204". That could change everything, so I check it. =="When I book a Deluxe room, do I know the room's number?"==

> No. Reception gives you a number when you arrive.
> *Testing: Do I know what's being sold?*

So nobody buys a room. They buy *one of the twenty Deluxe rooms*. I write "20 of a type", and it already feels more like counting than like seats in a cinema.

### 3: What's in, and what's out

=="Is the price the same every night? How long may someone take to pay? And can they cancel?"==

> Weekends cost more, and prices change. For paying, you decide. Yes, they can cancel.
> *Testing: Do I ask about each night, or only about the stay?*

I choose 15 minutes to pay. Food, room service and check-in stay out.

=="How big is it?"== Four room types, about 150 rooms, open for the next year. That's small. The hard part here won't be the size.

### 5: One promise, in a box

What's the worst evening for a hotel? A tired family with a paid booking, and no room.

=="For every night, we never promise more rooms of a type than the hotel allows."==

I say "for every night" slowly. A stay of three nights is three promises.

**Moving on:** I count rooms of a type, night by night. That's enough to draw.

**Rule:** Listen for *what* is counted, and *per what*. Here: rooms of a type, for each night.

## Entities

### 7: The night is a thing

I draw `room_types` and `bookings`. Then I try to put the number 20 somewhere. On the room type? That's true for a building. But what's *free* is different on the 5th and on the 6th.

=="So there's something between a room type and a date: one Deluxe *night*. It has how many are booked, and its own price."== I draw a box called `nights`, and suddenly the weekend price has a home too.

It's the same idea as a class and its Sundays: [Thing and occurrence](../patterns/01-thing-and-occurrence.md).

### 10: Three nights, or four?

> She arrives on the 5th and leaves on the 8th. Which nights?
> *Testing: Am I careful with the edges?*

I count on my fingers, and I'm not ashamed of it. The 5th, 6th and 7th. =="Three. The 8th is only a morning. So the room can be sold again for the night of the 8th."==

I write it as a rule on the board: `night >= from AND night < to`. If I got this wrong, the hotel would lose one night with every single guest.

**Moving on:** A booking touches several nights. The night is where the promise lives.

**Rule:** If a number is different every day, give each day its own row.

## Endpoints

### 13: Searching isn't booking

`GET /availability?from=&to=` shows what's free, with prices. `POST /bookings` takes the dates, the type and the total she saw. Then `POST /bookings/:id/payments`, and `DELETE /bookings/:id`.

=="The first one may be a few seconds old. It's only for looking. The second one decides."==

If a night is full, she gets `409`, and I say *which* night. =="Then the app can offer: the 5th and 6th are free, but not the 7th."==

### 17: The manager's screen

> A manager opens December on her screen. She changes some prices, and saves after lunch.
> *Testing: Do I think about the second kind of user?*

I had forgotten her. If two managers do it, the later one overwrites the other's work.

=="Each night has a version. She sends back the versions she saw. If a night was changed meanwhile, she gets 412 for it, and sees the new price."== That's a [Version check](../patterns/08-version-check.md).

And a booking must *not* raise that version. Otherwise her screen would be out of date every few minutes, only because guests are booking.

**Moving on:** Guests look, hold and pay. Managers edit with a version. Each has a clear "no".

**Rule:** Tell the loser *which* part failed. And look for the second kind of user.

## Tables

### 21: From and to

In `bookings` I write `check_in`, `check_out`, the type and how many rooms. To find out if there's space, I count the bookings that overlap with her dates.

> Two people do that at the same moment, for the last room.
> *Testing: Which row do they fight over?*

### 24: Something to fight over

None. =="Each one counts 19, each one adds a row, and now there are 21. They never touch the same row, so nothing stops them."==

But I have `nights` on the board. =="I put `booked` there. To book, I lock her nights, check each one, and add one to each. Everyone who wants the 6th must come to the row of the 6th."==

So `nights` has `sell_limit`, `booked`, `price` and `version`, and the key is the pair: type and night.

**My mistake:** I stored the dates in the way people *say* them. The promise is about single nights.

### 27: What did each night cost?

She pays ₹5,000 for Friday and ₹7,000 for Saturday. Next week the prices change, and then she cancels only... I stop. =="I copy the price of each night into `booking_nights`. A refund must come from what she paid, not from today's price."== A [Snapshot](../patterns/04-snapshot.md), once for each night.

The booking starts as `held`, with an end time in 15 minutes. And I say it aloud, so I don't forget: =="A held room counts as booked."==

**Moving on:** The nights keep the promise, the booking keeps the story, and its nights keep the prices.

**Rule:** If two people can break your rule without touching the same row, give them a row to meet at.

## Failures

### 30: The last room

> Two families want the last Deluxe, from the 5th to the 8th.
> *Testing: Can I walk through it with locks?*

=="Both lock the nights in date order. The first gets all three. The second waits at the 5th, then sees that it's full, and gets 409."==

> Why in date order?
> *Testing: Do I know, or did I read it somewhere?*

=="If one takes the 5th first, and another starts at the 7th, each can hold what the other needs. In the same order, one just waits behind the other."==

I ran 400 people with random dates for 10 rooms. No night went over its limit, and there wasn't one deadlock.

### 33: The hold runs out

She picks the dates, and closes the app. After 15 minutes, her rooms must come back.

In the cinema, an old hold could simply be ignored. Not here. =="`booked` is a number, and a number doesn't know the time. Someone has to take one away, for each night."==

> Your job runs on two servers. Both find her hold.
> *Testing: Can I give back twice?*

=="They could. So first the booking moves from held to expired, and only if *that* changed one row do I touch the nights."== I let ten workers do it at the same time. One gave the room back, and nine did nothing.

It's the hard case of [Hold and expire](../patterns/07-hold-and-expire.md).

### 36: The job is down

I've learned not to trust that job. =="If it stops, rooms look full for hours. So before I look at the nights, my booking code itself ends old holds for that type."==

I tested it with the job switched off. Five of five rooms were held, one of them too long. The next guest got a room, and the one after was told it's full.

### 38: Paid late

> Her payment arrives after 16 minutes.
> *Testing: Is there one answer, or does it depend?*

=="If the booking is still 'held', nobody has taken it back, so I confirm it. If it's 'expired', her room may be gone, so I refund. The status decides, not the clock."==

**Moving on:** At once, twice, halfway, late. And for halfway: a booking and all its nights are one transaction.

**Rule:** A count can't expire by itself. Give back exactly once: change the status first.

## Tradeoffs

### 40: One row for every night

=="Everyone who wants the same Saturday waits at one row."== I measured it: about 700 bookings a second for the same three nights, on a small machine. This hotel gets maybe a hundred a day.

=="The other cost is making the rows: four types for a year is 1,460. A job adds one day, every night."==

### 41: Sell 22 of 20

> Every weekend, two guests don't come. We'd like to sell 22 of the 20 rooms.
> *Testing: Did I mix up two numbers?*

I look at `sell_limit`, and I'm glad about that name. =="It was never the number of rooms. It's how many we *dare* to sell. Set it to 22 for the Saturdays."== The promise says "than the hotel allows", so nothing breaks.

If all 22 come, someone has to be sent to another hotel, and that costs money. =="That's a decision for the hotel, not for my code."==

### 42: The wedding

> A wedding. The family wants 10 Deluxe rooms kept for two nights. Their guests book one by one, by a link.
> *Testing: Does the design bend, or does it break?*

I wipe the bottom. What **stays**: =="The nights and their limit. Holds and giving back."==

The quick fix: ten bookings in the family's name.

> The first guest arrives with his link. Whose booking is he?
> *Testing: Do I see that a fake row causes trouble?*

### 43: A block

I'd have to turn a fake booking into his, with his dates and his payment. If he cancels, it must become fake again. And a week before the wedding, someone has to guess which ones are still fake.

=="Those ten rooms aren't bookings. They're *kept*. That's a thing of its own, a block, with a count for each night: how many are kept, and how many are used."==

On the hotel's side, all ten are already in `booked`, so nobody else can take them. A guest with the link takes from the block, not from the hotel. When the block ends, the unused rooms go back, once, just like a hold.

I ran it with 30 wedding guests and 30 others. The guests got exactly 10 rooms, the others got the 10 that were left, and no night was over.

### 44: Two going back at once

> And if a guest cancels while the block is ending?
> *Testing: Two gives-back at once. Do I still count right?*

=="Then his room must go to the right place: to the block while it's open, or else to the hotel. Both lock the block's row first, so they can't both miss it."== I ran that too: four guests cancelled while the block ended, and every count was right.

I notice that it's the same question as with the hold. =="Who gives back, to whom, and how do I know it happens once?"==

**My mistake:** I used fake bookings, because I had a table that nearly fitted.

### 45: Thirty seconds to finish

=="The promise is about nights: never more than the hotel allows. Each night of each type is a row with a count, and everyone meets there. A hold takes from it, and gives back exactly once. A block is a hold that other people can book from. What I pay for that is one row for every night, and care when giving back."==

**Moving on:** With more time, I'd do changing the dates. It's a new booking and a cancelled one, in the same transaction.

**Rule:** Don't use fake rows of an old thing. Give the new thing its own name.

## After

### The framework, filled in

| Step | I asked myself | My answer here |
|---|---|---|
| Clarify | What must never go wrong? | A paid booking and no room |
| Entities | What are the things, and how many of each? | A room type, and that type *on one night* |
| Endpoints | Who calls it, and what does the loser get? | Guests: `409`, and which night. Managers: `412` |
| Tables | Which rule keeps the promise? | `booked` on each night's row, checked under a lock |
| Failures | What if it's two at once, twice, halfway or late? | Lock in date order. Give back once: status first, then the count |
| Tradeoffs | What does it cost, and what if one thing changes? | A row for each night. A wedding: a block with its own count |

### What I'd take to the next problem

- **Seats or a count?** If they're all alike, count them. A number can't expire by itself
- **`from <= day < to`**, always, with the end left out
- **Name a limit for what it is:** `sell_limit`, not `rooms`
- **Fake rows** mean that something has no table yet

### Where the patterns were

| On the board | Pattern |
|---|---|
| `nights`, next to `room_types` | [Thing and occurrence](../patterns/01-thing-and-occurrence.md) |
| `price` in `booking_nights` | [Snapshot](../patterns/04-snapshot.md) |
| `held`, `hold_exp`, and giving back | [Hold and expire](../patterns/07-hold-and-expire.md) |
| `version` on a night | [Version check](../patterns/08-version-check.md) |

### Try these with the same six questions

No answers here. Take one, a blank page and a pen.

1. Rental cameras: a shop has six of the same model, and people take them for some days
2. A trek with 12 places that needs a guide, and each guide can only do one trek at a time

### The finished tables

`room_types` and `users` are left out. The first and last night of a booking come from its `booking_nights`.

```sql
CREATE TABLE nights (                           -- one type of room, on one night
  room_type_id BIGINT NOT NULL,
  night        DATE NOT NULL,
  sell_limit   INT NOT NULL,                    -- can be more than the real rooms
  booked       INT NOT NULL DEFAULT 0,          -- held rooms are counted too
  price        BIGINT NOT NULL,                 -- in paise
  version      INT NOT NULL DEFAULT 1,          -- for the manager's screen
  PRIMARY KEY (room_type_id, night)
);

CREATE TABLE blocks (                           -- rooms kept for one group
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  room_type_id BIGINT NOT NULL,
  name         VARCHAR(80) NOT NULL,            -- 'Meera and Arjun, wedding'
  status       VARCHAR(8) NOT NULL DEFAULT 'open'
);

CREATE TABLE block_nights (
  block_id BIGINT NOT NULL,
  night    DATE NOT NULL,
  rooms    INT NOT NULL,                        -- kept, and already in nights.booked
  used     INT NOT NULL DEFAULT 0,
  PRIMARY KEY (block_id, night),
  FOREIGN KEY (block_id) REFERENCES blocks(id)
);

CREATE TABLE bookings (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id      BIGINT NOT NULL,
  room_type_id BIGINT NOT NULL,
  block_id     BIGINT,                          -- NULL for everyone else
  rooms        INT NOT NULL,
  status       VARCHAR(10) NOT NULL DEFAULT 'held',
  hold_exp     DATETIME(3) NOT NULL,
  KEY (status, hold_exp)
);

CREATE TABLE booking_nights (                   -- what each night cost her
  booking_id BIGINT NOT NULL,
  night      DATE NOT NULL,
  price      BIGINT NOT NULL,
  PRIMARY KEY (booking_id, night),
  FOREIGN KEY (booking_id) REFERENCES bookings(id)
);
```

### The code that keeps the promise

`tx` runs everything in one transaction, and undoes it all on an error. If a deadlock (1213) comes back, try again. I tested this code with crowds, races, repeats and a server that stops after each step.

```js
const RANGE = 'night >= ? AND night < ?';      // the last morning isn't a night

// b: { userId, typeId, from, to, count, rooms, seenTotal, blockId }
async function hold(b) {
  await endOld(b.typeId);                      // so nobody waits for the job
  return tx(async (c) => {
    if (b.blockId) {                           // a block that's over can't be used
      const [[k]] = await c.query(
        'SELECT status FROM blocks WHERE id = ? FOR SHARE', [b.blockId]);
      if (k?.status !== 'open') return { code: 409, error: 'block_over' };
    }
    const [nights] = await c.query(            // all of them, in date order
      `SELECT * FROM nights WHERE room_type_id = ? AND ${RANGE}
       ORDER BY night FOR UPDATE`, [b.typeId, b.from, b.to]);
    if (!b.count || nights.length !== b.count) return { code: 404 };
    let full = nights.filter((n) => n.booked + b.rooms > n.sell_limit);
    if (b.blockId) {
      const [kept] = await c.query(
        `SELECT * FROM block_nights WHERE block_id = ? AND ${RANGE}
         ORDER BY night FOR UPDATE`, [b.blockId, b.from, b.to]);
      if (kept.length !== b.count) return { code: 404 };
      full = kept.filter((n) => n.used + b.rooms > n.rooms);
    }
    if (full.length) return { code: 409, error: 'full', night: full[0].night };
    const total = nights.reduce((sum, n) => sum + n.price * b.rooms, 0);
    if (total !== b.seenTotal) return { code: 409, error: 'price_changed', total };
    await take(c, b, b.rooms);
    const [r] = await c.query(
      `INSERT INTO bookings (user_id, room_type_id, block_id, rooms, hold_exp)
       VALUES (?, ?, ?, ?, NOW(3) + INTERVAL 15 MINUTE)`,
      [b.userId, b.typeId, b.blockId ?? null, b.rooms]);
    await c.query('INSERT INTO booking_nights (booking_id, night, price) VALUES ?',
      [nights.map((n) => [r.insertId, n.night, n.price])]);
    return { code: 201, id: r.insertId };
  });
}

async function take(c, b, rooms) {             // rooms can be minus, to give back
  await c.query(b.blockId
    ? `UPDATE block_nights SET used = used + ? WHERE block_id = ? AND ${RANGE}`
    : `UPDATE nights SET booked = booked + ? WHERE room_type_id = ? AND ${RANGE}`,
  [rooms, b.blockId || b.typeId, b.from, b.to]);
}

async function giveBack(id, from, to) {        // 'held' to 'expired', and so on
  return tx(async (c) => {
    const [[k]] = await c.query(               // the block first, as in hold()
      `SELECT id, status FROM blocks
       WHERE id = (SELECT block_id FROM bookings WHERE id = ?) FOR SHARE`, [id]);
    const [r] = await c.query(
      `UPDATE bookings SET status = ? WHERE id = ? AND status = ?
       AND (? <> 'expired' OR hold_exp < NOW(3))`, [to, id, from, to]);
    if (r.affectedRows === 0) return false;    // someone else did it: don't add twice
    const [[b]] = await c.query(
      `SELECT b.room_type_id AS typeId, b.rooms, MIN(n.night) AS \`from\`,
              MAX(n.night) + INTERVAL 1 DAY AS \`to\`
       FROM bookings b JOIN booking_nights n ON n.booking_id = b.id
       WHERE b.id = ? GROUP BY b.id`, [id]);
    await take(c, { ...b, blockId: k?.status === 'open' ? k.id : null }, -b.rooms);
    return true;
  });
}

async function endOld(typeId) {
  const [old] = await db.query(
    `SELECT id FROM bookings
     WHERE status = 'held' AND hold_exp < NOW(3) AND room_type_id = ?`, [typeId]);
  for (const { id } of old) await giveBack(id, 'held', 'expired');
}

async function endBlock(blockId) {             // unused rooms go back on sale, once
  return tx(async (c) => {
    const [r] = await c.query(
      "UPDATE blocks SET status = 'ended' WHERE id = ? AND status = 'open'",
      [blockId]);
    if (r.affectedRows === 0) return false;
    await c.query(
      `UPDATE nights n JOIN blocks k ON k.room_type_id = n.room_type_id
       JOIN block_nights x ON x.block_id = k.id AND x.night = n.night
       SET n.booked = n.booked - (x.rooms - x.used) WHERE k.id = ?`, [blockId]);
    return true;
  });
}
```
