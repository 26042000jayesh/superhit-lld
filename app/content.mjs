// Turns curriculum.md, topics/*.md, patterns/*.md, and problems/*.md with their boards, into what the app shows.
import fs from 'node:fs/promises';
import path from 'node:path';
import MarkdownIt from './vendor/markdown-it.mjs';

export const STEPS = ['Weak', 'Better', 'Best here'];

const md = new MarkdownIt({ html: false });
const fence = md.renderer.rules.fence;
md.renderer.rules.fence = (tokens, i, ...rest) => {
  if (tokens[i].info.trim() === 'svg') return `<div class="drawing">${tokens[i].content}</div>`; // our own files, so shown as they are
  return fence(tokens, i, ...rest);
};
md.renderer.rules.table_open = () => '<div class="scroll"><table>';
md.renderer.rules.table_close = () => '</table></div>';
md.renderer.rules.link_open = (tokens, i, options, env, self) => {
  const page = tokens[i].attrGet('href').match(/^(?:\.\.\/)?(?:(topics|patterns|problems)\/)?(\d+)-[\w-]+\.md$/);
  if (page) tokens[i].attrSet('href', `#/${page[1] || 'topics'}/${Number(page[2])}`);
  return self.renderToken(tokens, i, options);
};

/** Split on headings of one level, ignoring anything inside a code block. */
function split(text, level) {
  const mark = `${'#'.repeat(level)} `, out = [{ heading: '', body: [] }];
  let inCode = false;
  for (const line of text.split('\n')) {
    if (/^(```|~~~)/.test(line)) inCode = !inCode;
    if (!inCode && line.startsWith(mark)) out.push({ heading: line.slice(mark.length).trim(), body: [] });
    else out.at(-1).body.push(line);
  }
  return out.map((s) => ({ heading: s.heading, body: s.body.join('\n').trim() }));
}

function render(text) {
  // <!-- moments -->, <!-- shapes --> and <!-- switch --> say what the next table is
  return text.split(/^<!-- (moments|shapes|switch) -->\s*$/m).map((part, i, all) => {
    if (i % 2) return '';
    const html = md.render(part).replace(/<blockquote>[\s\S]*?<\/blockquote>/g, (q) => q.replace(/==(.+?)==/g, '<mark>$1</mark>'));
    return i ? html.replace('<table>', `<table class="${all[i - 1]}">`) : html;
  }).join('');
}

export function parseTopic(raw) {
  const m = raw.replace(/\r\n?/g, '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error('The file needs a --- block at the top.');
  const meta = Object.fromEntries(m[1].split('\n').map((l) => l.match(/^(\w+):\s*(.*)$/)).filter(Boolean).map((x) => [x[1], x[2]]));
  const screens = split(m[2], 2).slice(1).map((s) => {
    const at = s.heading.indexOf(':');
    const name = at < 0 ? s.heading : s.heading.slice(0, at), rule = s.body.match(/^\*\*Rule:\*\* (.+)$/m)?.[1] || '';
    const words = s.body.replace(/```svg[\s\S]*?```/g, '').split(/\s+/).filter(Boolean).length;
    return { id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, title: s.heading.slice(at + 1).trim(), raw: s.body, rule: md.renderInline(rule), minutes: words / 200 };
  });
  return { number: Number(meta.id?.slice(1)), title: meta.title, step: meta.step, hear: meta.hear || '', screens };
}

/** One part as HTML. Weak, Better and Best here, where a page uses them, become a ladder. */
export function screenHtml(screen) {
  const [intro, ...rest] = split(screen.raw, 3);
  let html = render(intro.body)
    .replace(/<table>(?=\s*<thead>(?:(?!<\/thead>)[\s\S])*<\/thead>\s*<tbody>\s*<tr>\s*<td>What I chose<)/g, '<table class="defend">');
  for (const s of rest) {
    const step = STEPS.find((x) => s.heading.startsWith(`${x}:`));
    html += step
      ? `<section class="step ${step.split(' ')[0].toLowerCase()}"><h2><b>${step}:</b> ${md.renderInline(s.heading.slice(step.length + 1).trim())}</h2>${render(s.body)}</section>`
      : `<section class="more"><h2>${md.renderInline(s.heading)}</h2>${render(s.body)}</section>`;
  }
  return html.replace(/<p><strong>Rule:<\/strong>/g, '<p class="rule"><strong>Rule:</strong>');
}

export function parseCurriculum(raw) {
  const minutes = Object.fromEntries([...raw.matchAll(/^\| (\d+)–(\d+) \| ([\w ]+?) \|/gm)].map((m) => [m[3], [Number(m[1]), Number(m[2])]]));
  const topics = [];
  const part = split(raw, 1).find((s) => s.heading === 'Topics');
  for (const group of split(part?.body || '', 3).slice(1)) {
    for (const block of group.body.split(/^(?=\*\*\d+\. )/m)) {
      const name = block.match(/^\*\*(\d+)\. ([^*]+)\*\*/);
      if (!name) continue;
      const line = (k) => block.match(new RegExp(`^- \\*\\*${k}:\\*\\* (.+)$`, 'm'))?.[1] || '';
      topics.push({ number: Number(name[1]), title: name[2].trim(), step: group.heading, picture: line('Picture'), question: line('Answer aloud').replace(/^"|"$/g, ''), teach: line('Teach').split(' · ').filter(Boolean).map((t) => md.renderInline(t)) });
    }
  }
  const rows = (heading) => split(raw, 1).find((s) => s.heading === heading)?.body.split('\n') || [], nums = (s) => s.split(',').map(Number);
  const patterns = rows('Patterns').map((l) => l.match(/^\| ([^|]+) \| (?:\[)?P(\d+)\. ([^|\]]+?)(?:\]\([^)]*\))? \| ([\d, ]+) \|$/)).filter(Boolean).map((m) => ({ number: Number(m[2]), title: m[3], see: m[1], topics: nums(m[4]) }));
  const problems = rows('Problems').map((l) => l.match(/^\| (\d+)\. (?:\[)?([^|\]]+?)(?:\]\([^)]*\))? \| ([^|]+) \| ([\d, ]+) \|$/)).filter(Boolean).map((m) => ({ number: Number(m[1]), title: m[2], hard: m[3], patterns: nums(m[4]) }));
  return { minutes, topics, patterns, problems };
}

/** The same six steps and questions in every problem. */
export const FRAME = [
  { id: 'clarify', name: 'Clarify', ask: 'What must never go wrong?', leave: 'what’s in, what’s out, a size, and one promise' },
  { id: 'entities', name: 'Entities', ask: 'What are the things, and how many of each?', leave: 'the things, and how they connect' },
  { id: 'endpoints', name: 'Endpoints', ask: 'Who calls it, and what does the loser get?', leave: 'the APIs and their replies' },
  { id: 'tables', name: 'Tables', ask: 'Which rule keeps the promise?', leave: 'tables, keys and indexes' },
  { id: 'failures', name: 'Failures', ask: 'What if it’s two at once, twice, halfway or late?', leave: 'a fix for each one' },
  { id: 'tradeoffs', name: 'Tradeoffs', ask: 'What does it cost, and what if one thing changes?', leave: 'the weakest part, and one change handled' },
];

/** A problem: six steps, each with moments by the minute, and a last page. */
export function parseProblem(raw) {
  const page = parseTopic(raw), meta = raw.match(/^---\n([\s\S]*?)\n---/)[1], asks = meta.match(/^asks:\s*(.+)$/m)?.[1] || '';
  const steps = page.screens.filter((s) => s.name !== 'After').map((s) => ({ ...s, moments: split(s.raw, 3).slice(1).map((m) => {
    const at = m.heading.match(/^(\d+): (.+)$/);
    return { minute: Number(at?.[1]), title: at?.[2] || m.heading, raw: m.body };
  }) }));
  return { ...page, asks, hard: meta.match(/^hard:\s*(.+)$/m)?.[1] || '', screens: steps, after: page.screens.find((s) => s.name === 'After')?.raw || '' };
}

/** ==words== are said aloud. A quote is the interviewer. */
export function momentHtml(raw) {
  return render(raw.replace(/^\*\*(Rule|Moving on):\*\* .*$/gm, ''))
    .replace(/==(.+?)==/g, '<q>$1</q>').replace(/<q>(?:&quot;|“)|(?:&quot;|”)<\/q>/g, (x) => (x.startsWith('<q>') ? '<q>' : '</q>'))
    .replace(/<blockquote>\s*<p>([\s\S]*?)\n<em>([\s\S]*?)<\/em><\/p>\s*<\/blockquote>/g, '<div class="ask"><small>Interviewer</small><strong>$1</strong><em>$2</em></div>')
    .replace(/<p><strong>My mistake:<\/strong>/g, '<p class="slip"><strong>My mistake:</strong>');
}
/** The last page's answers to the six questions, and its unsolved problems, for the "New problem" page. */
export function answers(after) {
  const row = (name) => after.match(new RegExp(`^\\| ${name} \\| [^|]+ \\| (.+) \\|$`, 'm'))?.[1] || '';
  const tries = after.match(/^### Try these[^\n]*\n([\s\S]*?)(?=^### )/m)?.[1] || '';
  return { answers: FRAME.map((f) => md.renderInline(row(f.name))), tries: [...tries.matchAll(/^\d+\. (.+)$/gm)].map((m) => md.renderInline(m[1])) };
}
export const movingOn = (step) => md.renderInline(step.raw.match(/^\*\*Moving on:\*\* (.+)$/m)?.[1] || '');

/** Read fresh each time, so a new or changed page shows up on reload. */
export async function load(root) {
  const { minutes, topics, patterns, problems } = parseCurriculum(await fs.readFile(path.join(root, 'curriculum.md'), 'utf8'));
  const drawing = (name) => fs.readFile(path.join(root, 'drawings', `${name}.svg`), 'utf8').catch((e) => { if (e.code === 'ENOENT') return ''; throw e; });
  for (const [kind, list] of [['topics', topics], ['patterns', patterns], ['problems', problems]]) {
    const files = await fs.readdir(path.join(root, kind)).catch(() => []);
    for (const t of list) {
      t.kind = kind;
      const file = files.find((f) => f.endsWith('.md') && Number(f.match(/^(\d+)-/)?.[1]) === t.number), nn = String(t.number).padStart(2, '0');
      if (!file) continue;
      t.file = file;
      t.raw = await fs.readFile(path.join(root, kind, file), 'utf8');
      if (kind === 'topics') t.drawing = await drawing(nn);
      else if (kind === 'problems') {
        try { t.board = JSON.parse(await fs.readFile(path.join(root, 'boards', `${nn}.json`), 'utf8')); } catch (e) { t.problem = `its board can’t be read (boards/${nn}.json): ${e.message}`; }
      } else [t.print, t.switch] = await Promise.all([drawing(`p${nn}-print`), drawing(`p${nn}-switch`)]);
      try { t.page = kind === 'problems' ? parseProblem(t.raw) : parseTopic(t.raw); } catch (e) { t.problem = e.message; }
      if (kind === 'problems') { if (t.problem) t.page = undefined; continue; }
      if (t.page?.screens[0]?.title) t.picture = t.page.screens[0].title;
    }
  }
  return { minutes, topics, patterns, problems };
}
