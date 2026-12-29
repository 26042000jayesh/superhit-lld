import { LINES, lineOf, room, cloth, BLOCK, switchBox, mapHtml, mapLive } from './patterns.js';
import { problemPage, afterPage, shelf, framework } from './problems.js';
import { notebook } from './notes.js';

const main = document.getElementById('main'), q = document.getElementById('q'), nav = document.getElementById('nav');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const mins = (parts) => plural(Math.max(1, Math.round(parts.reduce((a, p) => a + p.minutes, 0))), 'minute');
const link = (t, at = '') => `#/${t.kind || 'topics'}/${t.number}${at ? `/${at}` : ''}`;

async function api(path, body) {
  let res;
  try { res = await fetch(`/api/${path}`, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
  catch { throw Object.assign(new Error("Can't reach the app. In the Superhit-LLD folder, run docker compose up -d (or npm start), then reload."), { offline: true }); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Reload the page.');
  return data;
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const keep = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* the app works without it */ } } };
const day = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const lastDay = (t) => day(t.parts.map((p) => p.done).sort().at(-1));

/** The topic's drawing. A piece is inked once its part is done. Pieces inked since you last looked draw themselves. */
function scene(t, { full = false } = {}) {
  return t.drawing ? `<div class="scene s${t.number}${full ? ' full' : ''}" data-topic="${t.number}">${t.drawing}</div>` : '';
}
function ink(t) {
  const box = main.querySelector(`.scene[data-topic="${t.number}"]`);
  if (!box) return;
  const seen = keep.get('inked') || {}, before = seen[t.number] || [];
  for (const g of box.querySelectorAll('[data-part]')) {
    const p = t.parts.find((x) => x.id === g.dataset.part), done = !!p?.done;
    g.classList.toggle('todo', !done);
    if (done && !before.includes(p.id)) { for (const el of g.querySelectorAll('path, circle, ellipse')) el.setAttribute('pathLength', 1); g.classList.add('fresh'); }
  }
  keep.set('inked', { ...seen, [t.number]: t.parts.filter((p) => p.done).map((p) => p.id) });
}

/** The checklist of parts, by name. */

const bar = (t, now) => `<nav class="ticks" aria-label="Parts of ${esc(t.title)}">${t.parts.map((p, i) => `<a class="${p.done ? 'done' : ''}${ticked === p.id ? ' just' : ''}" href="${link(t, i + 1)}"${i + 1 === now ? ' aria-current="step"' : ''}><svg viewBox="0 0 28 26" aria-hidden="true"><rect x="2" y="4" width="19" height="19" rx="3"/><path d="M5 13 L11 20 L25 3" pathLength="1"/></svg>${esc(p.name)}${p.done ? '<span class="sr">, done</span>' : ''}</a>`).join('')}</nav>`;
let ticked = '';
const undone = (t) => t.parts.filter((p) => !p.done);
const finished = (t) => t.parts && !undone(t).length;
const started = (t) => t.parts?.some((p) => p.done);
const written = (topics) => topics.filter((t) => t.parts);
/** The topic you're in the middle of, or else the first one you haven't finished. */
const nextTopic = (topics) => { const open = written(topics).filter((t) => !finished(t)); return open.find(started) || open[0] || null; };

// ---------- Home: one next step, and what you have so far ----------
async function home() {
  const { topics } = await api('topics');
  const t = nextTopic(topics), at = t ? t.parts.findIndex((p) => !p.done) : -1, p = t?.parts[at];
  const rules = written(topics).flatMap((x) => x.parts.filter((y) => y.done)), covered = written(topics).filter(finished);
  const ask = (x, state) => `<li><a href="${link(x)}"><strong>${esc(x.question)}</strong><span class="state">${state}</span></a></li>`;
  const middle = written(topics).filter((x) => started(x) && !finished(x));
  const show = t || covered.at(-1), latest = written(topics).flatMap((x) => x.parts).filter((y) => y.done).sort((a, b) => (a.done < b.done ? 1 : -1))[0];
  main.innerHTML = `<section class="hero"><div>${p ? `
      <p class="hand">${started(t) ? 'You left off on this page' : `Namaste, Jayesh. Start here: ${esc(t.title)}`}</p>
      <p class="name">${esc(p.name)}</p><h1>${esc(p.title)}</h1>
      <div class="acts"><a class="btn" href="${link(t, at + 1)}">${started(t) ? 'Keep going' : 'Start'}, ${mins([p])}</a><a class="hand" href="${link(t, 'rules')}">Just the rules</a></div>
      <p class="hand">${plural(undone(t).length, 'more part')}, ${mins(undone(t))}, and the drawing is finished.</p>`
    : `<p class="hand">Nothing is pending</p><h1>${!covered.length ? 'No pages are written yet' : covered.length === topics.length ? `All ${topics.length} topics done, Jayesh` : 'All caught up, Jayesh'}</h1>
      <div class="acts"><a class="btn" href="#/sheet">Open my sheet</a></div><p class="hand">${covered.length === topics.length ? 'Read your sheet before an interview. Then come the patterns: what to reach for when you hear a problem.' : 'New topics appear here when you reload.'}</p>`}</div>
    ${show ? scene(show, { full: finished(show) }) : ''}</section>
    ${t ? bar(t) : ''}
  <div class="two">
    <section class="note pink"><h2>My sheet</h2>
      ${latest ? `<p>${latest.rule}</p><p><a href="#/sheet">${plural(rules.length, 'rule')} so far</a></p>` : '<p>Empty for now. Each part you finish adds one rule, until you have a page to revise from before an interview.</p>'}
    </section>
    <section><h2>${covered.length ? "Questions I've covered" : middle.length ? "The question I'm working on" : 'My first question'}</h2>
      ${covered.length ? `<ul class="list">${covered.map((x) => ask(x, 'Covered')).join('')}</ul>` : ''}
      ${middle.length ? `<ul class="list soft">${middle.map((x) => ask(x, `${plural(undone(x).length, 'part')} to go`)).join('')}</ul>` : ''}
      ${!covered.length && !middle.length && t ? `<p class="quote">${esc(t.question)}</p><p>Finish ${esc(t.title)}, and it's covered.</p>` : ''}
    </section>
  </div>`;
  if (show) ink(show);
}

// ---------- One part ----------
let added = '';
const one = (kind, n) => api(`${kind === 'patterns' ? 'pattern' : 'topic'}?n=${n}`);
async function part(kind, number, at) {
  const t = await one(kind, number), printed = kind === 'patterns';
  room(kind, printed ? lineOf(number) : '');
  if (!t.parts) return overview(t);
  const i = Math.min(Math.max(at, 1), t.parts.length) - 1, p = t.parts[i], last = i === t.parts.length - 1;
  const onward = last ? link(t, 'end') : link(t, i + 2), saved = added; added = '';
  title(`${p.title}, ${t.title}`);
  main.innerHTML = `${printed ? cloth(t, ticked) : ''}<article class="page" data-note="${kind}/${number}/${p.id}">
    <div class="where"><a href="${printed ? '#/patterns' : link(t)}">${printed ? 'The map' : esc(t.title)}</a>${printed ? `<b>${esc(t.title)}</b>` : ''}<span>Part ${i + 1} of ${t.parts.length}, ${mins([p])}</span></div>
    ${bar(t, i + 1)}
    <p class="added" role="status">${saved ? `<b>On my sheet now:</b> ${saved}` : ''}</p>
    <p class="name">${esc(p.name)}</p><h1 tabindex="-1">${esc(p.title)}</h1><div class="text">${p.html}</div>
    <section class="take"><h2>The rule to keep</h2><p>${p.rule}</p>
      <div class="acts">${p.done ? `<a class="btn" href="${onward}">${last ? 'Finish' : 'Next part'}</a><button type="button" class="quiet" id="undo">Not clear yet? Take it off my sheet</button>`
        : `<button type="button" class="btn" id="got">Got it</button><a href="${onward}">Skip for now</a>`}</div>
      <p class="error" role="alert"></p></section>
    ${i ? `<p class="back"><a href="${link(t, i)}">Back to part ${i}</a></p>` : ''}</article>`;
  ticked = '';
  main.querySelectorAll('table.moments').forEach(moments);
  main.querySelectorAll('table.switch').forEach((x) => switchBox(x, t, calm.matches));
  main.querySelector('h1').focus({ preventScroll: true });
  const save = (done, then) => async (e) => {
    e.target.disabled = true;
    try { await api('part', { kind, number, part: p.id, done }); then(); }
    catch (err) { main.querySelector('.error').textContent = err.message; e.target.disabled = false; }
  };
  main.querySelector('#got')?.addEventListener('click', save(true, () => { ticked = p.id; if (!last) added = p.rule; if (last && printed) ticked = ''; location.hash = onward; }));
  main.querySelector('#undo')?.addEventListener('click', save(false, route));
}

/** The whole table is readable at once. The button walks through it one moment at a time. */
function moments(table) {
  const rows = [...table.tBodies[0].rows], button = document.createElement('button');
  let at = -1;
  button.type = 'button'; button.className = 'btn plain'; button.textContent = 'Go through it step by step';
  button.onclick = () => {
    at = at === rows.length - 1 ? -1 : at + 1;
    rows.forEach((r, k) => { r.classList.toggle('later', at >= 0 && k > at); r.classList.toggle('now', k === at); });
    button.textContent = at < 0 ? 'Go through it step by step' : at === rows.length - 1 ? 'Show it all again' : `Next moment (${at + 1} of ${rows.length})`;
  };
  table.parentElement.after(button);
}

// ---------- The end of a topic ----------
function skipped(t, left, then) {
  main.innerHTML = `<article class="page"><p class="where"><a href="${link(t)}">${esc(t.title)}</a></p>${bar(t)}
    <h1 tabindex="-1">${plural(left.length, 'part')} left in ${esc(t.title)}</h1><p class="lead">You skipped ${left.length === 1 ? 'this one' : 'these'}. Read ${left.length === 1 ? 'it' : 'them'}, and ${then}.</p>
    <ul class="list">${left.map((p) => `<li><a href="${link(t, t.parts.indexOf(p) + 1)}"><strong>${esc(p.name)}: ${esc(p.title)}</strong><span class="state">${mins([p])}</span></a></li>`).join('')}</ul>
    <div class="acts"><a class="btn" href="${t.kind === 'patterns' ? '#/patterns' : '#/'}">${t.kind === 'patterns' ? 'The map' : 'Home'}</a></div></article>`;
  main.querySelector('h1').focus({ preventScroll: true });
}
async function end(kind, number) {
  if (kind === 'patterns') return printedEnd(number);
  const { topics } = await api('topics'), t = topics.find((x) => x.number === number);
  if (!t?.parts) return overview(t);
  const left = undone(t), next = nextTopic(topics);
  title(t.title);
  if (left.length) return skipped(t, left, 'the drawing is finished');
  const claps = !!keep.get('claps');
  main.innerHTML = `<article class="finish">
    <div class="petals" aria-hidden="true"></div>
    <figure>${scene(t, { full: true })}<figcaption>${esc(t.title)}, by Jayesh</figcaption>
      <svg class="stamp" viewBox="0 0 220 220" role="img" aria-label="Stamped Shabash, ${lastDay(t)}"><circle cx="110" cy="110" r="100" stroke-width="9"/><circle cx="110" cy="110" r="83" stroke-width="3"/><text x="110" y="113" font-size="46">Shabash</text><text x="110" y="146" font-size="23">${lastDay(t)}</text></svg></figure>
    <div><h1 tabindex="-1">Shabash, Jayesh!</h1><p class="hand">${esc(t.title)} is finished. ${plural(t.parts.length, 'rule')} on your sheet, and one more question covered:</p>
      <p class="quote">${esc(t.question)}</p><p>Try answering it aloud now, without looking.</p>
      <div class="acts">${next ? `<a class="btn" href="${link(next, next.parts.findIndex((p) => !p.done) + 1)}">Next page: ${esc(next.title)}</a>` : '<a class="btn" href="#/">Home</a>'}<a class="hand" href="#/sheet">Open my sheet</a></div>
      <div class="acts small"><button type="button" class="quiet" id="again">Play it again</button><button type="button" class="quiet" id="claps" aria-pressed="${claps}">${claps ? 'Turn clapping off' : 'Turn clapping on'}</button></div></div></article>`;
  ink(t);
  const box = main.querySelector('.scene');
  const play = () => {
    if (keep.get('claps')) applause();
    if (calm.matches) return;
    const all = main.querySelector('.finish');
    all.classList.remove('go'); box?.classList.remove('play'); void all.offsetWidth; all.classList.add('go'); box?.classList.add('play');
    main.querySelector('.petals').innerHTML = Array.from({ length: 44 }, (_, i) => `<i style="left:${Math.random() * 100}%;--d:${(1.7 + Math.random() * 1.6).toFixed(2)}s;--w:${(1.7 + Math.random() * 1.5).toFixed(2)}s;--x:${Math.round(Math.random() * 120 - 60)}px;--c:${['#f59a0c', '#ffb800', '#e8590c', '#ffd34d', '#d6336c'][i % 5]}"></i>`).join('');
  };
  main.querySelector('#again').onclick = play;
  clapButton();
  main.querySelector('h1').focus({ preventScroll: true });
  play();
}

/** The end of a pattern: the block prints the whole cloth. */
async function printedEnd(number) {
  const { patterns, problems } = await api('patterns'), t = patterns.find((x) => x.number === number);
  room('patterns', lineOf(number));
  if (!t?.parts) return t ? overview(await one('patterns', number)) : one('patterns', number);
  title(t.title);
  const left = undone(t), claps = !!keep.get('claps');
  if (left.length) return skipped(t, left, 'the cloth is printed');
  const rides = problems.filter((q) => q.patterns.includes(number)), ready = (q) => q.patterns.filter((n) => finished(patterns.find((x) => x.number === n))).length;
  main.innerHTML = `<article class="printed"><div class="bolt" aria-hidden="true">${Array.from({ length: 32 }, (_, i) => `<span style="--i:${i}">${t.print}</span>`).join('')}<div class="press">${BLOCK}</div></div>
    <div class="label"><p class="hand">Printed by Jayesh, ${lastDay(t)}</p><h1 tabindex="-1">${esc(t.title)}</h1><p class="hand">Now, when you hear this, you know what to reach for:</p><p class="quote">“${esc(t.hear)}”</p>
      <p>This station is on the ride to ${rides.map((q) => `<strong>${esc(q.title)}</strong> (${ready(q)} of ${q.patterns.length} printed)`).join(', ').replace(/, (?!.*, )/, ' and ')}.</p>
      <div class="acts"><a class="btn" href="#/patterns">Back to the map</a><a class="hand" href="#/sheet">Open my sheet</a></div>
      <div class="acts small"><button type="button" class="quiet" id="again">Print it again</button><button type="button" class="quiet" id="claps" aria-pressed="${claps}">${claps ? 'Turn clapping off' : 'Turn clapping on'}</button></div></div></article>`;
  const box = main.querySelector('.printed'), play = () => { if (keep.get('claps')) applause(); if (calm.matches) return; box.classList.remove('go'); void box.offsetWidth; box.classList.add('go'); };
  main.querySelector('#again').onclick = play;
  clapButton();
  main.querySelector('h1').focus({ preventScroll: true });
  play();
}
function clapButton() {
  const clap = main.querySelector('#claps');
  clap.onclick = () => { const on = !keep.get('claps'); keep.set('claps', on); clap.setAttribute('aria-pressed', on); clap.textContent = on ? 'Turn clapping off' : 'Turn clapping on'; if (on) applause(); else hush(); };
}

/** Clapping, made from short bursts of noise, so there is no sound file. Off until you turn it on. */
let sound = null;
function hush() { sound?.close().catch(() => {}); sound = null; }
function applause() {
  hush();
  try {
    const a = (sound = new AudioContext()), out = a.createGain(), noise = a.createBuffer(1, a.sampleRate * 0.05, a.sampleRate), data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (a.sampleRate * 0.008));
    out.gain.value = 0.35; out.connect(a.destination);
    for (let i = 0; i < 190; i++) {
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), at = Math.random() * 3;
      s.buffer = noise; f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 1500; f.Q.value = 0.8;
      g.gain.value = (0.25 + Math.random() * 0.5) * Math.min(1, at * 3) * Math.min(1, (3.2 - at) / 1.2);
      s.connect(f).connect(g).connect(out); s.start(a.currentTime + 0.05 + at);
    }
  } catch { /* no sound on this computer */ }
}

// ---------- One topic at a glance, and only its rules ----------
async function overview(t) {
  title(t.title);
  room(t.kind, t.kind === 'patterns' ? lineOf(t.number) : '');
  if (!t.parts && t.kind === 'patterns') {
    main.innerHTML = `<article class="page"><p class="where"><a href="#/patterns">The map</a></p><h1>${esc(t.title)}</h1><p class="lead">${t.problem ? `This page can't be shown: ${esc(t.problem)}` : 'This station opens later.'}</p>
      <p class="hand">You'll need it when you see this:</p><p class="quote">${esc(t.see)}</p><div class="acts"><a class="btn plain" href="#/patterns">Back to the map</a></div></article>`;
    return;
  }
  if (!t.parts) {
    main.innerHTML = `<article class="page"><p class="where">${esc(t.title)}</p><h1>${esc(t.picture)}</h1>
      <p class="lead">${t.problem ? `This page can't be shown: ${esc(t.problem)}` : `This one is coming later. To have it written next, ask your tutor for <strong>topic ${t.number}</strong>.`}</p>
      <h2>It will cover</h2><ul class="plain">${t.teach.map((x) => `<li>${x}</li>`).join('')}</ul><div class="acts"><a class="btn plain" href="#/topics">All topics</a></div></article>`;
    return;
  }
  const at = t.parts.findIndex((p) => !p.done);
  main.innerHTML = `<article class="page"><p class="where"><a href="#/topics">All topics</a></p><h1>${esc(t.title)}</h1><p class="lead">${esc(t.picture)}. ${plural(t.parts.length, 'short part')}, ${mins(t.parts)} in all.</p>
    ${scene(t, { full: finished(t) })}<div class="acts"><a class="btn" href="${link(t, at < 0 ? 1 : at + 1)}">${at < 0 ? 'Read it again' : started(t) ? `Carry on with part ${at + 1}` : 'Start'}</a><a href="${link(t, 'rules')}">Read just the rules</a></div>
    <ol class="list">${t.parts.map((p, i) => `<li><a href="${link(t, i + 1)}"><span><strong>${esc(p.name)}</strong><small>${esc(p.title)}</small></span><span class="state">${p.done ? 'On my sheet' : mins([p])}</span></a></li>`).join('')}</ol></article>`;
  ink(t);
}
function rulesOnly(t) {
  if (!t.parts) return overview(t);
  title(`${t.title}, the rules`);
  main.innerHTML = `<article class="page"><p class="where"><a href="${link(t)}">${esc(t.title)}</a></p><h1>${esc(t.title)} in a minute</h1><p class="lead">The rules only. Open any of them to see why it's true.</p>
    <ol class="list">${t.parts.map((p, i) => `<li><a href="${link(t, i + 1)}"><span><strong>${p.rule}</strong><small>${esc(p.name)}</small></span></a></li>`).join('')}</ol></article>`;
}

// ---------- Problems ----------
let live = null;
const pad = notebook(main, api);
const stamp = (d) => `<svg class="stamp" viewBox="0 0 220 220" role="img" aria-label="Stamped Shabash, ${d}"><circle cx="110" cy="110" r="100" stroke-width="9"/><circle cx="110" cy="110" r="83" stroke-width="3"/><text x="110" y="113" font-size="46">Shabash</text><text x="110" y="146" font-size="23">${d}</text></svg>`;
async function problem(n, at) {
  const t = await api(`problem?n=${n}`);
  title(t.title);
  if (!t.parts) {
    main.innerHTML = `<article class="page"><p class="where"><a href="#/problems">All problems</a></p><h1>${esc(t.title)}</h1><p class="lead">${t.problem ? `This page can't be shown: ${esc(t.problem)}` : `This one is coming later. The hard part: ${esc(t.hard)}.`}</p></article>`;
    return;
  }
  document.documentElement.dataset.problem = n; // each problem has its own colours
  if (at === 'after') return afterPage(main, t, { calm, stamp, day: finished(t) ? lastDay(t) : '' });
  const all = t.parts.flatMap((p) => p.moments), open = t.parts.find((p) => !p.done) || t.parts[0];
  live = problemPage(main, t, all.some((m) => m.minute === Number(at)) ? Number(at) : open.moments[0].minute, { calm, leave: pad.leave, shown: pad.attach, go: (to) => { location.hash = `#/problems/${n}/${to}`; }, save: (part, done) => api('part', { kind: 'problems', number: n, part, done }) });
}

// ---------- My sheet ----------
async function sheet() {
  const [{ topics, minutes }, { patterns }, { problems }] = await Promise.all([api('topics'), api('patterns'), api('problems')]), mine = written(topics).filter(started), known = written(patterns).filter(started), solved = written(problems).filter(started), n = [...mine, ...known, ...solved].reduce((a, t) => a + t.parts.filter((p) => p.done).length, 0);
  title('My sheet');
  const steps = [...new Set(mine.map((t) => t.step))];
  const card = (t, said) => `<div class="card"><h3>${esc(t.title)}</h3><p class="pic">${said}</p><ul>${t.parts.map((p, i) => (p.done ? `<li><a href="${link(t, p.minute || i + 1)}">${p.rule}</a></li>` : '')).join('')}</ul></div>`;
  main.innerHTML = `<article class="sheet"><h1>My sheet</h1>
    ${n ? `<p class="lead">${plural(n, 'rule')}${mine.length ? ', in the order an interview goes' : ''}.</p><div class="acts noprint"><button type="button" class="btn" id="print">Print</button></div>
      ${steps.map((s) => `<section class="${tabName(s)}"><h2>${esc(s)}${minutes[s] ? ` <small>${minutes[s][0]} to ${minutes[s][1]} min</small>` : ''}</h2>${mine.filter((t) => t.step === s).map((t) => card(t, esc(t.picture))).join('')}</section>`).join('')}
      ${known.length ? `<section class="known"><h2>Patterns <small>When I hear this, I think of that</small></h2>${known.map((t) => card(t, `“${esc(t.hear)}”`)).join('')}</section>` : ''}
      ${solved.length ? `<section class="solved"><h2>Problems <small>What I'd do again</small></h2>${solved.map((t) => card(t, esc(t.hard))).join('')}</section>` : ''}`
    : `<p class="lead">Empty for now. Each part you finish adds one rule here. By the end, this is the page to read before an interview.</p><div class="acts"><a class="btn" href="#/">Read your first part</a></div>`}</article>`;
  main.querySelector('#print')?.addEventListener('click', () => print());
}

// ---------- All topics ----------
async function all() {
  const { topics, minutes } = await api('topics');
  title('Topics');
  const row = (t) => `<li><a class="${t.parts ? '' : 'later'}" href="${link(t)}"><span><strong>${esc(t.title)}</strong><small>${esc(t.picture)}</small></span><span class="state">${t.problem ? 'Needs a fix' : !t.parts ? 'Later' : finished(t) ? `Finished ${lastDay(t)}` : started(t) ? `${t.parts.length - undone(t).length} of ${t.parts.length} parts` : mins(t.parts)}</span></a></li>`;
  main.innerHTML = `<section class="map"><h1>Topics</h1><p class="lead">Each one is a single idea, placed where you need it in a 45-minute design.</p>
    ${[...new Set(topics.map((t) => t.step))].map((s) => `<div class="group ${tabName(s)}" id="step-${tabName(s)}"><h2>${esc(s)}${minutes[s] ? `<small>${minutes[s][0]} to ${minutes[s][1]} min</small>` : ''}</h2><ul class="list">${topics.filter((t) => t.step === s).map(row).join('')}</ul></div>`).join('')}</section>`;
}

const tabName = (step) => step.toLowerCase().replace(/\W+/g, '-');
/** The coloured dividers at the side of the notebook: the interview steps for topics, the train lines for patterns. */
let tabs = '';
async function dividers(kind) {
  if (tabs === kind) return;
  tabs = kind;
  const box = document.getElementById('dividers'), page = `#/${kind}`;
  if (kind === 'problems') { box.setAttribute('aria-label', 'Sections'); box.onclick = null; box.innerHTML = ['Topics', 'Patterns', 'Problems'].map((s) => `<a class="to-${s.toLowerCase()}" href="#/${s.toLowerCase()}"><span>${s}</span></a>`).join(''); return; }
  const list = kind === 'patterns' ? Object.entries(LINES).map(([k, l]) => [k, l.name.replace(' line', '')]) : [...new Set((await api('topics')).topics.map((t) => t.step))].map((s) => [tabName(s), s]);
  box.setAttribute('aria-label', kind === 'patterns' ? 'Train lines' : 'Interview steps');
  box.innerHTML = list.map(([k, name]) => `<a class="${k}" href="${page}" data-step="${k}"><span>${esc(name)}</span></a>`).join('');
  box.onclick = (e) => { const a = e.target.closest('a'); if (!a) return; jump = a.dataset.step; if (location.hash === page) { e.preventDefault(); land(); } };
}
async function trainMap() {
  const data = await api('patterns');
  room('patterns'); title('Patterns');
  main.innerHTML = mapHtml(data);
  mapLive(main, data, calm.matches);
}
let jump = '';
function land() { const el = jump && document.getElementById(`step-${jump}`); jump = ''; if (el) { el.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); el.classList.remove('here'); void el.offsetWidth; el.classList.add('here'); } return !!el; }

