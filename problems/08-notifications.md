---
id: M8
title: Notifications
hard: No doubles, long lists, and the red number
asks: Design notifications for a shopping app. People see a list with a red number, and also get a push or an SMS.
---

## Clarify

### 1: Which one do you mean?

> Design notifications for a shopping app. People see a list with a red number, and also get a push or an SMS.
> *Testing: Do I see that there are two things here?*

"Notification" is one word for two things. There's the list inside the app, which stays. And there's the push or SMS, which goes out and is gone. =="Do I design both?"==

> Both. An order ships: it's in the list, and her phone buzzes.
> *Testing: Did I separate them before I started?*

I draw a line down the middle of the board: *the list* and *the sending*.

### 3: What's in, and what's out

=="Who tells us that something happened? And how long does the list go back?"==

> Other teams send us events: orders, payments, returns. Keep the list for a year.
> *Testing: Do I ask where my input comes from?*

Events from other teams. I've learned what that means: they can come twice, late, or in a crowd.

=="And how often do people look?"== Every time the app opens, it asks for the red number. That's about 100 looks for each new one. I write it in red.

### 5: One promise, in a box

=="Each event reaches a person once. It's never lost, and never doubled in her list."==

> And the push?
> *Testing: Do I promise something that I can't keep?*

I think about it. I hand it to another company, and I may not hear back. =="For the push I can promise 'at least once'. For the list, 'exactly once', because the list is mine."== He likes that I made two promises.

**Moving on:** Two halves, a flood of looks, and an honest promise for each half.

**Rule:** Promise only what your own table can keep. Say something weaker about the rest.

## Entities

### 7: One event, several rows

An order ships. I draw `events`, `notifications` and `users`.

Then I follow it. It gives Asha one line in her list. And it goes out in two ways: a push and an SMS. The push works, and the SMS fails.

=="So 'sent' can't be a column on the notification. There's a thing for each way out."== I draw `deliveries`, on the right half of the board.

### 10: The red number

> And the red number? Is that a table?
> *Testing: Do I count, or do I keep a count?*

=="It's only a count of what she hasn't read. For now, I don't draw it. But a hundred looks for each new one makes me think that I'll come back."==

**Moving on:** A notification for the list, deliveries for sending, and a number that I'll have to earn.

**Rule:** If one part can fail while another works, they need separate rows.

## Endpoints

### 13: What the app needs

`GET /notifications` gives the list. `GET /notifications/unread` gives the red number. `POST /notifications/:id/read`, and one more to mark all as read.

For the list, I write `?page=2`.

> She's scrolling. Three new ones arrive.
> *Testing: Do I know what happens to page 2?*

=="Everything moves down by three, and she sees three old ones again. So I don't count pages. I give her a bookmark: the time and the id of the last one she saw."== That's [Cursor pages](../patterns/11-cursor-pages.md).

### 16: "Mark all as read"

> She taps "all read". At that moment, a new one arrives.
> *Testing: What does "all" mean?*

=="She means all that she can *see*. If I also mark the new one, she'll never notice it."== So the app sends the ids that are on her screen.

And the other door, for the teams: `POST /events`, with a key for each event, such as `order-88-shipped`. =="The *sender* makes that name. It's the same name each time they try."==

**Moving on:** A bookmark for the list, a clear meaning of "all", and a name for each event.

**Rule:** Ask what the person *means*. "All" is what she has seen.

## Tables

### 20: The simple version

`notifications` has a user, a text, `is_read` and a time. The red number is `COUNT(*)` of what's unread. When an event comes, I insert a row, and call the push company.

> Orders sends the same event again, because my answer got lost.
> *Testing: Which rule keeps "once"?*

### 22: Once

=="A unique rule on the person and the event's name. The second insert fails, and I answer: thanks, I have it."== An [Idempotency key](../patterns/09-idempotency-key.md), made by the sender. The same event ten times at once made one row.

Then I look at "call the push company". =="That's inside my transaction, and it's somebody else's server."== I cross it out. I save rows in `deliveries` instead, together with the notification, and a worker sends them. It's an [Outbox](../patterns/10-outbox.md) with a different name.

