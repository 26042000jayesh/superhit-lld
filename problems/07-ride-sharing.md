---
id: M7
title: Ride sharing
hard: One driver, one trip, and offers that expire
asks: Design a ride app. A rider asks for a ride, a nearby driver accepts, and drives them there.
---

## Clarify

### 1: Two people, two phones

> Design a ride app. A rider asks for a ride, a nearby driver accepts, and drives them there.
> *Testing: Do I start with the map?*

Everyone starts with the map. I know maps are hard, and I also know that he said LLD. =="Do you want me to design how we find drivers on a map, or what happens once we've found a few?"==

> The second. Assume you can get a list of nearby drivers.
> *Testing: Did I save my 45 minutes?*

One question, and a whole field is gone. I write "map: given" under OUT.

### 3: What's in, and what's out

=="Do we ask one driver at a time, or several? How long may he think? And is the price fixed before the ride?"==

> Several is fine. 15 seconds. And yes, she sees a price, and it's fixed.
> *Testing: Do I find the times and the promises?*

I write "15 s" and "price fixed". Payment and ratings stay out.

=="How many drivers?"== 10,000 in the city, and each phone sends its place every four seconds. I write it in red. I don't know yet where it will hurt.

### 5: One promise, in a box

I think of two bad evenings. Two cars come for one woman. Or one driver has two women waiting in two places.

=="A ride has at most one driver, and a driver has at most one trip. And she pays the price she saw."==

**Moving on:** No map, a short offer, and a promise that looks both ways.

**Rule:** Ask which part he wants. It can save you half the interview.

## Entities

### 7: The offer is a thing

`riders`, `drivers`, `trips`. A trip has a rider and a driver. It looks finished.

Then I play it through. She asks. Three drivers' phones ring. One says no, one doesn't look, one says yes. =="Where do I write that? There's something between a ride and a driver that lives for 15 seconds: an *offer*."==

Later someone will ask, "why did I get no rides today?" The offers can answer that.

### 10: The road of a ride

I draw it: searching → matched → done. And `cancelled`, from the first two. It's a [State machine](../patterns/03-state-machine.md).

> Where's the driver's place on the map?
> *Testing: Will I put everything into one table?*

I start to write `lat, lng` into `drivers`, and stop. =="It changes every four seconds, and nobody will ever ask where he was last Tuesday at 3. It's not like the rest of this board. I'll keep it apart, and come back to it."== I draw it outside, with a question mark.

**Moving on:** A ride, a driver, an offer between them. And one thing with a question mark.

**Rule:** Play the story with real people. Whatever you can't write down is a missing box.

## Endpoints

### 13: From two sides

The rider: `POST /quotes` gives a price, `POST /rides` uses it, `GET /rides/:id` shows where we are, `DELETE` cancels.

The driver: `POST /offers/:id/accept`. That's the important one, so I write all of its answers.

- `201` it's yours, here's the trip
- `409` somebody was faster
- `410` too late, your 15 seconds are over

> Why two different ones? He didn't get it, either way.
> *Testing: Do I think about the person who reads it?*

=="After 'too late', he'll look at his phone more often. After 'taken', he knows he was quick enough, and unlucky. If I give him one message, he'll think that the app is broken."==

### 16: The price she saw

She sees ₹180. Two minutes later it rains, and the price is ₹260.

=="The quote is saved with its price and an end time, say five minutes. The ride copies the price from the quote. From then on, nobody calculates it again."== It's a [Snapshot](../patterns/04-snapshot.md), taken *before* the ride.

**Moving on:** Each side has its calls, and the loser knows why he lost.

**Rule:** Different reasons for "no" need different answers, if people would act differently.

## Tables

### 20: Is he free?

`trips` has the ride, the driver, the status and the fare. `offers` has the ride, the driver and when it expires.

To accept: is the ride still searching? Is the driver free? Then I insert the trip.

> Two drivers accept at the same moment.
> *Testing: Which of the two halves of my promise breaks?*

### 22: One statement, one rule

=="Both see 'searching', and both insert. So asking and taking must be *one* step: update the ride to matched, *where it's still searching*. One of them changes a row. The other changes 0, and gets 409."==

That's the first half. For the second, I want the database to guard it. =="A unique rule: one *active* trip for each driver."== `active` is 1, and becomes `NULL` when the trip ends, so his old trips don't get in the way. That's [Unique rule decides](../patterns/06-unique-rule-decides.md).

