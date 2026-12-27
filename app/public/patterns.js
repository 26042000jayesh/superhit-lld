// The Patterns section: printed cloth, the switch, and the train map.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const LINES = {
  shape: { name: 'Shape line', about: 'What to store, and where', stations: [11, 2, 4, 12, 1] },
  people: { name: 'Two people line', about: 'Several people, one record', stations: [6, 7, 8, 3] },
  twice: { name: 'Twice line', about: 'Things that arrive twice, late or never', stations: [9, 10, 5] },
};
export const lineOf = (n) => Object.keys(LINES).find((k) => LINES[k].stations.includes(n));

/** Each section of the notebook has its own colours. */
export function room(kind, line = '') {
  const root = document.documentElement;
  root.dataset.room = kind; root.dataset.line = line;
}

/** The cloth at the edge of a page. One print for each part, pressed when you finish it. */
export const cloth = (t, just = '') => `<div class="cloth" aria-hidden="true"><div>${t.parts.map((p) => `<span class="${p.done ? 'done' : ''}${p.id === just ? ' just' : ''}">${t.print}${p.id === just ? BLOCK : ''}</span>`).join('')}</div></div>`;
export const BLOCK = '<svg class="block" viewBox="0 0 100 130"><path d="M38 6 Q50 -2 62 6 L64 44 H36Z" fill="#8a4b22"/><path d="M8 44 H92 V108 H8Z" fill="#a9622f"/><path d="M8 62 H92 M8 84 H92" stroke="#8a4b22" stroke-width="3"/><path d="M12 108 H88 V120 H12Z" fill="#5b2f12"/></svg>';

/** One scene, two states. The table in the page says what each state shows, so it still reads without this. */
export function switchBox(table, t, calm) {
  if (!t.switch) return;
  const states = [...table.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.innerHTML)), box = document.createElement('section');
  box.className = 'flip'; box.setAttribute('aria-label', 'Without the pattern, and with it');
  box.innerHTML = `<div class="flick" role="group">${states.map((s, i) => `<button type="button" data-to="${i}" aria-pressed="false">${s[0]}</button>`).join('')}</div>
    <div class="sw${t.number}" data-on="">${t.switch}</div><p class="tally" role="status"></p>`;
  table.parentElement.replaceWith(box);
  const scene = box.querySelector('[data-on]'), tally = box.querySelector('.tally');
  const set = (i) => {
    scene.dataset.on = i; box.dataset.state = i;
    box.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    tally.innerHTML = `<b>${states[i][1]}</b> <span>${states[i][2]}</span>`;
  };
  box.querySelector('.flick').onclick = (e) => { const b = e.target.closest('button'); if (b) set(Number(b.dataset.to)); };
  if (calm) return set(0);
  setTimeout(() => box.isConnected && scene.dataset.on === '' && set(0), 700); // everyone waits outside for a moment first
}

// ---------- The map ----------
const AT = { 11: [95, 100], 2: [298, 100], 4: [500, 100], 12: [702, 100], 1: [905, 100], 6: [905, 246], 7: [650, 246], 8: [388, 246], 3: [125, 246], 9: [650, 392], 10: [395, 392], 5: [905, 392] };
const UP = new Set([11, 4, 1, 3]), TRACKS = [[11, 2], [2, 4], [4, 12], [12, 1], [1, 6], [6, 7], [7, 8], [8, 3], [7, 9], [9, 10], [9, 5]];
const LABEL = { 7: [-84, -34] };

function ride(a, b) {
  const come = new Map([[a, null]]), queue = [a];
  for (const n of queue) for (const [x, y] of TRACKS) for (const [p, q] of [[x, y], [y, x]]) if (p === n && !come.has(q)) { come.set(q, n); queue.push(q); }
  const out = [b];
  while (come.get(out[0]) !== null) out.unshift(come.get(out[0]));
  return out;
}
const orders = (list) => (list.length < 2 ? [list] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map((r) => [x, ...r])));
/** The shortest ride that calls at every station a problem needs. */
export function routeFor(stops) {
  return orders(stops).map((o) => o.slice(1).reduce((path, n) => [...path, ...ride(path.at(-1), n).slice(1)], [o[0]])).sort((a, b) => a.length - b.length)[0];
}

