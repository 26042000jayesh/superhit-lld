// The Problems section: the candidate's notes, minute by minute, with a whiteboard that always shows what's been written so far.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const INK = { red: 'r', blue: 'b', green: 'g' };

/** Boxes and lines wobble a little, always in the same way, so the board looks the same each time you come back. */
function hand(seed) {
  let n = seed || 1;
  const off = () => (n = (n * 16807) % 2147483647) / 2147483647 - 0.5, j = (v, by = 5) => (v + off() * by).toFixed(1);
  return { turn: () => (off() * 1.8).toFixed(2), box: (x, y, w, h) => `M${j(x)} ${j(y)}Q${x + w / 2} ${j(y, 7)} ${j(x + w)} ${j(y)}Q${j(x + w, 6)} ${y + h / 2} ${j(x + w)} ${j(y + h)}Q${x + w / 2} ${j(y + h, 7)} ${j(x)} ${j(y + h)}Q${j(x, 6)} ${y + h / 2} ${j(x + 1)} ${j(y - 3)}` };
}

/** One mark: ["text", x, y, words, minute, options], ["box", x, y, w, h, minute, options] or ["line", path, minute, options]. */
export function parts(m) {
  const o = m.at(-1), at = m.at(-2);
  return { kind: m[0], at, wiped: o.wiped ?? Infinity, crossed: o.crossed ?? Infinity, words: m[0] === 'text' ? m[3] : '', o };
}

export function drawBoard(box, board, label = 'The whiteboard') {
  const pen = hand(7);
  box.innerHTML = `<div class="wb-frame"><svg class="wb" viewBox="0 0 ${board.size.join(' ')}" role="img" aria-label="${esc(label)}">${board.marks.map((m) => {
    const { kind, o } = parts(m);
    const shape = kind === 'text' ? `<text x="${m[1]}" y="${m[2]}" font-size="${o.size || 22}"${o.bold ? ' font-weight="700"' : ''} transform="rotate(${pen.turn()} ${m[1]} ${m[2]})">${esc(m[3])}</text>`
      : `<path pathLength="1" d="${kind === 'box' ? pen.box(m[1], m[2], m[3], m[4]) : esc(m[1])}"/>`;
    return `<g class="${INK[o.ink] || 'k'} ${kind}">${shape}</g>`;
  }).join('')}</svg></div><div class="wb-tray" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>`;
  const svg = box.querySelector('svg'), marks = [...svg.querySelectorAll('g')].map((g, i) => ({ g, ...parts(board.marks[i]) }));
  const cut = () => { for (const { g, crossed } of marks) {
    if (crossed === Infinity || g.querySelector('.cut')) continue;
    const b = g.firstChild.getBBox(), y = b.y + b.height * 0.55;
    if (b.width) g.insertAdjacentHTML('beforeend', `<path class="cut" pathLength="1" d="M${b.x - 5} ${y + 3}Q${b.x + b.width * 0.3} ${y - 7} ${b.x + b.width * 0.55} ${y + 1}T${b.x + b.width + 7} ${y - 3}"/>`);
  } };
  document.fonts.ready.then(cut);
  /** The board at one minute. With `live`, the new marks are written while you watch. */
  const at = (minute, live = false) => {
    cut();
    let wait = 0;
    for (const { g, at: from, wiped, crossed, kind } of marks) {
      const fresh = live && from === minute;
      g.classList.toggle('on', from <= minute && minute < wiped); g.classList.toggle('gone', minute >= wiped);
      g.classList.toggle('struck', crossed <= minute); g.classList.toggle('write', fresh); g.classList.toggle('strike', live && crossed === minute);
      if (fresh) { g.style.setProperty('--d', `${wait.toFixed(2)}s`); wait += kind === 'text' ? 0.2 : 0.11; }
    }
    svg.setAttribute('aria-label', `${label} at minute ${minute}. ${marks.filter((m) => m.at === minute && m.words).map((m) => m.words).join('; ') || 'Nothing new'}`);
  };
  const look = (view) => svg.setAttribute('viewBox', (view || [0, 0, ...board.size]).join(' '));
  return { at, look };
}

