// Runs the exact Node code printed on the pages, on the same empty database as run.py. It tries the ways it can fail too.
//   npm i mysql2 (in another folder), then: node recipes.mjs
import fs from 'node:fs';
import mysql from 'mysql2/promise';
const cfg = { ...(process.env.LLD_SOCKET ? { socketPath: process.env.LLD_SOCKET } : { host: '127.0.0.1', port: 3399 }), user: process.env.LLD_USER || 'root', password: 'lld', database: 'lld' };
const page = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const code = (text, lang) => [...text.matchAll(new RegExp('```' + lang + '\\n([\\s\\S]*?)```', 'g'))].map((m) => m[1]);
const root = await mysql.createConnection(cfg);
if ((await root.query('show tables'))[0].length) { console.error('The database `lld` already has tables. Use an empty one.'); process.exit(1); }

{ // P6. Unique rule decides
  const text = page('patterns/06-unique-rule-decides.md');
  await root.query(code(text, 'sql')[0]);
  const db = mysql.createPool({ ...cfg, connectionLimit: 50 });
  const book = new Function('db', `${code(text, 'js')[0]}; return book;`)(db);
  const call = async (family, date, hallId = 9) => { const out = {}; try { await book({ body: { hallId, date }, user: { id: family } }, { status(s) { out.status = s; return this; }, json(b) { out.body = b; return this; } }); } catch (e) { out.status = `throws ${e.code}`; } return out; };
  const all = await Promise.all(Array.from({ length: 50 }, (_, i) => call(i + 1, '2026-12-05'))), count = (s) => all.filter((x) => x.status === s).length;
  console.log(`P6: 50 families at once: 201 ${count(201)}, 409 ${count(409)}, anything else ${50 - count(201) - count(409)}`, all.find((x) => x.status === 409).body);
  { const w = all.findIndex((x) => x.status === 201), again = await call(w + 1, '2026-12-05'); console.log('P6: the winner asks again', again.status, again.body.id === all[w].body.id ? 'the same booking' : 'WRONG'); }
  console.log('P6: another date', (await call(51, '2026-12-06')).status, '| not a date', (await call(52, 'banana')).status);
  await root.query("update bookings set active=null where booked_for='2026-12-05'"); console.log('P6: after she cancels', (await call(53, '2026-12-05')).status);
  await root.query('alter table bookings add request_id varchar(20) default "same", add unique key one_try (request_id)').catch(() => {});
  await root.query('drop table bookings'); await root.query(code(text, 'sql')[0].replace('active ', "request_id VARCHAR(20) DEFAULT 'same' UNIQUE, active "));
  await call(1, '2026-12-05'); console.log('P6: a different unique rule breaks:', (await call(1, '2026-12-07')).status, '(not a 409 for the date)');
  await db.end(); await root.query('drop table bookings');
}