async function search(text) {
  const { hits } = await api(`search?q=${encodeURIComponent(text)}`);
  if (q.value.trim() !== text) return; // you've typed more since
  title('Search');
  main.innerHTML = `<section class="map"><h1 role="status">${hits.length ? `${plural(hits.length, 'part')} ${hits.length === 1 ? 'mentions' : 'mention'} “${esc(text)}”` : `Nothing about “${esc(text)}” yet`}</h1>
    <ul class="list">${hits.map((h) => `<li><a href="#/${h.kind}/${h.number}/${h.part}"><span><strong>${esc(h.title)}</strong><small>${esc(h.topic)}: ${h.match ? '…' : ''}${esc(h.before)}<mark>${esc(h.match)}</mark>${esc(h.after)}…</small></span></a></li>`).join('')}</ul></section>`;
}

// ---------- Moving around ----------
const title = (t) => { document.title = t ? `${t} | LLD notebook` : "Jayesh's LLD notebook"; };
async function show(hash) {
  const m = hash.match(/^#\/(topics|patterns|problems)\/(\d+)(?:\/(\w+))?$/), kind = m?.[1], n = Number(m?.[2]), at = m?.[3];
  for (const a of nav.children) { if (a.getAttribute('href') === (m ? `#/${kind}` : hash === '#/framework' ? '#/problems' : hash)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  title(''); hush(); delete document.documentElement.dataset.problem;
  room(kind || { '#/patterns': 'patterns', '#/problems': 'problems', '#/framework': 'problems' }[hash] || 'topics'); live = null;
  dividers(document.documentElement.dataset.room).catch(() => { tabs = ''; });
  try {
    if (kind === 'problems') await problem(n, at);
    else if (m && /^\d+$/.test(at)) await part(kind, n, Number(at));
    else if (at === 'end') await end(kind, n);
    else if (m) { const t = await one(kind, n), next = t.parts?.findIndex((p) => !p.done); await (at === 'rules' ? rulesOnly(t) : kind === 'patterns' && t.parts ? part(kind, n, next + 1 || 1) : overview(t)); }
    else await ({ '#/sheet': sheet, '#/topics': all, '#/patterns': trainMap, '#/problems': async () => { const d = await api('problems'); title('Problems'); shelf(main, d); }, '#/framework': async () => { const d = await api('framework'); title('A new problem'); framework(main, d); }, '#/notes': async () => { await pad.list(); title('My notes'); } }[hash] || home)();
  } catch (e) {
    main.innerHTML = `<article class="page"><h1>This page didn't load</h1><p class="lead">${esc(e.message)}</p><div class="acts"><a class="btn plain" href="#/">Home</a></div></article>`;
  }
  const landed = land();
  if (!landed) scrollTo(0, 0);
  await pad.attach();
}
/** Where a page sits in the notebook, so it turns the right way. */
const place = (hash) => { const m = hash.match(/^#\/(topics|patterns|problems)\/(\d+)(?:\/(\w+))?$/); return m ? ({ patterns: 5000, problems: 7000 }[m[1]] || 0) + Number(m[2]) * 100 + (m[3] === 'end' || m[3] === 'after' ? 99 : m[3] === 'rules' ? 0.5 : Number(m[3]) || 0) : { '#/topics': 50, '#/patterns': 5000, '#/problems': 7000, '#/framework': 7050, '#/sheet': 9000, '#/notes': 9100 }[hash] ?? 0; };
let from = null;
async function route() {
  const hash = location.hash || '#/', back = from !== null && place(hash) < place(from), turn = from !== null && from !== hash && !calm.matches && document.startViewTransition;
  from = hash; pad.leave();
  const minute = live && hash.match(/^#\/problems\/(\d+)\/(\d+)$/); // the next minute of the same problem: same page, only the notes and the board change
  if (minute && Number(minute[1]) === live.n && live.has(Number(minute[2]))) return live.at(Number(minute[2]));
  if (!turn) return show(hash);
  document.documentElement.dataset.turn = back ? 'back' : 'on';
  const t = document.startViewTransition(() => show(hash));
  t.ready.catch(() => {}); t.finished.catch(() => {});
  await t.updateCallbackDone;
}
addEventListener('hashchange', () => { q.value = ''; route(); });
q.addEventListener('input', () => { const v = q.value.trim(); (v ? search(v) : route()).catch?.(() => {}); });
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
  if (e.key === '/') { e.preventDefault(); q.focus(); }
  const button = main.querySelector({ ArrowRight: '#next', ArrowLeft: '#prev' }[e.key] || 'x');
  if (button) { button.click(); return; }
  const now = main.querySelector('.ticks [aria-current]'), to = e.key === 'ArrowRight' ? now?.nextElementSibling : e.key === 'ArrowLeft' ? now?.previousElementSibling : null;
  if (to) location.hash = to.getAttribute('href');
});
route();
