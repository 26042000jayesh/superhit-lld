// The reading app. Plain Node, nothing to install:  npm start
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, screenHtml, momentHtml, movingOn, answers, FRAME } from './content.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const fail = (status, message) => Object.assign(new Error(message), { status });

export function createApp({ root = path.resolve(here, '..'), file = path.join(root, 'data', 'progress.json') } = {}) {
  let queue = Promise.resolve();
  async function progress() {
    let raw;
    try { raw = await fs.readFile(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return { parts: {} }; throw e; }
    try { return { parts: {}, ...JSON.parse(raw) }; } catch { throw fail(500, `Your progress file is damaged: ${file}. Fix it or delete it, then reload.`); }
  }
  // One save at a time, through a temporary file, so a crash never leaves half a file.
  const save = (change) => (queue = queue.catch(() => {}).then(async () => {
    const p = await progress();
    change(p);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(`${file}.tmp`, JSON.stringify(p, null, 2));
    await fs.rename(`${file}.tmp`, file);
  }));

  // A topic marked as read by the first version of the app counts as finished.
  const keyOf = (t) => `${{ patterns: 'P', problems: 'M' }[t.kind] || 'T'}${t.number}`;
  const doneAt = (p, t, part) => p.read?.[keyOf(t)] || p.parts[keyOf(t)]?.[part.id] || null;
  const plain = (raw) => raw.replace(/```svg[\s\S]*?```/g, '').replace(/<!--.*?-->/g, ' ').replace(/[`*|#>]|==/g, ' ').replace(/-{3,}/g, ' ').replace(/\s+/g, ' ').trim();
  const about = (t, p) => ({ kind: t.kind, number: t.number, title: t.title, step: t.step, picture: t.picture, question: t.question, teach: t.teach, problem: t.problem,
    parts: t.page?.screens.map((s) => ({ id: s.id, name: s.name, title: s.title, rule: s.rule, minutes: s.minutes, done: doneAt(p, t, s) })) || null, drawing: t.drawing || '', see: t.see, topics: t.topics, hear: t.page?.hear, print: t.print || '' });
  const full = (list, n, what, p) => {
    const t = list.find((x) => x.number === Number(n));
    if (!t) throw fail(404, `There is no ${what} with that number.`);
    const out = about(t, p);
    out.parts?.forEach((x, i) => { x.html = screenHtml(t.page.screens[i]).replace(/<p class="rule">[\s\S]*?<\/p>\s*/, ''); }); // the app shows the rule beside the button
    return Object.assign(out, t.switch && { switch: t.switch });
  };

  const api = {
    async 'GET /api/topics'() {
      const [{ minutes, topics }, p] = await Promise.all([load(root), progress()]);
      return { minutes, topics: topics.map((t) => about(t, p)) };
    },
    async 'GET /api/topic'(q) {
      const [{ topics }, p] = await Promise.all([load(root), progress()]);
      return full(topics, q.get('n'), 'topic', p);
    },
    async 'GET /api/patterns'() {
      const [{ patterns, problems }, p] = await Promise.all([load(root), progress()]);
      return { patterns: patterns.map((t) => about(t, p)), problems };
    },
    async 'GET /api/pattern'(q) {
      const [{ patterns }, p] = await Promise.all([load(root), progress()]);
      return full(patterns, q.get('n'), 'pattern', p);
    },
    async 'GET /api/problems'() {
      const [{ problems, patterns }, p] = await Promise.all([load(root), progress()]);
      return { frame: FRAME, problems: problems.map((t) => ({ kind: t.kind, number: t.number, title: t.title, hard: t.page?.hard || t.hard, problem: t.problem, patterns: t.patterns.map((n) => patterns.find((x) => x.number === n)).map((x) => ({ number: x.number, title: x.title })),
        board: t.board, parts: t.page?.screens.map((s) => ({ id: s.id, name: s.name, rule: s.rule, minute: s.moments[0]?.minute, done: doneAt(p, t, s) })) || null })) };
    },
    async 'GET /api/framework'() {
      const { problems, minutes } = await load(root);
      return { frame: FRAME.map((f) => ({ ...f, minutes: minutes[f.name] })), problems: problems.filter((t) => t.page).map((t) => ({ number: t.number, title: t.title, starts: t.page.screens.map((s) => s.moments[0]?.minute), ...answers(t.page.after) })) };
    },
    async 'GET /api/problem'(q) {
      const [{ problems }, p] = await Promise.all([load(root), progress()]), t = problems.find((x) => x.number === Number(q.get('n')));
      if (!t) throw fail(404, 'There is no problem with that number.');
      return { kind: t.kind, number: t.number, title: t.title, hard: t.page?.hard || t.hard, problem: t.problem, asks: t.page?.asks, board: t.board, after: t.page && screenHtml({ raw: t.page.after }),
        parts: t.page?.screens.map((s, i) => ({ id: s.id, name: s.name, ask: FRAME[i]?.ask, leave: FRAME[i]?.leave, rule: s.rule, onward: movingOn(s), done: doneAt(p, t, s), moments: s.moments.map((m) => ({ minute: m.minute, title: m.title, html: momentHtml(m.raw) })) })) || null };
    },
    async 'GET /api/search'(q) {
      const find = String(q.get('q') || '').trim().toLowerCase().slice(0, 100), hits = [];
      if (!find) return { hits };
      const { topics, patterns, problems } = await load(root);
      for (const t of [...topics, ...patterns]) for (const [i, s] of (t.page?.screens || []).entries()) {
        const text = plain(s.raw), at = text.toLowerCase().indexOf(find);
        if (at < 0 && !s.title.toLowerCase().includes(find)) continue;
        hits.push({ kind: t.kind, number: t.number, topic: t.title, part: i + 1, title: s.title, before: at < 0 ? '' : text.slice(Math.max(0, at - 60), at), match: at < 0 ? '' : text.slice(at, at + find.length), after: at < 0 ? text.slice(0, 110) : text.slice(at + find.length, at + 100) });
      }
      for (const t of problems) for (const s of t.page?.screens || []) for (const m of s.moments) {
        const text = plain(m.raw), at = text.toLowerCase().indexOf(find);
        if (at < 0 && !m.title.toLowerCase().includes(find)) continue;
        hits.push({ kind: t.kind, number: t.number, topic: t.title, part: m.minute, title: m.title, before: at < 0 ? '' : text.slice(Math.max(0, at - 60), at), match: at < 0 ? '' : text.slice(at, at + find.length), after: at < 0 ? text.slice(0, 110) : text.slice(at + find.length, at + 100) });
      }
      return { hits };
    },
    async 'POST /api/part'(b) {
      const t = (await load(root))[['patterns', 'problems'].includes(b.kind) ? b.kind : 'topics'].find((x) => x.number === b.number), part = t?.page?.screens.find((s) => s.id === b.part);
      if (!part) throw fail(400, 'That part does not exist. Reload the page.');
      await save((p) => {
        const key = keyOf(t), mine = (p.parts[key] ||= {}), now = new Date().toISOString();
        if (p.read?.[key]) { for (const s of t.page.screens) mine[s.id] ||= p.read[key]; delete p.read[key]; }
        if (b.done) mine[part.id] ||= now; else delete mine[part.id];
      });
      return { ok: true };
    },
  };

  async function body(req) {
    if (!/^application\/json/.test(req.headers['content-type'] || '')) throw fail(400, 'Send JSON.');
    let raw = '';
    for await (const c of req) { raw += c; if (raw.length > 10_000) throw fail(413, 'Too large.'); }
    try { return JSON.parse(raw) || {}; } catch { throw fail(400, 'That is not valid JSON.'); }
  }
  const send = (res, code, out, type = 'application/json; charset=utf-8') => {
    res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'" });
    res.end(typeof out === 'string' || Buffer.isBuffer(out) ? out : JSON.stringify(out));
  };

  return http.createServer(async (req, res) => {
    try {
      // Only this computer may talk to the app, even if another website tries to reach it by name.
      if (!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.host || '')) throw fail(403, 'This app only answers on localhost.');
      const url = new URL(req.url, 'http://localhost'), key = `${req.method} ${url.pathname}`;
      if (Object.hasOwn(api, key)) return send(res, 200, await api[key](req.method === 'POST' ? await body(req) : url.searchParams));
      const pub = path.join(here, 'public'), wanted = path.resolve(pub, `.${url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)}`);
      const data = req.method === 'GET' && wanted.startsWith(pub + path.sep) && await fs.readFile(wanted).catch(() => null);
      if (!data) throw fail(404, 'Not found.');
      send(res, 200, data, TYPES[path.extname(wanted)] || 'application/octet-stream');
    } catch (e) {
      if (!e.status) console.error(e);
      send(res, e.status || (e instanceof URIError ? 400 : 500), { error: e.message });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4324);
  // In a container, HOST is 0.0.0.0. The check on the address above still turns other computers away.
  const app = createApp().listen(port, process.env.HOST || '127.0.0.1', () => console.log(`Superhit LLD: http://localhost:${port}   (Ctrl+C stops it)`))
    .on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: PORT=4400 npm start` : e.message); process.exit(1); });
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { app.close(() => process.exit(0)); app.closeAllConnections(); }); // so that docker stop is quick
}
