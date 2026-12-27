---
type: practice
id: PR4
title: Movie booking
date: 2026-12-26
---

# PR4. Movie booking: practice

**The problem:** Design the backend for booking movie tickets. People pick a show, choose seats and pay.

- **Round 2, hints:** try each step first. Open a hint only when stuck, and note which ones you opened
- **Round 3, timed:** 45 minutes, hints closed, at least a day after reading the answer

| Minutes | Step | Write down |
|---|---|---|
| 0–5 | Clarify | Questions, in, out, the one promise |
| 5–12 | Entities | Things and how they relate |
| 12–20 | Endpoints | Each one, why, and its replies |
| 20–30 | Tables | Columns, keys, rules, indexes, and why |
| 30–40 | Failures | What goes wrong, and which step stops it |
| 40–45 | Tradeoffs | A cost, the weakest part, one change |

> [!hint]- Clarify
> 1. What happens between choosing a seat and paying for it?
> 2. Which one mistake would make the front page?

> [!hint]- Entities
> 1. The same movie plays five times today. How many things is that?
> 2. What exactly is "taken": the chair, or something narrower?

> [!hint]- Endpoints
> 1. Which step is slow and may be sent twice?
> 2. What does the loser of a seat get back?

> [!hint]- Tables
> 1. Which rule could the database enforce, so your code doesn't have to?
> 2. Read your endpoints again. Can every filter be answered by a column?

> [!hint]- Failures
> 1. Take each pair: two buyers, buyer and expiry job, payment and its repeat. Which step collides?
> 2. For each `UPDATE`, what does "0 rows changed" mean?

> [!hint]- Tradeoffs
> 1. What did your design delete, or delay?
> 2. What if the seats had no numbers?
