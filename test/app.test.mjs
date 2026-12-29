import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, parseTopic, screenHtml } from '../app/content.mjs';
import { checkTopic, checkPattern, checkProblem } from '../app/check.mjs';
import { createApp } from '../app/server.mjs';
import { LINES, routeFor } from '../app/public/patterns.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const good = await fs.readFile(path.join(root, 'topics/11-concurrency.md'), 'utf8');

test('the curriculum has 13 topics, each with a picture and something to teach', async () => {
  const { topics, minutes } = await load(root);
  assert.deepEqual(topics.map((t) => t.number), Array.from({ length: 13 }, (_, i) => i + 1));
  for (const t of topics) { assert.ok(t.picture, `${t.number} picture`); assert.ok(t.teach.length, `${t.number} teach`); assert.ok(minutes[t.step], `${t.number} minutes`); }
});

test('every written topic passes the checker', async () => {
  for (const t of (await load(root)).topics.filter((x) => x.raw)) assert.deepEqual(checkTopic(t.raw, { dir: path.join(root, 'topics'), drawing: t.drawing }), [], t.file);
});

test('the checker catches what a page can miss', () => {
  const has = (raw, what) => assert.ok(checkTopic(raw).some((e) => e.includes(what)), what);
  has(good.replace('**Rule:** Lock first', 'Lock first'), '"Lock" needs exactly one');
  has(good.replace('## Lock: When you', '## When you'), 'needs a short name');
  has(good.replace('| What it costs |', '| Price |'), 'What it costs');
  has(good.replace('### Now one thing changes', '### And then'), 'Now one thing changes');
  has(good.replace('```svg', '```text'), 'drawing');
  has(good + ' word'.repeat(400), 'limit is');
  has(good.replace(/^## (?!The gap)/gm, '### '), '4 to 8 parts');
  has('no top block', '---');
  const draw = (d) => checkTopic(good, { drawing: d }).join();
  assert.match(draw(''), /its own drawing/);
  assert.match(draw('<svg><g data-part="lock"/></svg>'), /one piece per part.*aria-label.*own ending/);
});

test('parts become the right HTML, and code blocks keep their # lines', () => {
  const t = parseTopic(good), html = t.screens.map(screenHtml), all = html.join('');
  assert.match(html[0], /<div class="drawing"><svg/);
  assert.match(html[0], /<table class="moments">/);
  assert.equal(all.match(/<table class="defend">/g).length, 1);
  assert.match(html.at(-1), /<table class="defend">/);
  assert.equal(all.match(/<p class="rule">/g).length, t.screens.length);
  assert.equal(parseTopic(good.replace('```sql\n', '```sql\n## not a heading\n')).screens.length, t.screens.length);
  assert.match(screenHtml({ raw: '[Holds](12-holds.md) <b>x</b>' }), /href="#\/topics\/12".*&lt;b&gt;/);
  assert.match(screenHtml({ raw: 'See [Holds](../patterns/07-hold.md).' }), /href="#\/patterns\/7"/);
  assert.equal(screenHtml({ raw: 'See [Movie](../problems/04-movie.md).' }), '<p>See <a href="#/problems/4">Movie</a>.</p>\n');
  assert.match(screenHtml({ raw: '> ==Only one== may' }), /<mark>Only one<\/mark>/);
  assert.equal(screenHtml({ raw: '### Weak: a\n\nx\n\n### Better: b\n\ny\n\n### Best here: c\n\nz' }).match(/class="step /g).length, 3);
});

test('every part has a time and a rule, and ids stay unique', () => {
  const { screens } = parseTopic(good);
  assert.equal(new Set(screens.map((s) => s.id)).size, screens.length);
  for (const s of screens) { assert.ok(s.rule, `${s.name} rule`); assert.ok(s.minutes > 0.3 && s.minutes < 3, `${s.name} ${s.minutes}`); }
});

async function running(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lld-')), file = path.join(dir, 'data', 'progress.json');
  const app = createApp({ root, file });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.address().port}`, get = async (p) => (await fetch(`${base}/api/${p}`)).json();
  const post = (body, headers = { 'Content-Type': 'application/json' }) => fetch(`${base}/api/part`, { method: 'POST', headers, body: JSON.stringify(body) });
  const done = async () => (await get('topics')).topics.find((t) => t.number === 11).parts.filter((p) => p.done).map((p) => p.id);
  try { await fn({ base, file, get, post, done, port: app.address().port }); } finally { app.closeAllConnections(); app.close(); await fs.rm(dir, { recursive: true }); }
}

test('each finished part is saved, even many at once, and can be taken back', () => running(async ({ get, post, done }) => {
  const ids = (await get('topics')).topics.find((t) => t.number === 11).parts.map((p) => p.id);
  assert.deepEqual(await done(), []);
  await Promise.all(ids.map((part) => post({ number: 11, part, done: true })));
  assert.deepEqual(await done(), ids);
  await post({ number: 11, part: ids[2], done: false });
  assert.deepEqual(await done(), ids.filter((_, i) => i !== 2));
  assert.equal((await post({ number: 11, part: 'nope', done: true })).status, 400);
  assert.equal((await post({ number: 1, part: ids[0], done: true })).status, 400);
}));

test('a topic read in the first version of the app still counts', () => running(async ({ file, post, done }) => {
  await fs.mkdir(path.dirname(file)); await fs.writeFile(file, '{"read":{"T11":"2026-12-26T10:00:00Z"}}');
  const all = await done();
  assert.equal(all.length, parseTopic(good).screens.length);
  await post({ number: 11, part: all[0], done: false });
  assert.deepEqual(await done(), all.slice(1));
}));

test('search points to the part, and the rule is not shown twice', () => running(async ({ get }) => {
  const { hits } = await get('search?q=deadlock');
  assert.deepEqual(hits.filter((h) => h.kind === 'topics').map((h) => h.title), ['When you must read several rows first']);
  assert.deepEqual((await get('search?q=')).hits, []);
  for (const p of (await get('topic?n=11')).parts) assert.doesNotMatch(p.html, /class="rule"|Rule:/);
}));

test('a damaged progress file is reported and left alone', () => running(async ({ base, file, post }) => {
  await fs.mkdir(path.dirname(file)); await fs.writeFile(file, '{oops');
  const res = await fetch(`${base}/api/topics`);
  assert.equal(res.status, 500); assert.match((await res.json()).error, /damaged/);
  await post({ number: 11, part: 'the-gap', done: true });
  assert.equal(await fs.readFile(file, 'utf8'), '{oops');
}));

test('it serves only its own pages, and only to this computer', () => running(async ({ base, post, port }) => {
  assert.equal((await fetch(base)).status, 200);
  const raw = (p, host) => new Promise((r) => http.get({ port, host: '127.0.0.1', path: p, headers: { host } }, (x) => { x.resume(); r(x.statusCode); }));
  assert.equal(await raw('/%2e%2e/server.mjs', 'localhost'), 404);
  assert.equal(await raw('/%', 'localhost'), 400);
  assert.equal(await raw('/', 'evil.example'), 403);
  assert.equal((await post({ number: 11, part: 'the-gap', done: true }, { 'Content-Type': 'text/plain' })).status, 400);
}));

const pattern = await fs.readFile(path.join(root, 'patterns/06-unique-rule-decides.md'), 'utf8');

test('the map has all 12 patterns, and every problem has a ride that calls at its stations', async () => {
  const { patterns, problems } = await load(root), all = Array.from({ length: 12 }, (_, i) => i + 1);
  assert.deepEqual(patterns.map((p) => p.number), all);
  assert.deepEqual(Object.values(LINES).flatMap((l) => l.stations).sort((a, b) => a - b), all);
  assert.equal(problems.length, 9);
  for (const q of problems) { const ride = routeFor(q.patterns); for (const n of q.patterns) assert.ok(ride.includes(n), `${q.title} misses ${n}`); }
  assert.deepEqual(routeFor([1, 6, 7, 9]), [1, 6, 7, 9]);
});

test('every written pattern passes the checker, and the checker catches what one can miss', async () => {
  for (const p of (await load(root)).patterns.filter((x) => x.raw)) assert.deepEqual(checkPattern(p.raw, { dir: path.join(root, 'patterns'), print: p.print, scene: p.switch }), [], p.file);
  const has = (raw, what) => assert.ok(checkPattern(raw).some((e) => e.includes(what)), what);
  has(pattern.replace('## Hard cases:', '## More:'), 'five parts');
  has(pattern.replace(/==/g, ''), '==marks==');
  has(pattern.replace('<!-- switch -->', ''), 'switch');
  has(pattern.replace("| Looks the same, but isn't |", '| Lunch |'), 'Looks the same');
  has(pattern.replace('```js', '```text'), 'the code (js)');
  has(pattern.replace('| What it costs |', '| Price |'), 'What it costs');
  has(pattern.replace('| Its limit |', '| Speed |'), 'Its limit'); has(pattern.replace('**The promise:**', ''), 'The promise'); has(pattern.replace('**If it stops halfway', '**If'), 'stops halfway');
  assert.match(checkPattern(pattern, { print: '', scene: '' }).join(), /own print.*needs a scene/);
});

test('patterns keep their own progress, apart from topics with the same number', () => running(async ({ get, post }) => {
  const p = await get('pattern?n=6');
  assert.ok(p.switch && p.print && p.hear);
  assert.match(p.parts[0].html, /<table class="shapes">/); assert.match(p.parts[1].html, /<table class="switch">/);
  assert.equal((await post({ kind: 'patterns', number: 6, part: 'the-clue', done: true })).status, 200);
  assert.equal((await post({ number: 6, part: 'the-clue', done: true })).status, 400);
  assert.deepEqual((await get('patterns')).patterns.find((x) => x.number === 6).parts.filter((x) => x.done).map((x) => x.id), ['the-clue']);
  assert.ok((await get('topics')).topics.find((x) => x.number === 6).parts.every((x) => !x.done));
  assert.ok((await get('search?q=one_family_per_date')).hits.some((h) => h.kind === 'patterns' && h.number === 6));
}));

test('every written problem passes the checker, and the checker catches what one can miss', async () => {
  const { problems } = await load(root), written = problems.filter((x) => x.raw), movie = written.find((x) => x.number === 4);
  assert.equal(problems.length, 9);
  for (const p of written) assert.deepEqual(checkProblem(p.raw, { dir: path.join(root, 'problems'), board: p.board }), [], p.file);
  const has = (raw, what, board = null) => assert.ok(checkProblem(raw, { board }).some((e) => e.includes(what)), what);
  has(movie.raw.replace('## Failures', '## Problems'), 'six steps');
  has(movie.raw.replace('### 24:', '### 34:'), 'outside 20 to 30');
  has(movie.raw.replace('### 24:', '### 21:'), 'must go up');
  has(movie.raw.replace('**Moving on:**', 'So:'), 'Moving on');
  has(movie.raw.replace(/^> \*Testing: All or nothing\?\*$/m, '> Hm.'), "doesn't say what it tests");
  has(movie.raw.replace(/\*\*My mistake:\*\*/g, 'Oops:'), '2 to 6 mistakes');
  has(movie.raw.replace('### The framework, filled in', '### Notes'), 'framework');
  has(movie.raw, "isn't a moment", { ...movie.board, marks: [['text', 9, 9, 'x', 2, {}]] });
  has(movie.raw, 'needs "look"', { ...movie.board, look: {} });
});

test('a problem shows its minutes and board, saves finished steps apart from topics, and can be searched', () => running(async ({ get, post }) => {
  const { problems, frame } = await get('problems'), movie = problems.find((x) => x.number === 4), m = await get('problem?n=4');
  assert.equal(frame.length, 6);
  for (const x of problems) assert.equal(x.parts.length, 6, x.title);
  const css = await fs.readFile(path.join(root, 'app/public/style.css'), 'utf8'), desks = problems.map((x) => css.match(new RegExp(`\\[data-problem="${x.number}"\\] \\{ --desk: (#\\w+)`))?.[1]);
  assert.equal(new Set(desks).size, 9, 'each problem has its own colours');
  assert.ok(m.board.marks.length > 50); assert.match(m.after, /<table>/);
  const at = m.parts.flatMap((p) => p.moments).find((x) => x.minute === 24);
  assert.match(at.html, /<q>.*<\/q>/); assert.match(at.html, /<div class="ask"><small>Interviewer<\/small>/); assert.match(at.html, /class="slip"/); assert.doesNotMatch(at.html, /==|blockquote|Rule:/);
  assert.equal((await post({ kind: 'problems', number: 4, part: 'tables', done: true })).status, 200);
  assert.deepEqual((await get('problem?n=4')).parts.filter((x) => x.done).map((x) => x.id), ['tables']);
  assert.ok((await get('topics')).topics.find((x) => x.number === 4).parts.every((x) => !x.done));
  const all = await get('framework');
  assert.equal(all.problems.length, 9); for (const x of all.problems) { assert.ok(x.answers.length === 6 && x.answers.every(Boolean), x.title); assert.equal(x.tries.length, 2, x.title); }
  const hit = (await get('search?q=taken%20for')).hits.find((h) => h.kind === 'problems');
  assert.equal(hit.part, 24);
}));

test('highlights keep their notes, in order, apart from progress, and bad ones are refused', () => running(async ({ base, file, get, post }) => {
  const send = (body, at = 'note') => fetch(`${base}/api/${at}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const mark = (id, more) => ({ id, at: '2026-12-30T01:00:00.000Z', kind: 'topics', number: 11, part: 'gap', quote: 'two requests', before: 'When ', after: ' come', notes: [], ...more });
  const part = (await get('topics')).topics.find((t) => t.number === 11).parts[0].id, one = mark('aaaaaaaa-1', { part });
  assert.deepEqual(await get('notes'), { marks: [] });
  assert.equal((await send(one)).status, 200);
  assert.equal((await send({ ...one, notes: [{ text: 'Why not a queue?' }, { text: 'It is slower.' }] })).status, 200);
  await Promise.all(Array.from({ length: 20 }, (_, i) => send(mark(`bbbbbbbb-${i}`, { kind: 'problems', number: 4, part: i % 2 ? '24' : 'after' }))));
  const { marks } = await get('notes'), mine = marks.find((m) => m.id === one.id);
  assert.equal(marks.length, 21);
  assert.deepEqual(mine.notes.map((n) => n.text), ['Why not a queue?', 'It is slower.']); assert.equal(mine.href, '#/topics/11/1'); assert.ok(mine.where);
  assert.equal(marks.find((m) => m.part === '24').href, '#/problems/4/24'); assert.match(marks.find((m) => m.part === '24').where, /^minute 24/);
  for (const bad of [{ id: '../x' }, { quote: '' }, { quote: 'x'.repeat(3001) }, { part: 'nope' }, { kind: '__proto__' }, { number: 99 }, { notes: 'hi' }, { notes: [{ text: ' ' }] }, { notes: [{ text: 'x'.repeat(5001) }] }]) assert.equal((await send(mark('cccccccc-1', { part, ...bad }))).status, 400, JSON.stringify(bad).slice(0, 60));
  assert.equal((await post({ number: 11, part, done: true })).status, 200);
  assert.equal((await send({ id: one.id }, 'note/remove')).status, 200);
  assert.equal((await get('notes')).marks.length, 20);
  assert.deepEqual(Object.keys(JSON.parse(await fs.readFile(file, 'utf8'))), ['parts'], 'progress has only progress');
  const notes = path.join(path.dirname(file), 'notes.json');
  await fs.writeFile(notes, '{oops');
  assert.match((await get('notes')).error, /notes file is damaged/); assert.equal((await send(one)).status, 500); assert.equal(await fs.readFile(notes, 'utf8'), '{oops');
  assert.ok((await get('topics')).topics.length, 'the pages still open');
}));
