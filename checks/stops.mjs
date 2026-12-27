// What if it stops halfway? The printed code, with the connection cut after every single step, and then tried again. Same database rules as run.py.
//   npm i mysql2 (in another folder), then: node stops.mjs
import fs from 'node:fs';
import mysql from 'mysql2/promise';
const cfg = { ...(process.env.LLD_SOCKET ? { socketPath: process.env.LLD_SOCKET } : { host: '127.0.0.1', port: 3399 }), user: process.env.LLD_USER || 'root', password: 'lld', database: 'lld' };
const page = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const code = (text, lang) => [...text.matchAll(new RegExp('```' + lang + '\\n([\\s\\S]*?)```', 'g'))].map((m) => m[1]);
const root = await mysql.createConnection(cfg);
if ((await root.query('show tables'))[0].length) { console.error('The database `lld` already has tables. Use an empty one.'); process.exit(1); }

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



// Cut the line after query number k. MySQL must undo everything by itself.
const cutAt = (db, k) => async (fn) => { const c = await db.getConnection(); let n = 0; await c.beginTransaction(); const r = await fn({ query: async (...a) => { const x = await c.query(...a); if (++n === k) { c.destroy(); await wait(40); throw new Error('cut'); } return x; } }); await c.commit(); c.release(); return r; };
const test = async (name, file, fns, extra, seed, run, state) => pattern(file, extra, async (text, db, tx) => { await seed(); const start = JSON.stringify(await state()); let k = 1, dirty = 0, worked; for (; k < 20; k++) { const f = load(text, { db, tx: cutAt(db, k) }, fns); const r = await run(f).catch((e) => { if (e.message !== 'cut') throw e; return 'cut'; }); if (r !== 'cut') { worked = r; break; } if (JSON.stringify(await state()) !== start) dirty++; } const once = JSON.stringify(await state()), again = await run(load(text, { db, tx }, fns)); say(name, `| cut after each of ${k - 1} steps: something left behind ${dirty} times | then`, JSON.stringify(worked), once, '| reply lost, asks again', JSON.stringify(again), JSON.stringify(await state())); });
const rows = async (q) => (await root.query(q))[0];
await test('P2 join', '02-table-in-the-middle', 'join', ['create table students(id bigint primary key)', 'create table batches(id bigint primary key, seats int not null, joined int not null default 0)'], async () => { await root.query('insert into students values(1)'); await root.query('insert into batches values(1,30,0)'); }, (f) => f.join(1, 1, 5), () => rows('select joined, (select count(*) from memberships) as members from batches'));
await test('P3 ship', '03-state-machine', 'move', [], () => root.query("insert into orders(status) values('packed')"), (f) => f.move(1, 'ship', { name: 'R', role: 'warehouse' }), () => rows('select status, (select count(*) from order_events) as history from orders'));
await test('P5 sell the last 10', '05-facts-not-totals', 'sell', ['create table items(id bigint primary key)', 'insert into items values(1)'], () => root.query("insert into stock_moves(item_id,bags,reason,request_id,happened_on) values(1,10,'received','r','2026-03-01')"), (f) => f.sell(1, 10, 'q', '2026-03-02'), () => rows('select sum(bags) as bags, count(*) as moves from stock_moves'));
await test('P10 order', '10-outbox', 'placeOrder', ['create table orders(id bigint auto_increment primary key, user_id bigint, total bigint)'], async () => {}, (f) => f.placeOrder(1, 100), () => rows('select (select count(*) from orders) as orders, (select count(*) from outbox) as messages'));
await test('P12 review', '12-read-copy', 'review', ['create table reviews(id bigint auto_increment primary key, shop_id bigint, user_id bigint, stars int, unique(shop_id,user_id))'], async () => {}, (f) => f.review(1, 1, 4), () => rows('select (select count(*) from reviews) as reviews, (select sum(n) from ratings) as n, (select sum(stars) from ratings) as stars'));
const ten = (f) => Promise.all(Array.from({ length: 10 }, () => f().catch((e) => e.code)));
await pattern('02-table-in-the-middle', ['create table students(id bigint primary key)', 'create table batches(id bigint primary key, seats int not null, joined int not null default 0)', 'insert into students values(1)', 'insert into batches values(1,30,8)'], async (text, db, tx) => { await root.query('drop table if exists stays'); await root.query(text.match(/CREATE TABLE stays[\s\S]*?\n\);/)[0]); await root.query("insert into stays(student_id,batch_id,joined_on) values(1,1,'2026-03-01')"); await ten(() => tx(async (c) => { await c.query('select id from batches where id=1 for update'); const [r] = await c.query("update stays set left_on='2026-06-01', active=null where student_id=1 and batch_id=1 and active=1"); if (r.affectedRows === 1) await c.query('update batches set joined=joined-1 where id=1'); })); say('P2: taps "Leave" ten times at once: joined went from 8 to', await one('select joined from batches')); await root.query("insert into stays(student_id,batch_id,joined_on) values(1,1,'2026-07-01')"); say('P2: comes back: stays', await one('select count(*) from stays')); await root.query('drop table stays'); });
await pattern('12-read-copy', ['create table reviews(id bigint auto_increment primary key, shop_id bigint, user_id bigint, stars int, unique(shop_id,user_id))'], async (text, db, tx) => { const { review } = load(text, { db, tx }, 'review'); await review(1, 1, 4); await review(1, 2, 5); await ten(() => tx(async (c) => { await c.query('select n from ratings where shop_id=1 for update'); const [[o]] = await c.query('select stars from reviews where shop_id=1 and user_id=1'); const [r] = await c.query('delete from reviews where shop_id=1 and user_id=1'); if (r.affectedRows === 1) await c.query('update ratings set n=n-1, stars=stars-? where shop_id=1', [o.stars]); })); say('P12: a review deleted ten times at once', JSON.stringify(await rows('select n, stars from ratings'))); });
await root.end();
