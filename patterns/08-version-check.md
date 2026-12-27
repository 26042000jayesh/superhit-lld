---
type: pattern
id: P8
title: Version check
hear: Two people may edit the same record
topics: [11]
date: 2026-12-27
---

# P8. Version check

## The clue: Listen for "edit"

> "==Both== managers can ==edit the same== product page."

Lakshmi opens the page to change the price. Joseph opens it to fix the name. **Edit** means each of them reads first, thinks for a few minutes, and then saves. **Both** means that somebody's save will be based on an old page.

It's different from two people *taking* a thing. Here both are allowed to win. The danger is that one wipes out the other's work, and nobody is told.

<!-- shapes -->
| Where | Who edits | What could vanish |
|---|---|---|
| Product page | Two managers | Lakshmi's new price |
| Patient's file | A doctor and a nurse | An allergy that was just added |
| Shared document | Two authors | A paragraph |
| Roster | Two supervisors | A changed shift |
| Settings screen | You, on phone and laptop | The switch you turned off |
| Looks the same, but isn't | 50 people add 1 to a counter | Nothing to read first. Use one statement: `n = n + 1` |

**Rule:** If people read, think and then save, each save must say what it was based on.

## The switch: Five people, one form

Five people open one product form. Each changes a different field and presses Save.

<!-- switch -->
| Switch | Edits lost | What happened |
|---|---|---|
| Without | 4 | edits lost of 5. Each save wrote back the whole old form, and nobody was told |
| With a version | 0 | edits lost. One saves, and four hear "this page has changed" |

All five were told "Saved". That's the worst part. Now look at the usual fixes:

| They try | Edits lost | Why |
|---|---|---|
| `updated_at` as the version | 4 of 5, in almost every run | A `DATETIME` counts whole seconds. Five saves in one second all look unchanged |
| `SELECT … FOR UPDATE` while saving | The other edit still vanished | She read the page *minutes* ago. The lock protects the last millisecond |
| Lock the row when the page opens | None, but | She goes for lunch, and nobody can edit until she's back |
| Save only the changed fields | None here | A good habit. But two people can still change the *same* field, or two fields that must agree |

So the problem isn't in the database at all. It's the time between reading and saving, when a person is thinking. No lock should last that long. Instead, **carry a number out with the page, and bring it back with the save**.

**Rule:** You can't lock a row while someone thinks. Give them a version, and check it on the way back.

## The recipe: A number that goes out and comes back

**The promise:** Nobody overwrites a change that they haven't seen.

```sql
CREATE TABLE products (
  id      BIGINT AUTO_INCREMENT PRIMARY KEY,
  name    VARCHAR(120) NOT NULL,
  price   INT NOT NULL,                  -- in paise
  version INT NOT NULL DEFAULT 1
);
```

HTTP already has words for this. The version travels as an `ETag` when you read, and comes back as `If-Match` when you save.

```js
async function read(req, res) {
  const [[p]] = await db.query(
    'SELECT * FROM products WHERE id = ?', [req.params.id]);
  if (!p) return res.status(404).json({ error: 'not_found' });
  return res.set('ETag', `"${p.version}"`).status(200).json(p);
}

async function save(req, res) {
  const tag = req.get('If-Match');
  if (!tag) return res.status(428).json({ error: 'version_needed' });
  const seen = tag.match(/^(?:W\/)?"(\d+)"$/)?.[1];     // a proxy may add W/
  if (!seen) return res.status(400).json({ error: 'bad_version' });
  const { name, price } = req.body;
  const [r] = await db.query(
    `UPDATE products SET name = ?, price = ?, version = version + 1
     WHERE id = ? AND version = ?`,
    [name, price, req.params.id, Number(seen)]);
  if (r.affectedRows === 1) return res.status(200).json({ saved: true });
  const [[now]] = await db.query(
    'SELECT * FROM products WHERE id = ?', [req.params.id]);
  if (!now) return res.status(404).json({ error: 'not_found' });
  return res.status(412).json({ error: 'changed', now });
}
```

