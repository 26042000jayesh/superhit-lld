// Highlights, and what you write under them. One colour. A highlight can hold several notes: a question today, its answer next week.
const SKIP = '.jot, .acts, .where, .ticks, .added, .error, .back, .flip, button, nav, svg, textarea';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tidy = (s) => s.replace(/\s+/g, ' ').trim();

/** Every piece of text on the page that can be highlighted, and all of it as one string. */
function words(root) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const list = []; let text = '', n;
  while ((n = walk.nextNode())) { list.push({ n, at: text.length }); text += n.data; }
  return { list, text };
}

/** Where a highlight is now. The words around it decide, if its own words appear more than once. */
export function find(text, { quote, before, after }) {
  let best = -1, most = -1;
  for (let i = text.indexOf(quote); i >= 0; i = text.indexOf(quote, i + 1)) {
    const b = text.slice(0, i), a = text.slice(i + quote.length);
    let same = 0;
    while (same < before.length && b.at(-1 - same) === before.at(-1 - same)) same++;
    for (let k = 0; k < after.length && a[k] === after[k]; k++) same++;
    if (same > most) { most = same; best = i; }
  }
  return best;
}

export function notebook(main, api) {
  let marks = null, root = null, open = null, jump = null, lost = [], turn = 0, over = null; // open: { id, at (which note, or -1 for a new one), text }
  const load = async (again) => (marks = !marks || again ? (await api('notes')).marks : marks);
  const mine = () => marks.filter((m) => `${m.kind}/${m.number}/${m.part}` === root?.dataset.note);
  const spots = (id) => [...root.querySelectorAll(`mark.hl[data-id="${id}"]`)];

  const pen = Object.assign(document.createElement('button'), { type: 'button', className: 'pen', textContent: 'Highlight', hidden: true });
  const says = Object.assign(document.createElement('p'), { className: 'says' }); says.setAttribute('role', 'alert');
  document.body.append(pen, says);
  let quiet = 0;
  const say = (text) => { says.textContent = text; clearTimeout(quiet); quiet = setTimeout(() => { says.textContent = ''; }, 7000); };
  const bare = ({ id, at, kind, number, part, quote, before, after, notes }) => ({ id, at, kind, number, part, quote, before, after, notes });
  let line = Promise.resolve(); // one request at a time, so an older save never lands on a newer one
  const send = (path, body) => (line = line.catch(() => {}).then(() => api(path, body())));
  const store = async (m) => { m.unsaved = true; await send('note', () => bare(m)); delete m.unsaved;
    if (waiting) { if (marks.some((x) => x.unsaved)) keep(); else { waiting = false; say('Saved.'); } } };

  function paint(m) {
    const { list, text } = words(root), from = find(text, m), to = from + m.quote.length;
    if (from < 0) return false;
    let first = true, any = false;
    for (const { n, at } of list) {
      const a = Math.max(from, at) - at, b = Math.min(to, at + n.data.length) - at;
      if (a >= b || !n.data.slice(a, b).trim()) continue;
      const r = document.createRange(), el = document.createElement('mark');
      r.setStart(n, a); r.setEnd(n, b); el.className = 'hl'; el.dataset.id = m.id;
      any = true;
      if (first && !n.parentElement.closest('a')) { el.tabIndex = 0; el.setAttribute('role', 'button'); el.setAttribute('aria-label', `Highlight: ${tidy(m.quote)}`); first = false; }
      r.surroundContents(el);
    }
    return any;
  }
  function unpaint(id) { for (const el of spots(id)) { const up = el.parentNode; el.replaceWith(...el.childNodes); up.normalize(); } }

  const editor = (text) => `<textarea rows="3" maxlength="5000" aria-label="Your note" placeholder="A question, a thought, an answer…">${esc(text)}</textarea>
    <div class="row"><button type="button" class="btn" data-do="done">${text.trim() ? 'Save' : 'Done'}</button><button type="button" class="quiet" data-do="remove">Remove highlight</button></div>`;
  function jot(m) {
    const on = open?.id === m.id;
    const linked = spots(m.id).length > 0 && spots(m.id).every((x) => x.closest('a')); // pressing a link follows it, so its highlight gets its buttons here
    if (!m.notes.length && !on && !linked) return null;
    const el = document.createElement('div');
    el.className = `jot${on ? ' open' : ''}`; el.dataset.id = m.id; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'My notes on this highlight');
    el.innerHTML = m.notes.map((n, i) => (on && open.at === i ? editor(open.text) : `<button type="button" class="said" data-do="edit" data-at="${i}" title="Change this note">${esc(n.text)}</button>`)).join('')
      + (on ? (open.at === -1 ? editor(open.text) : '') : `<div class="row${m.notes.length && !linked ? ' more' : ''}"><button type="button" class="quiet" data-do="add">${m.notes.length ? 'Add to this' : 'Add a note'}</button>${linked ? '<button type="button" class="quiet" data-do="remove">Remove highlight</button>' : ''}</div>`);
    return el;
  }
  /** Draw every note again, each under the paragraph, list item, table or box where its highlight ends. */
  function draw(focus) {
    root.querySelectorAll('.jot').forEach((x) => x.remove());
    root.querySelector('.old')?.remove();
    const order = [...new Set([...root.querySelectorAll('mark.hl')].map((x) => x.dataset.id))], under = new Map();
    for (const id of order) {
      const m = marks.find((x) => x.id === id), el = m && jot(m);
      if (!el) continue;
      const end = spots(id).at(-1), box = end.closest('.scroll, .take, .keep, .ask, blockquote, pre'), li = box ? null : end.closest('li'), home = box || li || end.closest('p, h1, h2, h3, h4, figcaption') || end;
      if (li) li.append(el); else (under.get(home) || home).after(el);
      under.set(home, el);
    }
    number();
    if (lost.length) {
      const el = document.createElement('section'); el.className = 'old';
      el.innerHTML = '<h2>Notes on words that have changed</h2>';
      for (const m of lost) { const p = document.createElement('p'); p.textContent = tidy(m.quote); el.append(p, jot(m) || ''); if (!m.notes.length && open?.id !== m.id) el.insertAdjacentHTML('beforeend', `<div class="jot" data-id="${m.id}"><button type="button" class="quiet" data-do="remove">Remove highlight</button></div>`); }
      root.append(el);
    }
    const area = focus && root.querySelector('.jot textarea');
    if (area) { grow(area); area.focus({ preventScroll: true }); area.setSelectionRange(area.value.length, area.value.length); const r = area.getBoundingClientRect(); if (r.bottom + 80 > innerHeight || r.top < 0) area.scrollIntoView({ block: 'center' }); }
  }
  /** 1, 2, 3 down the page, on each note and at the end of its highlight. A highlight with no note has no number. */
  function number() {
    root.querySelectorAll('mark.hl[data-n]').forEach((x) => { delete x.dataset.n; });
    let n = 0;
    for (const el of root.querySelectorAll('.jot')) {
      const { id } = el.dataset;
      if (!el.querySelector('.said, textarea')) continue;
      el.dataset.n = ++n; el.setAttribute('aria-label', `My notes on highlight ${n}`);
      const all = spots(id); all.at(-1).dataset.n = n;
      all.find((x) => x.tabIndex === 0)?.setAttribute('aria-label', `Highlight ${n}: ${tidy(marks.find((x) => x.id === id).quote)}`);
    }
    light();
  }
  /** Point at a highlight or its note, and both light up. So does the one being written. */
  function light() {
    const id = over || open?.id;
    root?.querySelectorAll('mark.hl, .jot[data-n]').forEach((x) => x.classList.toggle('lit', x.dataset.id === id && !!root.querySelector(`.jot[data-n][data-id="${id}"]`)));
  }
  const grow = (a) => { a.style.height = 'auto'; a.style.height = `${a.scrollHeight + 4}px`; };

  /** Put what's in the box into the notes. An emptied note is removed. Returns what still has to be saved. */
  function take() {
    const m = open && marks.find((x) => x.id === open.id);
    if (!m) return null;
    const text = open.text.trim(), old = m.notes[open.at];
    if (text === (old?.text ?? '')) return null;
    if (!text) { m.notes.splice(open.at, 1); open.at = -1; }
    else if (old) old.text = text;
    else open.at = m.notes.push({ text, at: new Date().toISOString() }) - 1;
    return m;
  }
  let again = 0, waiting = false;
  /** The app isn't running: keep everything on the page, and try again until it is. */
  function waits(e) {
    if (!e.offline) return say(`Not saved: ${e.message}`);
    says.textContent = 'Not saved yet, because the app isn’t running. Keep this page open and start the app.'; clearTimeout(quiet); clearTimeout(again);
    waiting = true; again = setTimeout(keep, 4000);
  }
  const keep = async () => { const m = take() || marks?.find((x) => x.unsaved); if (!m) return true; try { await store(m); return true; } catch (e) { waits(e); return false; } };
  const show = async (id, at = -1) => { await keep(); const m = marks.find((x) => x.id === id); if (!m || !root) return; open = { id, at, text: at < 0 ? '' : m.notes[at].text }; draw(true); };

  // ---------- Selecting ----------
  let held = null;
  function picked() {
    const s = getSelection();
    if (!root?.isConnected || !s.rangeCount || s.isCollapsed) return null;
    const r = s.getRangeAt(0), { list, text } = words(root);
    let from = -1, to = -1;
    for (const { n, at } of list) {
      if (!r.intersectsNode(n)) continue;
      const a = n === r.startContainer ? r.startOffset : 0, b = n === r.endContainer ? r.endOffset : n.data.length;
      if (a >= b) continue;
      if (from < 0) from = at + a;
      to = at + b;
    }
    if (from < 0) return null;
    while (from < to && /\s/.test(text[from])) from++;
    while (to > from && /\s/.test(text[to - 1])) to--;
    return to - from < 2 ? null : { quote: text.slice(from, to), before: text.slice(Math.max(0, from - 40), from), after: text.slice(to, to + 40), box: r.getBoundingClientRect() };
  }
  function offer() {
    const p = held = picked();
    pen.hidden = !p;
    if (!p) return;
    pen.style.left = `${Math.max(60, Math.min(document.documentElement.clientWidth - 60, p.box.left + p.box.width / 2)) + scrollX}px`;
    pen.style.top = `${(p.box.top > 60 && !matchMedia('(pointer: coarse)').matches ? p.box.top - 52 : p.box.bottom + 12) + scrollY}px`;
  }
  async function highlight() {
    const p = picked() || held; // a tap can drop the selection just before it lands
    pen.hidden = true; held = null;
    if (!p) return;
    if (p.quote.length > 3000) return say('That’s a lot of text. Highlight up to about 500 words at a time.');
    const [kind, number, part] = root.dataset.note.split('/'), same = mine().find((m) => m.quote === p.quote && m.before === p.before);
    getSelection().removeAllRanges();
    if (same) return show(same.id);
    await keep();
    const m = { id: crypto.randomUUID(), at: new Date().toISOString(), kind, number: Number(number), part, quote: p.quote, before: p.before, after: p.after, notes: [] };
    marks.unshift(m);
    paint(m); open = { id: m.id, at: -1, text: '' }; draw(true);
    try { await store(m); } catch (e) { if (e.offline) return waits(e); marks = marks.filter((x) => x !== m); if (root.isConnected) { unpaint(m.id); open = null; draw(); } say(`Not saved: ${e.message}`); }
  }
  async function remove(id) {
    const m = marks.find((x) => x.id === id);
    open = null;
    try { await send('note/remove', () => ({ id })); } catch (e) { return say(`Not removed: ${e.message}`); }
    marks = marks.filter((x) => x.id !== id); lost = lost.filter((x) => x.id !== id); unpaint(id); draw();
    says.textContent = 'Highlight removed. ';
    const back = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Undo' }), at = root;
    back.onclick = async () => { says.textContent = ''; marks.unshift(m); try { await store(m); } catch (e) { return say(`Not saved: ${e.message}`); } if (at === root && root.isConnected) { if (!paint(m)) lost.push(m); draw(); } };
    says.append(back); clearTimeout(quiet); quiet = setTimeout(() => { says.textContent = ''; }, 9000);
  }

  let soon = 0;
  document.addEventListener('selectionchange', () => { clearTimeout(soon); soon = setTimeout(offer, 180); });
  addEventListener('resize', () => { pen.hidden = true; });
  pen.addEventListener('pointerdown', (e) => e.preventDefault()); // keep the words selected
  pen.onclick = highlight;
  main.addEventListener('click', async (e) => {
    if (!root?.contains(e.target)) return;
    const b = e.target.closest('.jot [data-do]'), id = e.target.closest('[data-id]')?.dataset.id;
    if (b) {
      const what = b.dataset.do;
      if (what === 'edit') return show(id, Number(b.dataset.at));
      if (what === 'add') return show(id);
      if (what === 'remove') return remove(id);
      if (await keep()) { open = null; draw(); spots(id)[0]?.focus({ preventScroll: true }); }
      return;
    }
    if (e.target.closest('mark.hl') && !e.target.closest('a') && getSelection().isCollapsed) show(id);
  });
  const point = (e) => { const id = e.target.closest?.('mark.hl, .jot')?.dataset.id || null; if (root && id !== over) { over = id; light(); } };
  main.addEventListener('mouseover', point); main.addEventListener('focusin', point);
  main.addEventListener('mouseleave', () => { over = null; light(); });
  main.addEventListener('input', (e) => { if (!open || !e.target.matches('.jot textarea')) return; open.text = e.target.value; grow(e.target); e.target.closest('.jot').querySelector('[data-do="done"]').textContent = open.text.trim() ? 'Save' : 'Done'; });
  main.addEventListener('focusout', (e) => { if (e.target.matches('.jot textarea')) keep(); });
  main.addEventListener('keydown', (e) => {
    if (e.target.matches('mark.hl') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); show(e.target.dataset.id); }
    if (!e.target.matches('.jot textarea')) return;
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); e.target.closest('.jot').querySelector('[data-do="done"]').click(); }
  });
  addEventListener('pagehide', () => { const m = take() || marks?.find((x) => x.unsaved); if (m) fetch('/api/note', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bare(m)) }); });

  return {
    /** Before the page changes: save what's in the box. */
    leave() { keep(); turn++; open = null; over = null; root = null; pen.hidden = true; },
    /** After a page is drawn: show its highlights. */
    async attach() {
      root = main.querySelector('[data-note]'); lost = [];
      if (!root) return;
      const now = ++turn;
      try { await load(); } catch (e) { root = null; return say(`Your highlights can't be shown: ${e.message}`); }
      if (now !== turn || !root?.isConnected) return; // the page has changed since
      for (const m of mine().reverse()) if (!paint(m)) lost.push(m);
      draw();
      const to = jump && spots(jump); jump = null;
      if (to?.length) setTimeout(() => { to[0].scrollIntoView({ block: 'center' }); to.forEach((x) => x.classList.add('here')); }, 60);
    },
    /** All of them on one page. */
    async list() {
      await keep(); await load(true);
      const n = marks.reduce((a, m) => a + m.notes.length, 0), many = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
      main.innerHTML = `<article class="all-notes"><h1 tabindex="-1">My notes</h1>${marks.length ? `<p class="lead">${many(marks.length, 'highlight')} and ${many(n, 'note')}, newest first.</p>
        <ol>${marks.map((m) => `<li><p class="quoted"><mark class="hl">${esc(tidy(m.quote))}</mark></p>${m.notes.length ? `<div class="jot">${m.notes.map((x) => `<p class="said">${esc(x.text)}</p>`).join('')}</div>` : ''}<a href="${esc(m.href)}" data-jump="${esc(m.id)}">${esc(m.page)}${m.where ? `: ${esc(m.where)}` : ''}</a></li>`).join('')}</ol>`
        : '<p class="lead">Nothing here yet. On any page of a topic, a pattern or a problem, select some words and press Highlight. Then add your question, thought or answer, or leave it empty.</p>'}</article>`;
      main.querySelector('ol')?.addEventListener('click', (e) => { jump = e.target.closest('[data-jump]')?.dataset.jump || null; });
    },
  };
}