const stepOf = (t, i) => t.parts.findIndex((p) => p.moments.some((m) => m.minute === t.parts.flatMap((x) => x.moments)[i].minute));
export const lastMinute = (t) => t.parts.at(-1).moments.at(-1).minute;

/** The problem page. `save(part, done)` stores a finished step, `go(minute or 'after')` changes the address. */
export function problemPage(main, t, minute, { calm, save, go, leave, shown }) {
  const all = t.parts.flatMap((p) => p.moments), small = matchMedia('(max-width: 900px)');
  main.innerHTML = `<article class="prob" data-n="${t.number}">
    <div class="where"><a href="#/problems">All problems</a><b>${esc(t.title)}</b><a href="#/problems/${t.number}/after">The finished design</a></div>
    <nav class="clock" aria-label="The 45 minutes">${t.parts.map((p, i) => { const from = i ? [0, 5, 12, 20, 30, 40][i] : 0, to = [5, 12, 20, 30, 40, 45][i]; return `<div style="flex:${Math.max(to - from, p.moments.length * 1.9)}"><b>${esc(p.name)}<span class="tick" hidden> ✓</span></b><span>${p.moments.map((m) => `<button type="button" data-at="${m.minute}" aria-label="Minute ${m.minute}: ${esc(m.title)}">${m.minute}</button>`).join('')}</span></div>`; }).join('')}</nav>
    <div class="duo"><section class="mine"><div class="notes"></div><div class="acts"><button type="button" class="btn plain" id="prev">Back</button><button type="button" class="btn" id="next"></button><button type="button" class="quiet" id="undo" hidden>Take it off my sheet</button></div><p class="error" role="alert"></p></section>
      <section class="side" aria-label="Whiteboard"><div class="board"></div><button type="button" class="quiet" id="size"></button></section></div></article>`;
  const $ = (s) => main.querySelector(s), page = $('.prob'), board = drawBoard($('.board'), t.board), notes = $('.notes'), next = $('#next');
  let i = 0, wide = false;
  const size = () => {
    const near = small.matches && !wide;
    page.classList.toggle('big', wide && !small.matches);
    board.look(near ? t.board.look[all[i].minute] : null);
    $('#size').textContent = small.matches ? (wide ? 'Look closer' : 'See the whole board') : wide ? 'Put the board beside my notes' : 'Make the board bigger';
  };
  function at(minute, live = false) {
    leave();
    i = Math.max(0, all.findIndex((m) => m.minute === minute));
    const m = all[i], k = stepOf(t, i), p = t.parts[k], first = p.moments[0] === m, last = p.moments.at(-1) === m, end = i === all.length - 1;
    notes.innerHTML = `<p class="hand">Minute ${m.minute}, ${esc(p.name)}</p>${first ? `<p class="self">I ask myself: ${esc(p.ask)}</p>` : ''}<h1 tabindex="-1">${esc(m.title)}</h1>${m.html}
      ${last ? `<div class="keep"><p class="hand">✓ I have ${esc(p.leave)}</p>${p.onward ? `<p>${p.onward}</p>` : ''}<h2>The rule to keep</h2><p class="rule-line">${p.rule}</p></div>` : ''}`;
    notes.dataset.note = `problems/${t.number}/${m.minute}`; shown();
    board.at(m.minute, live); size();
    next.textContent = end ? (p.done ? 'See the finished design' : 'Got it, show the finished design') : last && !p.done ? `Got it, on to ${t.parts[k + 1].name}` : 'Next';
    $('#prev').disabled = i === 0; $('#undo').hidden = !(last && p.done); $('.error').textContent = '';
    main.querySelectorAll('.clock button').forEach((b, x) => { b.classList.toggle('past', x < i); if (x === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    main.querySelectorAll('.tick').forEach((x, y) => { x.hidden = !t.parts[y].done; });
    const now = $('.clock [aria-current]'), row = $('.clock');
    row.scrollLeft += now.getBoundingClientRect().left - row.getBoundingClientRect().left - row.clientWidth / 2;
    notes.querySelector('h1').focus({ preventScroll: true });
    const top = $('.duo').getBoundingClientRect().top;
    if (top < 0) scrollBy(0, top - 10);
  }
  next.onclick = async () => {
    const k = stepOf(t, i), p = t.parts[k], last = p.moments.at(-1) === all[i], to = i === all.length - 1 ? 'after' : all[i + 1].minute;
    if (last && !p.done) {
      next.disabled = true;
      try { await save(p.id, true); p.done = new Date().toISOString(); } catch (e) { $('.error').textContent = e.message; return; } finally { next.disabled = false; }
    }
    go(to);
  };
  $('#prev').onclick = () => go(all[i - 1].minute);
  $('#undo').onclick = async () => { const p = t.parts[stepOf(t, i)]; try { await save(p.id, false); p.done = null; at(all[i].minute); } catch (e) { $('.error').textContent = e.message; } };
  $('.clock').onclick = (e) => { const b = e.target.closest('button'); if (b) go(Number(b.dataset.at)); };
  $('#size').onclick = () => { wide = !wide; size(); };
  small.onchange = () => { if (page.isConnected) { wide = false; size(); } };
  at(minute, !calm.matches);
  let was = minute;
  return { n: t.number, has: (m) => page.isConnected && all.some((x) => x.minute === m), at: (m) => { const on = all.findIndex((x) => x.minute === m) === all.findIndex((x) => x.minute === was) + 1; was = m; at(m, on && !calm.matches); } };
}

/** The last page: the finished board, which can play all 45 minutes, then the framework and the code. */
export function afterPage(main, t, { calm, stamp, day }) {
  const left = t.parts.filter((p) => !p.done), all = t.parts.flatMap((p) => p.moments.map((m) => ({ ...m, step: p.name })));
  main.innerHTML = `<article class="page after"><div class="where"><a href="#/problems/${t.number}/${lastMinute(t)}">Back to minute ${lastMinute(t)}</a><b>${esc(t.title)}</b><a href="#/problems">All problems</a></div>
    <h1 tabindex="-1">${left.length ? 'The finished design' : `Shabash! ${esc(t.title)} is done`}</h1>
    <p class="lead">${left.length ? `Not on your sheet yet: ${left.map((p) => `<a href="#/problems/${t.number}/${p.moments[0].minute}">${esc(p.name)}</a>`).join(', ')}.` : 'Six steps, one board. Here it is as it was when the time was up.'}</p>
    <figure class="final"><div class="board"></div>${left.length ? '' : stamp(day)}</figure>
    <div class="acts"><button type="button" class="btn" id="play">Play the 45 minutes in ${Math.round(all.length * 0.95)} seconds</button><p class="hand" id="said" role="status"></p></div>
    <div class="text" data-note="problems/${t.number}/after">${t.after}</div>
    <div class="acts"><a class="btn" href="#/problems">All problems</a><a class="hand" href="#/sheet">Open my sheet</a></div></article>`;
  const board = drawBoard(main.querySelector('.board'), t.board), said = main.querySelector('#said'), play = main.querySelector('#play'), name = play.textContent;
  board.at(lastMinute(t));
  let timer = 0;
  const stop = () => { clearInterval(timer); timer = 0; play.textContent = name; said.textContent = ''; board.at(lastMinute(t)); };
  play.onclick = () => {
    if (timer) return stop();
    let k = 0;
    const tick = () => { if (!play.isConnected) return clearInterval(timer); if (k === all.length) return stop(); said.textContent = `Minute ${all[k].minute}, ${all[k].step}: ${all[k].title}`; board.at(all[k++].minute, !calm.matches); };
    play.textContent = 'Stop'; timer = setInterval(tick, 950); tick();
    main.querySelector('.final').scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
  };
  main.querySelector('h1').focus({ preventScroll: true });
}

/** The shelf: one small board for each problem, written as far as you've read. */
export function shelf(main, { problems }) {
  const read = (t) => t.parts?.filter((p) => p.done).length || 0;
  const next = (t) => t.parts.find((p) => !p.done)?.minute;
  main.innerHTML = `<section class="shelf"><h1 tabindex="-1">Nine interviews</h1><p class="lead">You're the candidate. Read what I think, what I say, where I go wrong, and what's on the board at every minute. The six questions are the same each time.</p>
    <div class="acts"><a class="btn" href="#/framework">Start a new problem</a><span class="hand">The six questions, with all nine answers side by side</span></div>
    <ol>${problems.map((t) => { const n = read(t), all = t.parts?.length, inside = `<span class="board"></span><strong>${t.number}. ${esc(t.title)}</strong><small>${esc(t.hard)}</small><span class="state">${t.problem ? `Needs a fix: ${esc(t.problem)}` : !t.parts ? 'Later' : n === all ? 'Finished' : n ? `${n} of ${all} steps` : 'Ready to read'}</span>`;
      return `<li data-problem="${t.number}">${t.parts ? `<a href="#/problems/${t.number}/${n === all ? 'after' : next(t)}">${inside}</a>` : `<div class="later">${inside}</div>`}</li>`; }).join('')}</ol></section>`;
  problems.forEach((t, k) => {
    const box = main.querySelectorAll('.shelf .board')[k], begun = t.board && read(t);
    const board = drawBoard(box, begun ? t.board : { size: [1000, 640], marks: [['text', 60, 150, t.title, 1, { size: 96 }]] }, t.title);
    if (!begun) return board.at(1);
    const after = t.parts[t.parts.findLastIndex((p) => p.done) + 1]; // the step after the last one you finished
    board.look([0, 0, t.board.size[0], 640]); board.at(after ? after.minute - 1 : 1000);
  });
}

/** For a problem you've never seen: the six questions, how the nine answered them, and something to try. */
export function framework(main, { frame, problems }) {
  main.innerHTML = `<article class="fresh-start"><div class="where"><a href="#/problems">All problems</a></div><h1 tabindex="-1">A problem I've never seen</h1>
    <p class="lead">Ask the same six questions, in this order. Then look for the answer below that sounds closest to yours. A clinic's appointment is close to a cinema seat.</p>
    <nav class="six" aria-label="The six questions">${frame.map((f) => `<a href="#/framework" data-to="${f.id}"><b>${esc(f.name)}</b><span>${f.minutes[0]} to ${f.minutes[1]} min</span></a>`).join('')}</nav>
    ${frame.map((f, i) => `<section id="q-${f.id}"><h2>${esc(f.name)}: ${esc(f.ask)}</h2><p class="hand">I leave with ${esc(f.leave)}</p>
      <dl>${problems.map((p) => `<div><dt data-problem="${p.number}"><a href="#/problems/${p.number}/${p.starts[i]}">${esc(p.title)}</a></dt><dd>${p.answers[i]}</dd></div>`).join('')}</dl></section>`).join('')}
    <section><h2>Now try one</h2><p>A blank page, a pen, and 45 minutes. There are no answers here. If you get stuck, open the problem beside it.</p>
      <dl>${problems.map((p) => p.tries.map((t) => `<div><dt data-problem="${p.number}"><a href="#/problems/${p.number}/after">Close to ${esc(p.title)}</a></dt><dd>${t}</dd></div>`).join('')).join('')}</dl></section></article>`;
  main.querySelector('.six').onclick = (e) => { const a = e.target.closest('a'); if (a) { e.preventDefault(); main.querySelector(`#q-${a.dataset.to}`).scrollIntoView({ block: 'start' }); } };
}