export function mapHtml({ patterns, problems }) {
  const by = Object.fromEntries(patterns.map((p) => [p.number, p])), done = (p) => p.parts?.every((x) => x.done), some = (p) => p.parts?.some((x) => x.done);
  const state = (p) => (done(p) ? 'Printed' : some(p) ? `${p.parts.filter((x) => x.done).length} of ${p.parts.length} parts` : p.parts ? 'Open' : 'Later');
  const href = (p) => `#/patterns/${p.number}`;
  const station = (n) => {
    const p = by[n], [x, y] = AT[n], [dx, dy] = LABEL[n] || [0, UP.has(n) ? -38 : 50];
    return `<a class="st ${lineOf(n)}${p.parts ? ' open' : ''}${done(p) ? ' done' : ''}" href="${href(p)}" data-n="${n}" aria-label="${esc(p.title)}, ${state(p)}"><circle cx="${x}" cy="${y}" r="${done(p) ? 28 : 21}"/>${done(p) ? `<svg x="${x - 23}" y="${y - 23}" width="46" height="46" viewBox="0 0 100 100">${p.print.replace(/<\/?svg[^>]*>/g, '')}</svg>` : `<text class="no" x="${x}" y="${y + 8}">${n}</text>`}<text x="${x + dx}" y="${y + dy}">${esc(p.title)}</text></a>`;
  };
  const track = (a, b) => `<path class="${lineOf(b === 6 ? 6 : b)}" d="M${AT[a]} L${AT[b]}"/>`;
  return `<section class="local"><h1 tabindex="-1">The LLD local</h1><p class="lead">12 stations, one pattern each. Every design problem is a ride through some of them.</p>
    <div class="scroll"><svg class="tracks" viewBox="0 0 1040 458" role="group" aria-label="A train map of the 12 patterns"><g class="route"></g><g class="rails">${TRACKS.map(([a, b]) => track(a, b)).join('')}</g>
      <text class="lname shape" x="601" y="84">Shape line</text><text class="lname people" x="272" y="230">Two people line</text><text class="lname twice" x="778" y="376">Twice line</text>
      ${Object.keys(AT).map((n) => station(Number(n))).join('')}<g class="train" hidden><path d="M-19 -13 h30 q9 0 9 10 v13 h-39z"/><path class="win" d="M-13 -7 h9 v8 h-9z M0 -7 h9 v8 h-9z"/></g></svg></div>
    <p class="ride" role="status"></p><h2>Where do you want to go?</h2><div class="tickets">${problems.map((q) => `<button type="button" aria-pressed="false" data-stops="${q.patterns}"><b>${esc(q.title)}</b><span>${q.patterns.filter((n) => done(by[n])).length} of ${q.patterns.length} stations printed</span></button>`).join('')}</div>
    ${Object.entries(LINES).map(([k, l]) => `<div class="group ${k}" id="step-${k}"><h2>${l.name}<small>${l.about}</small></h2><ul class="list">${l.stations.map((n) => by[n]).map((p) => `<li><a class="${p.parts ? '' : 'later'}" href="${href(p)}"><span><strong>${esc(p.title)}</strong><small>${esc(p.see)}</small></span><span class="state">${state(p)}</span></a></li>`).join('')}</ul></div>`).join('')}</section>`;
}

export function mapLive(main, { patterns, problems }, calm) {
  const svg = main.querySelector('.tracks'), layer = svg.querySelector('.route'), train = svg.querySelector('.train'), said = main.querySelector('.ride');
  const buttons = [...main.querySelectorAll('.tickets button')], name = (n) => patterns.find((p) => p.number === n).title;
  let trip = null;
  buttons.forEach((b, i) => { b.onclick = () => {
    const on = b.getAttribute('aria-pressed') !== 'true', stops = b.dataset.stops.split(',').map(Number), path = routeFor(stops);
    buttons.forEach((x) => x.setAttribute('aria-pressed', x === b && on));
    trip?.cancel(); train.setAttribute('hidden', '');
    svg.querySelectorAll('.st').forEach((s) => s.classList.toggle('off', on && !stops.includes(Number(s.dataset.n))));
    layer.innerHTML = on ? `<path d="M${path.map((n) => AT[n]).join(' L')}"/>${stops.map((n) => `<circle cx="${AT[n][0]}" cy="${AT[n][1]}" r="38"/>`).join('')}` : '';
    said.innerHTML = on ? `<strong>${esc(problems[i].title)}:</strong> ${esc(problems[i].hard)}. It stops at ${path.filter((n, k) => stops.includes(n) && path.indexOf(n) === k).map(name).map(esc).join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : '';
    if (!on || calm) return;
    train.removeAttribute('hidden');
    const legs = path.slice(1).map((n, k) => Math.hypot(AT[n][0] - AT[path[k]][0], AT[n][1] - AT[path[k]][1])), all = legs.reduce((x, y) => x + y, 0);
    let gone = 0;
    trip = train.animate(path.map((n, k) => { gone += k ? legs[k - 1] : 0; return { transform: `translate(${AT[n][0]}px, ${AT[n][1]}px)`, offset: gone / all }; }), { duration: Math.min(5200, 900 + all * 3), easing: 'ease-in-out', fill: 'both' });
    trip.onfinish = () => train.setAttribute('hidden', '');
  }; });
}