**My mistake:** I called another company in the middle of my own work. Again.

### 25: Earning the red number

> Someone has a lakh of notifications. How long does your count take?
> *Testing: Do I know when a simple thing stops being cheap?*

=="It took about 80 ms in my test, on every opening of the app. Reading one saved number took 0.1."== So it's worth it now: a [Read copy](../patterns/12-read-copy.md). One row for each person, `inboxes`, with `unread`.

A copy can be wrong, so I'm careful: it changes in the same transaction as the notification, never on its own.

### 28: Two indexes

- The list: `(user_id, created_at, id)`, which is also the bookmark
- The worker: `(status, next_try)`

And I give each delivery one more column: `useless_after`. I'll need that when things go wrong.

**Moving on:** Once by a rule, sent by a worker, and a number that's kept.

**Rule:** Count it, until counting hurts. Then keep the count in the same transaction.

## Failures

### 31: She taps twice

> She taps the same notification ten times.
> *Testing: Does my number go below zero?*

My code says: set it to read, and take one from `unread`. I hear it as I say it.

=="Ten taps would take away ten. So I first set it to read, *where it's still unread*, and take away only the rows that changed: one, and then nine times zero."==

I ran 40 readings and 40 new ones at once. At the end, the number and the real count were the same.

### 33: Whose turn is it?

> Those two both change `inboxes`. Can they block each other?
> *Testing: Do I think about the order of locks?*

=="A new one touches her inbox and then her list. If reading did it the other way round, they could wait for each other. So everybody takes the inbox first."== It's a small rule, and I write it next to the table. In that test there wasn't one deadlock.

### 35: The SMS company is down

> For three hours. Then it's back.
> *Testing: What do I do with three hours of messages?*

The worker tries again, and waits longer each time. After three hours, everything goes out.

> Including the code for logging in, from two o'clock?
> *Testing: Is late always better than never?*

=="No. An old code is useless, and it's confusing. That's what `useless_after` is for: five minutes for a code, some days for a bill."== I tested it: the code was dropped, and the bill was sent.

### 38: Five workers

> The worker is too slow. You start five.
> *Testing: Do I hold a lock while I wait for others?*

My worker takes ten rows with `SKIP LOCKED`, sends them, and marks them, all in one transaction. When I ran five of them, two got into a deadlock *after* sending. Everything was undone, so those messages would go out again.

=="I was holding locks while I waited for another company. So now there are three short steps. Take ten, and write 'mine for one minute'. Let go. Then send, and mark each one."== If a worker dies, its minute runs out, and another takes over.

200 messages with five workers: each was sent once. And if one does go out twice, the push has the notification's id, so the phone can hide the second.

**My mistake:** I held locks while I waited for somebody else's server.

**Moving on:** Twice, together, late, and too slow. All tested.

**Rule:** Take the work, let go of the lock, and only then call the outside.

## Tradeoffs

### 40: What does it cost?

=="The red number is a second truth. If someone deletes a row by hand, it's wrong until I count again. So a job counts a few thousand people every night."==

=="And each new notification waits for her inbox's row. That's one person's row, so nobody else notices."== About 3,000 a second went in on my small machine.

### 42: To everyone

> Marketing wants to tell all 50 lakh users about the Holi sale.
> *Testing: Does the design bend, or does it break?*

I wipe the bottom. What **stays**: =="The list, the bookmark, the red number, and the sending."==

The quick fix is easy: 50 lakh rows, one for each person. I do the sum. A lakh of rows took about a second. =="So it's a minute. It works."==

> They do it every day. And three in four of those users never open the app.
> *Testing: Am I happy only because it's fast enough?*

### 44: One message, many readers

=="18 crore rows in a year... no, 180 crore. For messages that nobody reads."== I correct myself aloud, and he waits.

=="It's the same text for everyone. So it's *one* thing, an announcement, and it has no box yet."== One row. When she opens her list, I read her own notifications and the announcements, and merge them by time.

And her red number? =="I remember the last announcement she has seen. The number is her own unread ones, plus the announcements after that."== One small number for each person, instead of a row for each message.

