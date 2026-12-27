---
type: pattern
id: P4
title: Snapshot
hear: It may change later, but the old ones must not
topics: [2]
date: 2026-12-27
---

# P4. Snapshot

## The clue: Listen for "later" and "old"

> "Prices ==change later==, but an ==old bill== must stay the same."

A shop sells a kurta for ₹1,000 with 5% tax. Next year it's ₹1,200 with 12%. The product row has only one price: today's. The **old bill** needs the price from the day it was made.

They look like the same fact, because on the first day they're equal. They aren't. "What does it cost?" changes. "What did she pay?" never does.

<!-- shapes -->
| Where | Changes later | What the old one keeps |
|---|---|---|
| Bill | Price, tax rate | What she paid |
| Parcel | Her address | Where it was sent |
| Auto ride | The rate for each km | The fare that was agreed |
| Marksheet | The passing mark | The rule of that year |
| Contract | The terms | The version he signed |
| Looks the same, but isn't | A spelling mistake in a name | It *should* be corrected everywhere. Just point to it |

**Rule:** If the original changes, should the old record change too? If no, copy the value.

## The switch: 1,000 old bills, and one busy evening

There are 1,000 paid bills. One evening, the shop raises 30 prices, and the tax changes on 30 products.

<!-- switch -->
| Switch | Old bills that changed | What happened |
|---|---|---|
| Without | 500 | of 1,000 old bills now show another total |
| With a snapshot | 0 | old bills changed |

Nobody touched a bill. They were all *worked out* from the product, so they moved with it.

| They try | What goes wrong | Why |
|---|---|---|
| Join to the product | 500 bills changed | The join answers "what does it cost now?" |
| Save only the total | You can't refund one item, or show the tax | A total has forgotten its parts |
| Never change a price. Add a new product | It works | But "how many kurtas did we sell?" now needs a list of ids |
| A price table with dates, and look up the day | It works | Until someone corrects an old price. Then old bills move again |

The last one is a real choice. A price history is good for *reports*: "how did the price change?" But the bill still needs its own copy, because it must not depend on anyone else's data staying right.

**Rule:** A record that must never change can't depend on a row that may.

## The recipe: Copy it in the same statement

**The promise:** What she paid never changes, and it's what she saw when she pressed Buy.

```sql
CREATE TABLE order_items (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  order_id   BIGINT NOT NULL,
  product_id BIGINT NOT NULL,          -- which product, for reports
  name       VARCHAR(80) NOT NULL,     -- the rest is a copy
  unit_price BIGINT NOT NULL,          -- in paise
  tax_bp     INT NOT NULL,             -- 250 is 2.5%, 1200 is 12%
  discount   BIGINT NOT NULL DEFAULT 0,
  quantity   INT NOT NULL
);
```

```js
async function addItem(c, orderId, productId, quantity, seen) {
  const [r] = await c.query(
    `INSERT INTO order_items
       (order_id, product_id, name, unit_price, tax_bp, quantity)
     SELECT ?, id, name, price, tax_bp, ? FROM products
     WHERE id = ? AND price = ? AND tax_bp = ?`,
    [orderId, quantity, productId, seen.price, seen.taxBp]);
  if (r.affectedRows === 1) return { code: 201 };
  const [[p]] = await c.query(
    'SELECT price, tax_bp FROM products WHERE id = ? FOR SHARE', [productId]);
  return p ? { code: 409, error: 'price_changed', now: p } : { code: 404 };
}
```

**Why `INSERT … SELECT`?** The usual way reads the price into the code, and then inserts it. I changed the price between the two: the order saved ₹1,300 when the product already said ₹1,400. Here the database reads and writes in one statement.

**Which price did *she* agree to?** She opened the page at ₹1,000, and pressed Buy ten minutes later. So the app sends the price *and the tax* she saw. If both are still true, the row is saved. If not, 0 rows: reply `409` with the new ones, and let her decide. My first version forgot the tax, and charged 12% after showing 5%.

**Never charge what the app sent.** It's only compared.

**Tax isn't always a whole number.** In an `INT` percent, 2.5% became 3%. So store hundredths of a percent.

**What to copy:** whatever the bill prints or a refund needs. Not the photo or the stock.

**If it stops halfway:** `c` is the order's own transaction, so there's never an order with half its items. If only the reply is lost, a second try would be a second order, so the order needs an [Idempotency key](09-idempotency-key.md).

**Rule:** Copy inside one statement, from your own table, and only if she saw the same price.

## Hard cases: Refunds, leftover paise, and wrong copies

**She returns one kurta, a year later.** From today's product, the refund would be ₹1,344. She paid ₹1,050. Every refund must be worked out from the *item's* row, tax included, and never from the product.

**There was ₹100 off the whole order.** Three equal kurtas, and she returns one. How much of the ₹100 was on it? If you didn't save that, you can't know. So split the discount over the items on the day of sale. Then it stays with each one.

Splitting has a trap. ₹100 over three items is 3,333.33 paise each. Round them, and you have 9,999. In 1,000 test orders of five items, the rounded parts didn't add up in **403**. So round down, and hand out the leftover paise one at a time, to the parts that lost the most:

```js
function split(total, parts) {                 // whole paise, in and out
  const sum = parts.reduce((a, b) => a + b, 0);
  const out = parts.map((p) => Math.floor((total * p) / sum));
  const lost = parts.map((p, i) => [(total * p) % sum, i])
    .sort((a, b) => b[0] - a[0]);
  let left = total - out.reduce((a, b) => a + b, 0);
  while (left-- > 0) out[lost.shift()[1]]++;
  return out;
}
```

In the same 1,000 orders, every one added up.

**The copy itself was wrong.** Someone typed ₹100 for a ₹1,000 kurta, and 20 people bought it. Don't edit the 20 rows. They're true: that's what those people paid. If you must collect or refund, add a new record that points to the old one.

**She asks you to delete her data.** Bills must usually be kept for some years by law, so check the rule that applies. A copied name and address are personal data too, so keep them in one place that you can clear when the time comes.

**Rule:** Save the parts, make them add up to the last paisa, and refund from the copy.

## The choice: Defend it, and the questions that follow

"The price goes up tomorrow. What happens to yesterday's order?"

| | |
|---|---|
| What I chose | The price, tax, name and discount are copied into the order's item when she buys |
| Which step fails without it | The bill joins to the product, the price changes, and 500 old bills show a new total |
| What it costs | Some repeated text, and deciding for each column whether it's "then" or "now" |
| Its limit | Buyers *share* the product's row, so they don't wait for each other: about 7,000 a second on 2 CPUs. Only a price change waits for them |
| What would change my mind | If the original can never change, such as a published version number. Then point to it |

| The question | The answer |
|---|---|
| Doesn't this break normalizing? | No. It's two facts that were equal for a day. A *copy* should follow the original, and this one must not |
| Why not store the whole product as JSON? | Fine as an extra, for "show it as it was". But the price and tax need columns, because you add them up |
| Products is another service | Then the copy does a second job. You can show the order even when Products is down |
| How do I trust a price from another service? | Ask it when she buys, not from an old message. Or let it sign the price with an end time, and check the signature |
| Prices change every minute, such as a fare | Give her a quote with an id and an end time. It's a [hold](07-hold-and-expire.md) on a price |

**Don't use it** for things that should be corrected everywhere.

Next station: a copy that *must* follow the original. That's a [Read copy](12-read-copy.md).

**Rule:** "What does it cost" is the product's. "What did she pay" is the order's.
