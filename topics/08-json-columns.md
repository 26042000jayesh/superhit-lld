---
type: topic
id: T8
title: JSON columns
step: Tables
patterns: []
date: 2026-12-27
---

# T8. JSON columns

## The box: Easy to put things in, hard to find them

Kabir's shop sells everything: sarees, mixer grinders, books. Every product has different details, so all of them go into one JSON column. It's quick to build, and nobody has to change the table again.

Then someone asks for the most ordinary thing in a shop: "show me the teal ones."

```svg
<svg viewBox="0 0 880 200" role="img" aria-label="In a JSON column the color is inside a closed box, so every box must be opened. In a normal column the color is on the label.">
  <rect class="red" x="30" y="40" width="110" height="90"/><rect class="red" x="155" y="40" width="110" height="90"/><rect class="red" x="280" y="40" width="110" height="90"/>
  <path class="red" d="M30 66 H140 M155 66 H265 M280 66 H390"/><text class="red" x="85" y="110">?</text><text class="red" x="210" y="110">?</text><text class="red" x="335" y="110">?</text>
  <text class="note" x="60" y="168">Open every box to look inside.</text>
  <rect class="green" x="490" y="40" width="110" height="90"/><rect class="mark" x="615" y="40" width="110" height="90"/><rect class="green" x="615" y="40" width="110" height="90" style="fill:none"/><rect class="green" x="740" y="40" width="110" height="90"/>
  <text class="green" x="545" y="94">red</text><text class="green" x="670" y="94">teal</text><text class="green" x="795" y="94">blue</text>
  <text class="note" x="484" y="168">Read the labels, and go to the right one.</text>
</svg>
```

I put the same colour in both places, for 3 lakh products:

| Where the colour is | To find the teal ones |
|---|---|
| Inside the JSON | 129 ms. It opened all 3 lakh rows |
| In its own column, with an index | 5 ms |

A **JSON column** is a sealed box. The database carries it around happily, but it doesn't know what's inside until it opens it. For one product, that's no problem. For "which products have...", it must open every box.

So the question isn't "is my data messy?" It's **"will I ever look for a row by this?"**

**Rule:** If you'll search by it, don't put it inside the JSON.

## Empty columns: Why people reach for JSON at all

The other extreme is also bad. Give everything its own column:

| name | voltage | watts | fabric | size | author | pages | ...34 more |
|---|---|---|---|---|---|---|---|
| Mixer grinder | 230 | 750 | | | | | |
| Cotton saree | | | Cotton | Free | | | |
| Tamil novel | | | | | Kalki | 512 | |

Most of the table is empty. Each new kind of product needs a change to the table. And an empty cell is unclear: does this saree have no size, or did somebody forget?

People try two other ways:

| Way | Good for | The trouble |
|---|---|---|
| A table for each kind: `sarees`, `mixers` | A few kinds, very different, that rarely grow | "Show the whole cart" has to look in all of them |
| One row per detail: `(product, name, value)` | Details that shop owners invent themselves | Every value is text, and one product needs many rows put back together |

JSON is good at exactly this. The details **differ by kind**, they're **read together** with the product, and mostly they're only shown on its page. One row, one read, and no empty cells.

**What it costs:** the database stops checking what's inside. That's the next part.

**Rule:** JSON fits details that differ from row to row and are always read together.

## No guard: The database accepts anything

A normal column protects you. The name must be right, the type must fit, and `NOT NULL` means it's there. Inside JSON, none of that happens. I tried both of these, and MySQL accepted them:

```sql
-- the others say "color"
INSERT INTO products (name, details) VALUES ('Kurta', '{"colour": "red"}');
-- the others use text
INSERT INTO products (name, details) VALUES ('Kurta', '{"color": 7}');
```

MySQL checks only that it's valid JSON. So the first kurta never appears when someone looks for red. No error, just a missing product, and a shop owner who asks why it isn't selling.

So **your code becomes the guard:**

- Write down which details each kind has, in one place
- Check every product against that list before you save it, and refuse names you don't know
- When you rename a detail, change the old rows too. Otherwise your code must understand both names for ever