I ran both. 20 drivers accepted one ride, and there was one trip. One driver accepted two rides at once, 100 times. He always got one, and the other ride went on searching.

**My mistake:** I asked first and wrote later, although I had promised myself not to.

### 26: His phone is ringing

> Two rides want the same driver. Does his phone ring twice?
> *Testing: Is a ringing phone also something you can hold?*

I hadn't thought of that. =="An offer *holds* him for 15 seconds."== My first idea is a unique rule: one open offer for each driver.

But who closes an offer that he never looks at? Nobody. It would stay open, and he'd never get a ride again. =="So I use an end time on his own row, `offered_until`. Once it's past, he's free, and no job has to do anything."== That's [Hold and expire](../patterns/07-hold-and-expire.md).

20 rides tried to ring one driver at once. His phone rang once.

**My mistake:** I nearly used a rule that needs somebody to clean up.

**Moving on:** One update for the ride, one unique rule for the driver, and an end time for the ringing.

**Rule:** A promise with two sides needs two guards.

## Failures

### 30: Too late, or just in time?

> He taps Accept in second 15.
> *Testing: Whose clock is right?*

=="Mine. His phone shows the countdown, but I check `expires_at` with the database's clock, when his tap arrives."== He gets `410`, even if his phone still showed one second. I give the phone 14 seconds, so that this happens less often.

### 32: She cancels as he accepts

I draw two lines. She wants searching → cancelled. He wants searching → matched.

=="Both updates have a condition, so the first one wins. If she's first, he gets 409. If he's first, she cancels a ride that already has a driver, and that's allowed too: his trip ends, and he's free."==

I raced them 200 times, and looked for one thing: a driver stuck on a trip with nobody in it. There was none.

### 34: Twice, and halfway

- **He taps Accept ten times:** the offer remembers its answer, so he gets the same trip again
- **It stops halfway:** the ride, the trip and the offer change in one transaction. I cut it after each step, and the ride was still searching
- **A deadlock:** cancelling and accepting touch the same rows in different order. It can happen, so I try again

### 36: Nobody says yes

> All five drivers say no.
> *Testing: Does a ride end by itself?*

=="Then we ask the next five, a bit further away. After three minutes, I stop, and tell her."== Who does that? Not her phone, which may be off. =="A job that looks for rides that have been searching for too long. If I'm honest, I'd forgotten it until you asked."==

### 38: The dots on the map

There's my red number. 10,000 phones, every four seconds. =="That's 2,500 writes a second, and nobody needs yesterday's."==

> Can MySQL do that?
> *Testing: Do I guess, or do I know?*

=="It can. I measured more than 7,000 a second on a small machine. But it would spend its day on something that's worthless after four seconds. So it lives in memory. If the server restarts, all the places are back within four seconds, because every phone sends its own."==

The question mark on the board is gone.

**Moving on:** Late, together, twice, halfway, silence and too many.

**Rule:** Ask how long a fact is worth something. If it's seconds, don't put it next to the promises.

## Tradeoffs

### 40: What's weak here?

=="Asking five drivers at once is quick for her, but four of them reach for the phone for nothing. Asking one at a time is kind to them, and slow for her."== I'd start with the nearest one alone for a few seconds, and then ask more. =="The tables don't change for that. It's only when I create the offers."==

### 42: Two riders, one car

> Shared rides. Two riders going the same way share a car, and each pays less.
> *Testing: Does the design bend, or does it break?*

I wipe the bottom. What **stays**: =="The offer, the price that's fixed before, and one active trip for each driver."==

The quick fix: `rider2_id` on the trip.

> The first rider gets out. The second goes on. What's the trip's status?
> *Testing: How many things did I squeeze into one row?*

### 43: Her journey isn't his

Done? Not done? =="Both. It's done for her, and not for him. So I have two journeys in one row."==

=="The *trip* is the car's journey: one driver, some seats, and it ends when the car is empty. The *ride* is a person's journey: her fare, her status, her stops. One trip has many rides."==

The unique rule stays on the trip. The states and the fare go with the ride. And a second rider gets in only if there's a seat: `seats_left - 1 WHERE seats_left > 0`. Ten riders tried for two seats, and two got in. For a normal ride, one trip has one ride, and nothing else changes.

### 44: The last one out