**What happens inside.** Two saves arrive with version 7. Both `UPDATE`s want the same row, so the second waits. When it gets the lock, it checks the `WHERE` again on the newest row, sees 8, and changes nothing. No transaction is needed, because it's a single statement.

**`412`** means "your condition isn't true any more". **`428`** means "you must send a condition". Without `428`, an old app that sends no version would overwrite people again.

**Raise the version in every place that writes.** If one admin script forgets it, the check sees nothing.

**If it stops halfway:** It's one `UPDATE`, so it's all or nothing. If only the reply is lost, she saves again and gets `412`, with her own values in `now`. The app compares, sees that they're equal, and says "saved".

**Rule:** The version goes out with the read, and the save changes 1 row or tells you why not.

## Hard cases: Merging, hot rows, and rows that belong together

**Merge, don't just refuse.** You have three copies: the *base* she opened, *hers*, and the one *now*. Go field by field:

| Base | Hers | Now | Result |
|---|---|---|---|
| Price ₹400 | ₹450 | ₹400 | Hers. Only she changed it |
| Name "Kurta" | "Kurta" | "Cotton kurta" | Theirs |
| Size M | L | XL | **A real conflict. Ask her** |

```js
function merge(base, mine, now) {
  const out = {}, ask = [];
  for (const f of Object.keys(base)) {
    if (mine[f] === base[f] || mine[f] === now[f]) out[f] = now[f];
    else if (now[f] === base[f]) out[f] = mine[f];      // only I changed it
    else ask.push(f);                                   // we both did
  }
  return { out, ask };
}
```

Save the result with the new version. She's asked only about the last row. Don't merge fields that depend on each other, such as a price and its currency.

**A busy row.** Trying again works well when clashes are rare. 50 people each added 1 to the same number this way. It took about **1,200 tries** instead of 50, and the unluckiest person needed 49. Each success makes everyone else's work useless. For a counter, use one statement. For a rush, lock the row and take turns.

**Rows that belong together.** An order may not go above ₹1,000. It has ₹400, and two people each add an item of ₹400. Neither changes an existing row, so there's no version to compare. Both were added: ₹1,200.

So put the version on the **parent**. Every change to an item first raises the order's version. In the same test, one was added and the other was told to look again: ₹800.

**It was deleted meanwhile.** That also changes 0 rows. The recipe reads the row again to tell "changed" from "gone".

**Rule:** Put the version on the thing whose rules must hold, even if the change is in its children.

## The choice: Defend it, and the questions that follow

"Two managers edit the same product. How do you avoid losing one edit?"

| | |
|---|---|
| What I chose | A version number. It goes out with the page, and the save works only if it still matches |
| Which step fails without it | Joseph saves a form he opened before Lakshmi's change, and writes her old price back |
| What it costs | A column, a version in every request, and a screen for "this has changed" |
| Its limit | Clashes. 32 people saved one row without a pause: over 4,000 tries a second on 2 CPUs, and only 3% worked |
| What would change my mind | If clashes happened all the time. Then I'd let one person edit at a time, with a [hold](07-hold-and-expire.md) that ends |

| The question | The answer |
|---|---|
| Optimistic or pessimistic? | This is optimistic: assume no clash, and check at the end. A lock is pessimistic. Choose by how often they clash, and how long people think |
| Why not a timestamp? | It can repeat within its smallest unit, and server clocks differ. A number that goes up by one can't |
| Couldn't it say 7 again after changes? | Not if it only goes up. Comparing *values* has that problem: 400, then 450, then 400 looks untouched |
| We have ten servers | Nothing changes. The check is in the `WHERE`, in the database |
| Should the server just try again? | Only if it can redo the work without a person, such as adding an item. If a person typed it, ask |

**Don't use it** when one statement can do the change, or when only one may win. That's [Unique rule decides](06-unique-rule-decides.md).

Next station: when the record moves through fixed steps, the old *status* does this job. That's a [State machine](03-state-machine.md).

**Rule:** Rare clashes and slow people: a version. Many clashes and quick work: a lock.