The bookmark needs one more part, because now the list comes from two tables: the time, *which* table, and the id. I tested it with 90 of her own and 4 announcements, many at the very same moment, while a new one arrived. Each came exactly once.

For pushes, I still need a row for each phone. =="But only for those who want them, and those rows can be deleted after a week."==

**My mistake:** I copied one fact 50 lakh times, only because the table was already there.

### 45: Thirty seconds to finish

=="The promise is: once in the list, and at least once on the phone. A unique name for each event keeps the first, and a worker that tries again keeps the second. The red number is a copy, changed together with the list. What's the same for everyone is stored once, and merged when someone looks. What I pay for that is a slightly harder list."==

**Moving on:** With more time, I'd do settings: who wants an SMS, and never at night.

**Rule:** The same fact for everyone is one row. Merge it when they look.

## After

### The framework, filled in

| Step | I asked myself | My answer here |
|---|---|---|
| Clarify | What must never go wrong? | An event that's lost, or twice in the list |
| Entities | What are the things, and how many of each? | One notification, and one delivery for each way out |
| Endpoints | Who calls it, and what does the loser get? | A bookmark. "All" means what she can see |
| Tables | Which rule keeps the promise? | `UNIQUE (user_id, event_key)` |
| Failures | What if it's two at once, twice, halfway or late? | Count only changed rows, inbox first, `useless_after`, short locks |
| Tradeoffs | What does it cost, and what if one thing changes? | A kept number. To everyone: one announcement, merged |

### What I'd take to the next problem

- **One word, two things?** Split them before you draw
- **Is late better than never?** Ask it for each message
- **Take, let go, then call.** No lock while you wait for others
- **Written for each, or merged when read?** It depends on how many will look

### Where the patterns were

| On the board | Pattern |
|---|---|
| `event_key`, named by the sender | [Idempotency key](../patterns/09-idempotency-key.md) |
| `deliveries` and its worker | [Outbox](../patterns/10-outbox.md) |
| The list, with its bookmark | [Cursor pages](../patterns/11-cursor-pages.md) |
| `unread` in `inboxes` | [Read copy](../patterns/12-read-copy.md) |

### Try these with the same six questions

No answers here. Take one, a blank page and a pen.

1. A school app: the head teacher writes to all parents, and must see who has read it
2. Reminders: "take your medicine at 8", for a lakh of people, all at 8

### The finished tables

`users` is left out, and so is who wants which kind of message.

```sql
CREATE TABLE inboxes (                          -- one row for each person
  user_id           BIGINT PRIMARY KEY,
  unread            INT NOT NULL DEFAULT 0,     -- a copy, only of her own
  seen_announcement BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE notifications (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT NOT NULL,
  event_key  VARCHAR(80) NOT NULL,              -- 'order-88-shipped'
  body       JSON NOT NULL,
  read_at    DATETIME(3),
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY once (user_id, event_key),
  KEY feed (user_id, created_at, id)
);

CREATE TABLE deliveries (                       -- push and SMS, sent by a worker
  id              BIGINT AUTO_INCREMENT PRIMARY KEY,
  notification_id BIGINT NOT NULL,
  channel         VARCHAR(8) NOT NULL,          -- push, sms
  status          VARCHAR(8) NOT NULL DEFAULT 'todo',   -- todo, sent, late, failed
  tries           INT NOT NULL DEFAULT 0,
  next_try        DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  useless_after   DATETIME(3) NOT NULL,
  KEY (status, next_try),
  FOREIGN KEY (notification_id) REFERENCES notifications(id)
);

CREATE TABLE announcements (                    -- one row, for everyone
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  body       JSON NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  KEY (created_at, id)
);
```

### The code that keeps the promise

`tx` runs everything in one transaction, and undoes it all on an error. If a deadlock (1213) comes back, try again. I tested this code with crowds, races, repeats and a server that stops after each step.