> The last rider to get out ends the trip. What if two get out at the same corner?
> *Testing: Do I trust my lock too much?*

I lock the trip, count who's still inside, and end it if it's zero. I was sure of it. In my test, the trip never ended.

=="The second one waited for the lock, and then counted. But her transaction had already taken its picture of the table, before she waited. In that picture, the first was still in the car."== The count must read what's there *now*, so it's `FOR SHARE`.

**My mistake:** I had the lock, and still counted in an old picture.

### 45: Thirty seconds to finish

=="The promise has two sides. A ride gets one driver, because one update decides. A driver gets one trip, because a unique rule decides. An offer rings for 15 seconds and ends by itself. A trip is the car's, and a ride is the person's. What I pay for that is one more table, and a job that looks after rides nobody wants."==

**Moving on:** With more time, I'd do the shared price: what if the second rider never comes? She saw ₹120, so it stays ₹120.

**Rule:** If a status is true for one person and false for another, it's two things in one row.

## After

### The framework, filled in

| Step | I asked myself | My answer here |
|---|---|---|
| Clarify | What must never go wrong? | Two cars for one rider, or two rides for one driver |
| Entities | What are the things, and how many of each? | A ride, a driver, and the offer between them |
| Endpoints | Who calls it, and what does the loser get? | `409` taken, `410` too late. The price comes from a quote |
| Tables | Which rule keeps the promise? | `WHERE status = 'searching'`, and `UNIQUE (driver_id, active)` |
| Failures | What if it's two at once, twice, halfway or late? | The first update wins, the offer remembers, my clock decides |
| Tradeoffs | What does it cost, and what if one thing changes? | A job for lost rides. Sharing: the trip and the ride are two things |

### What I'd take to the next problem

- **Two sides, two guards.** Check your promise from each person's side
- **What holds without a job?** An end time. Prefer it to a flag that someone must clear
- **How long is a fact worth something?** Seconds: memory. Years: a table
- **After a lock, count with `FOR SHARE`,** or read nothing before it

### Where the patterns were

| On the board | Pattern |
|---|---|
| The road of a ride | [State machine](../patterns/03-state-machine.md) |
| `fare`, copied from the quote | [Snapshot](../patterns/04-snapshot.md) |
| `UNIQUE (driver_id, active)` | [Unique rule decides](../patterns/06-unique-rule-decides.md) |
| `expires_at` and `offered_until` | [Hold and expire](../patterns/07-hold-and-expire.md) |

### Try these with the same six questions

No answers here. Take one, a blank page and a pen.

1. A plumber app: you describe the problem, three plumbers can offer a price, and you choose one
2. Blood donors: a hospital needs two units in an hour, and calls people nearby

### The finished tables

`riders` and `quotes` are left out. A ride's stops too, because this part doesn't decide anything with them.

```sql
CREATE TABLE drivers (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(80) NOT NULL,
  on_duty       TINYINT NOT NULL DEFAULT 1,
  offered_until DATETIME(3)                     -- his phone is ringing until then
);

CREATE TABLE trips (                            -- the car's journey
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  driver_id  BIGINT NOT NULL,
  active     TINYINT DEFAULT 1,                 -- NULL once it's over
  shared     TINYINT NOT NULL,
  seats_left INT NOT NULL,
  UNIQUE KEY one_trip (driver_id, active),
  FOREIGN KEY (driver_id) REFERENCES drivers(id)
);

CREATE TABLE rides (                            -- one rider's journey
  id       BIGINT AUTO_INCREMENT PRIMARY KEY,
  rider_id BIGINT NOT NULL,
  trip_id  BIGINT,                              -- NULL while we search
  status   VARCHAR(10) NOT NULL DEFAULT 'searching',
  shared   TINYINT NOT NULL DEFAULT 0,
  seats    INT NOT NULL DEFAULT 1,
  fare     BIGINT NOT NULL,                     -- the promise, in paise
  active   TINYINT DEFAULT 1,
  UNIQUE KEY one_ride (rider_id, active),
  FOREIGN KEY (trip_id) REFERENCES trips(id)
);

CREATE TABLE offers (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  ride_id    BIGINT NOT NULL,
  driver_id  BIGINT NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  answer     VARCHAR(8),                        -- yes, no, or never came
  FOREIGN KEY (ride_id) REFERENCES rides(id)
);
```