// The pages use tx(fn) for "one transaction, rolled back on an error".
const pool = (more = {}) => mysql.createPool({ ...cfg, connectionLimit: 60, ...more });
const txOn = (db) => async (fn) => { const c = await db.getConnection(); try { await c.beginTransaction(); const r = await fn(c); await c.commit(); return r; } catch (e) { await c.rollback(); throw e; } finally { c.release(); } };
const load = (text, args, names) => new Function(...Object.keys(args), `${code(text, 'js').filter((x) => !x.startsWith('if (')).join('\n')}; return { ${names} };`)(...Object.values(args));
const tally = (list) => JSON.stringify(list.reduce((a, x) => { const k = typeof x === 'object' && x ? x.code ?? x.status ?? 'ok' : String(x); a[k] = (a[k] || 0) + 1; return a; }, {}));
const times = (n, fn) => Promise.all(Array.from({ length: n }, (_, i) => fn(i).catch((e) => e.code || e.message)));
const one = async (q, a) => Object.values((await root.query(q, a))[0][0])[0];
const say = (...x) => console.log(...x);
async function pattern(file, before, run, opts) {
  const text = page(`patterns/${file}.md`), db = pool(opts), drop = async () => { await root.query('set foreign_key_checks=0'); for (const r of (await root.query('show tables'))[0]) await root.query(`drop table \`${Object.values(r)[0]}\``); await root.query('set foreign_key_checks=1'); };
  try { for (const q of before) await root.query(q); for (const q of code(text, 'sql').flatMap((b) => b.replace(/--.*/g, '').split(';')).filter((q) => /^\s*CREATE TABLE/.test(q))) await root.query(q); await run(text, db, txOn(db)); } finally { await db.end(); await drop(); }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

await pattern('01-thing-and-occurrence', [], async (text, db) => {
  const { planAhead } = load(text, { db }, 'planAhead');
  await root.query("insert into classes(name,weekday,starts,places) values('Morning yoga',0,'07:00',20)");
  const r = await times(5, () => planAhead(1, '2027-01-01')); await root.query("update sessions set places_left=0 where planned_for='2027-01-03'"); await root.query("update sessions set status='cancelled' where planned_for='2027-01-17'"); await root.query("update sessions set starts_at='2027-01-23 17:00' where planned_for='2027-01-24'"); await planAhead(1, '2027-01-01');
  say('P1: job run 5 times at once', tally(r), 'sessions', await one('select count(*) from sessions'), '| first', await one("select cast(min(starts_at) as char) from sessions"), '| 3 Jan places', await one("select places_left from sessions where planned_for='2027-01-03'"), '| 17 Jan', await one("select status from sessions where planned_for='2027-01-17'"));
});
await pattern('02-table-in-the-middle', ['create table students(id bigint primary key)', 'create table batches(id bigint primary key, seats int not null, joined int not null default 0)'], async (text, db, tx) => {
  const { join } = load(text, { db, tx }, 'join'); await root.query('insert into students values ?', [Array.from({ length: 60 }, (_, i) => [i])]); await root.query('insert into batches values(7,30,0)');
  const r = await times(50, (i) => join(i % 45, 7, 1000)); say('P2: 50 requests from 45 students, 30 seats', tally(r), 'rows', await one('select count(*) from memberships'), 'counter', await one('select joined from batches'), '| no such batch', (await join(1, 99, 0)).code, '| no such student', await join(999, 7, 0).then((x) => x.code, (e) => e.code), '| a member again, batch full', (await join((await root.query('select student_id from memberships limit 1'))[0][0].student_id, 7, 0)).code);
});
await pattern('03-state-machine', [], async (text, db, tx) => {
  const { move } = load(text, { db, tx }, 'move'), w = { name: 'Ravi', role: 'warehouse' }, c = { name: 'Asha', role: 'customer' }; let both = 0;
  for (let i = 0; i < 100; i++) { const [o] = await root.query("insert into orders(status) values('packed')"); const [a, b] = await Promise.all([move(o.insertId, 'ship', w), move(o.insertId, 'cancel', c)]); both += a.code === 200 && b.code === 200; }
  say('P3: ship and cancel at once, 100 orders: both', both, 'lines of history', await one('select count(*) from order_events')); const [o] = await root.query("insert into orders(status) values('packed')"), id = o.insertId;
  say('P3: customer ships', (await move(id, 'ship', c)).code, '| ship', (await move(id, 'ship', w)).code, '| ship again', (await move(id, 'ship', w)).code, '| cancel now', (await move(id, 'cancel', c)).code, '| unknown move', (await move(id, 'fly', w)).code, '| no such order', (await move(9999, 'ship', w)).code, '| 20 at once', tally(await times(20, () => move(id, 'deliver', { name: 'K', role: 'courier' }))), 'lines', await one('select count(*) from order_events where order_id=?', [id]));
  const { news } = load(text, { db, tx }, 'news'); let wrong = 0; for (let i = 0; i < 100; i++) { const [q] = await root.query('insert into orders() values()'); for (const s of ['packed', 'shipped', 'delivered', 'shipped'].sort(() => Math.random() - 0.5)) await news(q.insertId, s); wrong += (await one('select status from orders where id=?', [q.insertId])) !== 'delivered'; } const [z] = await root.query("insert into orders(status) values('cancelled')"); say('P3: shuffled news, 100 parcels: wrong', wrong, '| news for a cancelled order accepted', await news(z.insertId, 'shipped'), await one('select status from orders where id=?', [z.insertId]), '| unknown news', await news(z.insertId, 'eaten'));
  let bad = 0; for (let i = 0; i < 100; i++) { const [q] = await root.query("insert into orders(status) values('packed')"); const go = (to) => tx(async (k) => { const [[x]] = await k.query('select status from orders where id=?', [q.insertId]); await wait(2); if (x.status !== 'packed') return 0; await k.query('update orders set status=? where id=?', [to, q.insertId]); return 1; }); const [a, b] = await Promise.all([go('shipped'), go('cancelled')]); bad += a && b; } say('P3: the plain `if` inside a transaction: both', bad, 'of 100');
});
await pattern('04-snapshot', ['create table products(id bigint primary key, name varchar(80), price bigint, tax_bp int)', "insert into products values(1,'Kurta',100000,500)"], async (text, db) => {
  const { addItem, split } = load(text, { db }, 'addItem, split'), seen = { price: 100000, taxBp: 500 }; const a = await addItem(db, 1, 1, 2, seen); await root.query('update products set tax_bp=1200'); const t = await addItem(db, 1, 1, 1, seen); await root.query('update products set price=120000'); say('P4: same price and tax', a.code, '| only the tax changed', t, '| both', (await addItem(db, 1, 1, 1, seen)).code, '| no such product', (await addItem(db, 1, 9, 1, seen)).code, '| saved', (await root.query('select name,unit_price,tax_bp,quantity from order_items'))[0]);
  let off = 0; for (let i = 0; i < 1000; i++) { const p = Array.from({ length: 5 }, () => 100 + Math.floor(Math.random() * 2e5)), o = split(10000, p); off += o.reduce((x, y) => x + y, 0) !== 10000 || o.some((x) => x < 0); } say('P4: split', split(10000, [1, 1, 1]), '| 1,000 orders of 5: wrong sums', off);
});
await pattern('05-facts-not-totals', ['create table items(id bigint primary key)', 'insert into items values(1)'], async (text, db, tx) => {
  const { sell } = load(text, { db, tx }, 'sell'); await root.query("insert into stock_moves(item_id,bags,reason,request_id,happened_on) values(1,100,'received','r0','2026-03-01')");
  say('P5: 50 buyers want 10 of 100 bags', tally(await times(50, (i) => sell(1, 10, `s${i}`, '2026-03-02'))), 'left', await one('select sum(bags) from stock_moves'), '| SUM comes back as', typeof (await db.query('select sum(bags) s from stock_moves'))[0][0].s); await root.query("insert into stock_moves(item_id,bags,reason,request_id,happened_on) values(1,50,'received','r1','2026-03-03')"); say('P5: buys the last 50, the reply is lost, the same request again', (await sell(1, 50, 'x', '2026-03-03')).code, (await sell(1, 50, 'x', '2026-03-03')).code, '| ten times at once', tally(await times(10, () => sell(1, 50, 'x', '2026-03-03'))), 'left', await one('select sum(bags) from stock_moves'));
});
await pattern('07-hold-and-expire', [], async (text, db) => {
  const { hold, confirm } = load(text, { db }, 'hold, confirm'); await root.query("insert into slots(doctor_id,starts_at) values(1,'2027-01-05 10:30')");
  const got = (await times(40, () => hold(1))).filter(Boolean), end = () => root.query('update slots set held_until=now(3)-interval 1 second'); await end(); const late = await confirm(1, got[0]); await root.query("update slots set status='held',hold_id=? ", [got[0]]); await end(); const next = await hold(1), lost = await confirm(1, got[0]), again = await confirm(1, next);
  say('P7: 40 at once', got.length, 'got it | paid late, nobody else came', late, '| paid late, someone else has it', lost, '| the new one pays', again, '| the same news again', await confirm(1, next));
  await root.query('create table users(id bigint primary key, holding_until datetime(3))'); await root.query('insert into users(id) values(42)'); const u = text.match(/UPDATE users SET holding_until[\s\S]*?;/)[0], tabs = async () => (await times(20, async () => (await db.query(u))[0].affectedRows)).filter((n) => n === 1).length, first = await tabs(); await root.query('update users set holding_until=now(3)-interval 1 second'); say('P7: one person, 20 tabs: holds', first, '| after it ended, with no job', await tabs());
  const x = text.match(/UPDATE slots SET held_until = held_until[\s\S]*?;/)[0]; await root.query("update slots set status='held',hold_id='h-1',held_until=now(3)+interval 10 minute"); say('P7: 20 taps for more time, worked', (await times(20, async () => (await db.query(x))[0].affectedRows)).filter((n) => n === 1).length, 'time');
});
await pattern('08-version-check', [], async (text, db) => {
  const h = load(text, { db }, 'read, save'), call = async (fn, id, body, seen) => { const out = { head: {} }; await h[fn]({ params: { id }, body, get: (k) => (k === 'If-Match' ? seen : undefined) }, { set(k, v) { out.head[k] = v; return this; }, status(s) { out.code = s; return this; }, json(b) { out.body = b; return this; } }); return out; };
  await root.query("insert into products(name,price) values('Kurta',40000)"); const p = await call('read', 1), tag = p.head.ETag; const r = await times(5, (i) => call('save', 1, { name: `n${i}`, price: 1 }, tag)); await root.query('insert into products(name,price) values("x",1)'); await root.query('delete from products where id=2');
  say('P8: 5 saves of', tag, tally(r), '| told', r.find((x) => x.code === 412).body.now.version, '| no version sent', (await call('save', 1, { name: 'a', price: 1 })).code, '| W/"2"', (await call('save', 1, { name: 'w', price: 2 }, 'W/"2"')).code, '| rubbish', (await call('save', 1, { name: 'w', price: 2 }, 'x')).code, '| deleted meanwhile', (await call('save', 2, { name: 'a', price: 1 }, '"1"')).code, (await call('read', 2)).code);
});
{ const { merge } = load(page('patterns/08-version-check.md'), { db: null }, 'merge'); say('P8: merge', JSON.stringify(merge({ price: 400, name: 'Kurta', size: 'M' }, { price: 450, name: 'Kurta', size: 'L' }, { price: 400, name: 'Cotton kurta', size: 'XL' }))); }
await pattern('09-idempotency-key', [], async (text, db) => {
  const book = new Map(); let charges = 0, stop = ''; const gateway = { async charge({ key, amount }) { if (stop === 'before') throw new Error('stopped'); await wait(20); if (!book.has(key)) { charges++; book.set(key, { ok: amount < 9e6, id: `g${charges}` }); } if (stop === 'after') throw new Error('stopped'); return book.get(key); } };
  const { pay, finish } = load(text, { db, gateway }, 'pay, finish'); say('P9: one payment, 5 at once', tally(await times(5, () => pay(1, 'k1', 1200000, 'h'))), 'charged', charges, '| again', await pay(1, 'k1', 1200000, 'h'), '| other amount', (await pay(1, 'k1', 1500000, 'h2')).code, '| other user, same key', (await pay(2, 'k1', 1200000, 'h')).code, 'charged', charges);
  for (const where of ['before', 'after']) { const n = charges; stop = where; await pay(1, `s-${where}`, 100, 'h').catch(() => {}); const state = await one('select state from payments where idem_key=?', [`s-${where}`]), again = (await pay(1, `s-${where}`, 100, 'h')).code; stop = ''; for (const j of (await root.query("select * from payments where state='started'"))[0]) await finish(j.user_id, j.idem_key, j.amount); say(`P9: stops ${where} the charge: left as`, state, '| app asks again', again, '| after the job', await one('select state from payments where idem_key=?', [`s-${where}`]), '| charged', charges - n, 'time'); }
  book.set('1-k1', { ok: false, id: null }); await finish(1, 'k1', 1200000); say('P9: the job runs on a paid row, and the gateway answers no: state', await one("select state from payments where user_id=1 and idem_key='k1'"));
});
await pattern('10-outbox', ['create table orders(id bigint auto_increment primary key, user_id bigint, total bigint)'], async (text, db, tx) => {
  const heard = []; let fail = () => false; const send = async (t, m) => { if (fail(m)) throw new Error('no'); await wait(1); heard.push(m); }; const { placeOrder, relay } = load(text, { db, tx, send }, 'placeOrder, relay');
  for (let i = 0; i < 40; i++) await placeOrder(1, 100); const drain = async () => { let n = 0, k; while ((k = await relay().catch(() => 0))) n += k; return n; }; const r = await Promise.all([1, 2, 3, 4].map(drain)); say('P10: 40 orders, 4 workers: each sent', r, 'heard', heard.length, 'different', new Set(heard.map((m) => m.id)).size, 'body', heard[0]);
  heard.length = 0; const bad = await placeOrder(1, 1); for (let i = 0; i < 9; i++) await placeOrder(1, 2); fail = (m) => m.orderId === bad; await relay(); say('P10: one bad message of 10: others heard', heard.length, '| it waits', await one('select tries from outbox where sent_at is null'), 'try, next in', await one('select round(timestampdiff(microsecond,now(3),next_try)/1e6) from outbox where sent_at is null'), 's');
});
for (const dateStrings of [false, true]) await pattern('11-cursor-pages', [], async (text, db) => {
  const { list } = load(text, { db, Buffer }, 'list'); await root.query('insert into flats(city,rent,created_at) values ?', [Array.from({ length: 200 }, (_, i) => ['Kochi', 9000, `2026-06-01 10:00:00.${String(i * 137).padStart(6, '0')}`])]);
  const seen = []; let next = null, pages = 0; do { const r = await list('Kochi', next); seen.push(...r.flats.map((f) => f.id)); next = r.next; pages++; } while (next && pages < 50); say(`P11: 200 flats, dateStrings ${dateStrings}: shown`, new Set(seen).size, 'in', pages, 'pages, repeated', seen.length - new Set(seen).size, '| a broken cursor', await list('Kochi', 'abc').catch((e) => e.status), '| asks for a million', (await list('Kochi', null, 1e6)).flats.length);
}, { dateStrings });
await pattern('12-read-copy', ['create table reviews(id bigint auto_increment primary key, shop_id bigint, user_id bigint, stars int, unique(shop_id,user_id))'], async (text, db, tx) => {
  const { review } = load(text, { db, tx }, 'review'); const r = await times(50, (i) => review(1, i % 40, 1 + (i % 5))); say('P12: 50 reviews from 40 people at once', tally(r), 'copy', (await root.query('select n,stars from ratings'))[0][0], 'truth', (await root.query('select count(*) n,cast(sum(stars) as signed) stars from reviews'))[0][0], '| 2 stars, then 5', await review(2, 1, 2), await review(2, 1, 5));
});
await root.end();
