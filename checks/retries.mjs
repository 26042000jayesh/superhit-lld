// Runs the exact code block printed on the Safe retries page, on the same empty database as run.py.
//   npm i mysql2 (in another folder), then: node retries.mjs
import fs from 'node:fs'; import mysql from 'mysql2/promise';
const code = fs.readFileSync(new URL('../topics/13-safe-retries.md', import.meta.url),'utf8').match(/```js\n([\s\S]*?)```/)[1];
const cfg = { ...(process.env.LLD_SOCKET ? { socketPath: process.env.LLD_SOCKET } : { host: '127.0.0.1', port: 3399 }), user: process.env.LLD_USER || 'root', password: 'lld', database: 'lld' };
const AsyncFunction = (async()=>{}).constructor, body = new AsyncFunction('db','key','userId','hash','paise', code + '\nreturn reply;');
const setup = await mysql.createConnection(cfg);
await setup.query('create table requests(idem_key varchar(64) primary key,user_id bigint not null,body_hash char(64) not null,reply json)'); await setup.query('create table accounts(user_id bigint primary key,balance bigint)'); await setup.query('insert into accounts values(42,300000)');
const pay = async (key) => { const db = await mysql.createConnection(cfg); try { return JSON.stringify(await body(db,key,42,'h',200000)); } catch (e) { await db.rollback(); if (e.errno!==1062) throw e; const [[r]] = await db.query('select reply from requests where idem_key=?',[key]); return 'repeat, reads '+JSON.stringify(r.reply); } finally { await db.end(); } };
console.log('same key 5 times at once:', await Promise.all([1,2,3,4,5].map(()=>pay('k1'))));
console.log('balance', (await setup.query('select balance from accounts'))[0][0].balance);
console.log('new key, only 1,000 rupees left:', await pay('k2'), '| balance', (await setup.query('select balance from accounts'))[0][0].balance);
await setup.query('drop table requests, accounts'); await setup.end();