### The code that keeps the promise

`tx` runs everything in one transaction, and undoes it all on an error. If a deadlock (1213) comes back, try again. I tested this code with crowds, races, repeats and a server that stops after each step.

```js
const SEATS = 3;

async function offer(rideId, driverId) {       // his phone rings for 15 seconds
  return tx(async (c) => {
    const [r] = await c.query(
      `UPDATE drivers SET offered_until = NOW(3) + INTERVAL 15 SECOND
       WHERE id = ? AND on_duty = 1
         AND (offered_until IS NULL OR offered_until < NOW(3))
         AND NOT EXISTS (SELECT 1 FROM trips
                         WHERE driver_id = drivers.id AND active = 1)`, [driverId]);
    if (r.affectedRows === 0) return null;     // busy: ask the next driver
    const [o] = await c.query(
      `INSERT INTO offers (ride_id, driver_id, expires_at)
       VALUES (?, ?, NOW(3) + INTERVAL 15 SECOND)`, [rideId, driverId]);
    return o.insertId;
  });
}

async function accept(offerId, driverId) {
  try {
    return await tx(async (c) => {
      const [[o]] = await c.query(
        `SELECT o.*, o.expires_at > NOW(3) AS fresh FROM offers o
         WHERE id = ? AND driver_id = ? FOR UPDATE`, [offerId, driverId]);
      if (!o) return { code: 404 };
      if (o.answer === 'yes') return { code: 200 };           // tapped twice
      if (!o.fresh) return { code: 410, error: 'too_late' };
      const [r] = await c.query(               // still searching? Then it's his
        `UPDATE rides SET status = 'matched'
         WHERE id = ? AND status = 'searching'`, [o.ride_id]);
      if (r.affectedRows === 0) return { code: 409, error: 'taken' };
      const [t] = await c.query(
        `INSERT INTO trips (driver_id, shared, seats_left)
         SELECT ?, shared, ? - seats FROM rides WHERE id = ?`,
        [driverId, SEATS, o.ride_id]);
      await c.query('UPDATE rides SET trip_id = ? WHERE id = ?',
        [t.insertId, o.ride_id]);
      await c.query("UPDATE offers SET answer = 'yes' WHERE id = ?", [offerId]);
      return { code: 201, tripId: t.insertId };
    });
  } catch (err) {                              // everything above is undone
    if (err.code === 'ER_DUP_ENTRY') return { code: 409, error: 'on_a_trip' };
    throw err;
  }
}

async function joinTrip(rideId, tripId) {      // a second rider, in the same car
  return tx(async (c) => {
    const [[r]] = await c.query(
      `SELECT * FROM rides
       WHERE id = ? AND status = 'searching' AND shared = 1 FOR UPDATE`, [rideId]);
    if (!r) return false;
    const [t] = await c.query(
      `UPDATE trips SET seats_left = seats_left - ?
       WHERE id = ? AND active = 1 AND shared = 1 AND seats_left >= ?`,
      [r.seats, tripId, r.seats]);
    if (t.affectedRows === 0) return false;
    await c.query("UPDATE rides SET status = 'matched', trip_id = ? WHERE id = ?",
      [tripId, rideId]);
    return true;
  });
}

async function endRide(rideId, to) {           // 'done' or 'cancelled'
  return tx(async (c) => {
    const [[t]] = await c.query(               // the trip first, always
      `SELECT id FROM trips
       WHERE id = (SELECT trip_id FROM rides WHERE id = ?) FOR UPDATE`, [rideId]);
    const [[r]] = await c.query(
      'SELECT * FROM rides WHERE id = ? AND active = 1 FOR UPDATE', [rideId]);
    if (!r) return false;
    if (r.trip_id && !t) throw new Error('matched just now: try again');
    await c.query('UPDATE rides SET status = ?, active = NULL WHERE id = ?',
      [to, rideId]);
    if (!t) return true;
    const [[{ n }]] = await c.query(           // FOR SHARE: count what's there *now*
      'SELECT COUNT(*) AS n FROM rides WHERE trip_id = ? AND active = 1 FOR SHARE',
      [t.id]);
    await c.query(                             // the last one out ends the trip
      `UPDATE trips SET seats_left = seats_left + ?, active = IF(? = 0, NULL, 1)
       WHERE id = ?`, [r.seats, n, t.id]);
    return true;
  });
}
```