```js
// n: { userId, eventKey, body, channels, minutes }
async function notify(n) {
  try {
    return await tx(async (c) => {
      await c.query(                           // her inbox first, in every function
        `INSERT INTO inboxes (user_id, unread) VALUES (?, 1)
         ON DUPLICATE KEY UPDATE unread = unread + 1`, [n.userId]);
      const [r] = await c.query(
        'INSERT INTO notifications (user_id, event_key, body) VALUES (?, ?, ?)',
        [n.userId, n.eventKey, JSON.stringify(n.body)]);
      for (const channel of n.channels) {
        await c.query(
          `INSERT INTO deliveries (notification_id, channel, useless_after)
           VALUES (?, ?, NOW(3) + INTERVAL ? MINUTE)`,
          [r.insertId, channel, n.minutes]);
      }
      return 'new';
    });
  } catch (err) {                              // the count is undone too
    if (err.code === 'ER_DUP_ENTRY') return 'repeat';
    throw err;
  }
}

async function read(userId, ids) {             // one, or all that she can see
  return tx(async (c) => {
    await c.query(
      'SELECT unread FROM inboxes WHERE user_id = ? FOR UPDATE', [userId]);
    const [r] = await c.query(
      `UPDATE notifications SET read_at = NOW(3)
       WHERE user_id = ? AND id IN (?) AND read_at IS NULL`, [userId, ids]);
    await c.query('UPDATE inboxes SET unread = unread - ? WHERE user_id = ?',
      [r.affectedRows, userId]);               // only those that really changed
    return r.affectedRows;
  });
}

async function badge(userId) {                 // the red number
  const [[r]] = await db.query(
    `SELECT unread + (SELECT COUNT(*) FROM announcements WHERE id > seen_announcement)
       AS n FROM inboxes WHERE user_id = ?`, [userId]);
  return r?.n ?? 0;
}

async function list(userId, cursor, size = 20) {   // connect with dateStrings: true
  const [at, src, id] = cursor || ['9999-12-31', 'z', 0];
  const part = async (name, table, who, args) => {
    // at the very same moment: which ids are still to come?
    const under = name < src ? Number.MAX_SAFE_INTEGER : name === src ? id : 0;
    const [rows] = await db.query(
      `SELECT '${name}' AS src, id, body, created_at FROM ${table}
       WHERE ${who} created_at <= ? AND (created_at < ? OR id < ?)
       ORDER BY created_at DESC, id DESC LIMIT ?`,
      [...args, at, at, under, size + 1]);
    return rows;
  };
  const key = (r) => r.created_at + r.src + String(r.id).padStart(16, '0');
  const all = [
    ...await part('n', 'notifications', 'user_id = ? AND', [userId]),
    ...await part('a', 'announcements', '', []),
  ].sort((x, y) => (key(x) < key(y) ? 1 : -1));
  const page = all.slice(0, size), end = page.at(-1);
  return { page, next: all.length > size ? [end.created_at, end.src, end.id] : null };
}

async function deliver() {                     // a worker calls this again and again
  const rows = await tx(async (c) => {         // take ten, and let go at once
    const [d] = await c.query(
      `SELECT d.*, d.useless_after < NOW(3) AS late FROM deliveries d
       WHERE status = 'todo' AND next_try <= NOW(3)
       ORDER BY next_try LIMIT 10 FOR UPDATE SKIP LOCKED`);
    if (d.length) {
      await c.query(                           // mine for a minute, then it's back
        `UPDATE deliveries
         SET tries = tries + 1, next_try = NOW(3) + INTERVAL 1 MINUTE
         WHERE id IN (?)`, [d.map((x) => x.id)]);
    }
    return d;
  });
  for (const d of rows) {                      // no lock is held while we send
    let status = 'late';
    if (!d.late) {                             // the id lets the sender skip repeats
      status = await send(d.channel, d.notification_id)
        .then(() => 'sent', () => (d.tries >= 9 ? 'failed' : 'todo'));
    }
    await db.query(
      `UPDATE deliveries
       SET status = ?, next_try = NOW(3) + INTERVAL POW(2, tries) SECOND
       WHERE id = ?`, [status, d.id]);
  }
  return rows.length;
}
```