A column does all three for free. That's the real price of JSON: not speed, but the checks you now have to write and remember.

**No foreign keys either.** An id inside JSON can point to something that was deleted long ago, and nobody will tell you. If it points to another row, give it a real column.

**Rule:** Inside JSON, your code must do the checks that a column did for free.

## One key: Two people change one box

Preferences are a good use of JSON. They're small, they belong to one person, and you read them together: `{"language": "ta", "alerts": true, "theme": "dark"}`.

But look at how the code usually saves one. It reads the whole box, changes one key, and writes the whole box back. If two requests do this together, the second one puts back its own old copy of everything else.

I had 50 requests each save a *different* setting at the same moment:

| How they saved | Settings kept, of 50 |
|---|---|
| Read all, change one, write all | **2 or 3** |
| Let MySQL change just that key | 50 |

```sql
UPDATE users
SET prefs = JSON_SET(prefs, '$.theme', 'dark')
WHERE id = 42;
```

`JSON_SET` changes one key inside the database, so there's no gap between looking and writing. It's the same idea as `n = n - 1` for stock.

**But notice what's happening.** If you often change one key alone, or two people change different keys, it's acting like a column. It has its own life. Then it probably should *be* a column.

**What it costs:** all requests for that one row still take turns. For one person's settings, that's nothing.

**Rule:** Never write the whole box back to change one key. Use JSON_SET, or make it a column.

## Split: Columns for what you search, JSON for the rest

### Weak: Everything in its own column
Forty columns, mostly empty, and a table change for each new kind of product.

### Better: Everything in JSON
No table changes. But the filter for colour opens 3 lakh boxes, and a spelling mistake hides a product.

### Best here: Both

```sql
CREATE TABLE products (
  id       BIGINT AUTO_INCREMENT PRIMARY KEY,
  name     VARCHAR(120) NOT NULL,
  category VARCHAR(30)  NOT NULL,
  price    INT NOT NULL,                  -- in paise
  color    VARCHAR(20),
  details  JSON NOT NULL,                 -- voltage, fabric, pages
  KEY (category, color, price)
);
```

Go through each detail and ask what you *do* with it:

| Question | Yes means |
|---|---|
| Do we filter, sort or count by it? | Column |
| Does it point to another row? | Column, with a foreign key |
| Does it change on its own? | Column |
| Is it money, or a status? | Column, always |
| Do we only show it on the product's page? | JSON |

For this shop: name, category, price and colour are columns. Voltage, fabric, author and washing instructions stay in the JSON. The price is there because everyone sorts by it.

**What it costs:** a decision for each new detail. That's good. It makes someone ask how it'll be used.

**Rule:** What you search, join or change alone is a column. What you only show can be JSON.

## Choose: Ask what you do with it

| Data | Goes in | Because |
|---|---|---|
| Voltage, fabric, pages | JSON | Different for each kind, only shown |
| A person's app settings | JSON | Small, read together |
| The reply you got from another system | JSON | You keep it as it came, for later questions |
| A city that you filter by | Column | You search by it |
| The items in an order | A table | Each has a price, and you count them |

"Electronics have voltage, clothes have size. Where does that go?"

| | |
|---|---|
| What I chose | One `products` table. Shared and searched things are columns, and the rest is one JSON column |
| Which step fails without it | With everything in JSON, "teal only" opens all 3 lakh rows. With everything in columns, each new kind changes the table |
| What it costs | My code has to check what goes into the JSON |
| What would change my mind | Only two or three kinds that never grow. Then I'd use a table for each |

### Now one thing changes

"Customers want to filter clothes by *size*." Until today, size was only shown on the page.

It has changed from "shown" to "searched", so move it out:

```sql
ALTER TABLE products ADD size VARCHAR(10);
UPDATE products SET size = details->>'$.size';
CREATE INDEX idx_category_size ON products (category, size);
```

- First make the code write to both places, then copy the old rows, in small batches if there are many
- Before you trust it, look for strange values: `"m"`, `"M "`, `"Medium"`. Nobody was guarding them
- Then read from the column, and remove `size` from the JSON, so that it has one home again

**Rule:** The day you search by it, move it out of the JSON.
