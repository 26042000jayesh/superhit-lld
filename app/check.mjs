// Checks topic, pattern and problem pages before anyone reads them:  npm run check   or   npm run check -- 11   or   npm run check -- p6   or   npm run check -- m4
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { load, parseTopic, parseProblem, FRAME } from './content.mjs';

const PRIVATE = /yulu|battery_percentage|\bK\d{1,2}\b/i;
const DEFEND = ['What I chose', 'Which step fails without it', 'What it costs', 'What would change my mind'];

export function checkTopic(raw, { dir = null, limit = 2200, part = 420, drawing = null } = {}) {
  const errors = [], bad = (when, what) => when && errors.push(what), count = (t) => t.split(/\s+/).filter(Boolean).length;
  let t;
  try { t = parseTopic(raw); } catch (e) { return [e.message]; }
  const parts = t.screens, first = parts[0]?.raw || '', last = parts.at(-1)?.raw || '';
  bad(!t.number || !t.title || !t.step, 'the top block needs id, title and step');
  bad(parts.length < 4 || parts.length > 8, `a topic needs 4 to 8 parts, this has ${parts.length}`);
  bad(count(raw) > limit, `${count(raw)} words, the limit is ${limit}`);
  for (const s of parts) {
    const words = count(s.raw.replace(/```svg[\s\S]*?```/g, ''));
    bad(!s.title || s.name === s.title, `"## ${s.name}" needs a short name, a colon, then a title`);
    bad(words > part, `"${s.name}" has ${words} words, the limit is ${part}`);
    bad((s.raw.match(/^\*\*Rule:\*\* \S/gm) || []).length !== 1, `"${s.name}" needs exactly one **Rule:** line`);
  }
  bad(!/^```svg$/m.test(first), 'the first part needs a drawing');
  for (const d of DEFEND) bad(!new RegExp(`^\\| ${d} \\| \\S`, 'm').test(last), `the last part needs a row "${d}"`);
  bad(!/^### Now one thing changes$/m.test(last), 'the last part needs "### Now one thing changes"');
  if (drawing !== null) {
    bad(!drawing, 'the topic needs its own drawing in drawings/NN.svg');
    if (drawing) {
      const pieces = [...drawing.matchAll(/data-part="([^"]+)"/g)].map((m) => m[1]).sort(), ids = parts.map((s) => s.id).sort();
      bad(pieces.join() !== ids.join(), `the drawing needs one piece per part. Parts: ${ids.join(', ')}. Pieces: ${pieces.join(', ')}`);
      bad(!/aria-label="[^"]{20,}/.test(drawing), 'the drawing needs an aria-label that says what happens');
      bad(!drawing.includes(`.s${t.number}.play`), `the drawing needs its own ending, in styles that start with .s${t.number}.play`);
    }
  }
  bad(PRIVATE.test(raw), `company-specific name: ${raw.match(PRIVATE)?.[0]}`);
  if (dir) for (const m of raw.matchAll(/\]\(([^)#:]+\.md)\)/g)) bad(!fs.existsSync(path.join(dir, m[1])), `link to a page that doesn't exist: ${m[1]}`);
  return errors;
}

const PATTERN = ['The clue', 'The switch', 'The recipe', 'Hard cases', 'The choice'];
export function checkPattern(raw, { dir = null, limit = 1550, part = 400, print = null, scene = null } = {}) {
  const errors = [], bad = (when, what) => when && errors.push(what), count = (t) => t.split(/\s+/).filter(Boolean).length;
  let t;
  try { t = parseTopic(raw); } catch (e) { return [e.message]; }
  const [clue = '', flip = '', recipe = '', , choice = ''] = t.screens.map((s) => s.raw);
  bad(!t.number || !t.title || !t.hear, 'the top block needs id, title and hear');
  bad(t.screens.map((s) => s.name).join() !== PATTERN.join(), `the five parts must be: ${PATTERN.join(', ')}`);
  bad(count(raw) > limit, `${count(raw)} words, the limit is ${limit}`);
  for (const s of t.screens) {
    bad(count(s.raw) > part, `"${s.name}" has ${count(s.raw)} words, the limit is ${part}`);
    bad((s.raw.match(/^\*\*Rule:\*\* \S/gm) || []).length !== 1, `"${s.name}" needs exactly one **Rule:** line`);
  }
  bad(!/^> .*==.+==/m.test(clue), 'the clue needs a line from a problem, with its clue words in ==marks==');
  bad(!/^<!-- shapes -->\n(\|.*\n){6,}/m.test(clue), 'the clue needs a <!-- shapes --> table with four or more rows');
  bad(!/^\| Looks the same, but isn't \|/m.test(clue), `the last shape must be "Looks the same, but isn't"`);
  bad(!/^<!-- switch -->\n\|.*\n\|.*\n\|.*\n\|.*\n\n/m.test(flip), 'the switch needs a <!-- switch --> table with two rows');
  bad(!/^```sql$/m.test(recipe) || !/^```js$/m.test(recipe), 'the recipe needs the table (sql) and the code (js)');
  for (const d of [...DEFEND, 'Its limit']) bad(!new RegExp(`^\\| ${d} \\| \\S`, 'm').test(choice), `the choice needs a row "${d}"`);
  bad(!/^\*\*The promise:\*\* \S/m.test(recipe), 'the recipe must start with **The promise:**');
  bad(!/^\*\*If it stops halfway/m.test(recipe), 'the recipe needs **If it stops halfway**');
  if (print !== null) bad(!print.includes('currentColor'), 'the pattern needs its own print in drawings/pNN-print.svg, drawn in currentColor');
  if (scene !== null) bad(!/aria-label="[^"]{20,}/.test(scene) || !scene.includes('data-on="0"') || !scene.includes('data-on="1"'), 'the switch needs a scene in drawings/pNN-switch.svg, with both states and an aria-label');
  for (const m of raw.matchAll(/^```(?:sql|js)\n([\s\S]*?)^```/gm)) for (const l of m[1].split('\n')) bad(l.length > 86, `this code line is too wide (${l.length}, the limit is 86): ${l.trim().slice(0, 50)}`);
  bad(PRIVATE.test(raw), `company-specific name: ${raw.match(PRIVATE)?.[0]}`);
  if (dir) for (const m of raw.matchAll(/\]\(([^)#:]+\.md)\)/g)) bad(!fs.existsSync(path.join(dir, m[1])), `link to a page that doesn't exist: ${m[1]}`);
  return errors;
}

const MINUTES = { clarify: [0, 5], entities: [5, 12], endpoints: [12, 20], tables: [20, 30], failures: [30, 40], tradeoffs: [40, 45] };
export function checkProblem(raw, { dir = null, board = null, limit = 3000, moment = 190 } = {}) {
  const errors = [], bad = (when, what) => when && errors.push(what), count = (t) => t.split(/\s+/).filter(Boolean).length;
  let t;
  try { t = parseProblem(raw); } catch (e) { return [e.message]; }
  const all = t.screens.flatMap((s) => s.moments), story = t.screens.map((s) => s.raw).join('\n'), minutes = all.map((m) => m.minute);
  bad(!t.number || !t.title || !t.asks, 'the top block needs id, title and asks');
  bad(t.screens.map((s) => s.name).join() !== FRAME.map((f) => f.name).join(), `the six steps must be: ${FRAME.map((f) => f.name).join(', ')}`);
  bad(count(story) > limit, `the interview has ${count(story)} words, the limit is ${limit}`);
  for (const s of t.screens) {
    const [from, to] = MINUTES[s.id] || [0, 45];
    bad(!s.moments.length, `"${s.name}" has no moments, such as "### 3: What's in"`);
    bad(s.moments.some((m) => !(m.minute > from - 1 && m.minute <= to)), `"${s.name}" has a minute outside ${from} to ${to}`);
    for (const k of ['Rule', 'Moving on']) bad((s.raw.match(new RegExp(`^\\*\\*${k}:\\*\\* \\S`, 'gm')) || []).length !== 1, `"${s.name}" needs exactly one **${k}:** line`);
    bad(!/==[^=]+==/.test(s.raw), `"${s.name}" has nothing said aloud, in ==marks==`);
    for (const m of s.moments) bad(count(m.raw) > moment, `minute ${m.minute} has ${count(m.raw)} words, the limit is ${moment}`);
  }
  bad(minutes.some((m, i) => i && m <= minutes[i - 1]), 'the minutes must go up');
  for (const q of story.match(/(?:^>.*\n?)+/gm) || []) bad(!/^> \*Testing: .+\*$/m.test(q), `this question doesn't say what it tests: ${q.trim().slice(0, 60)}`);
  const slips = (story.match(/^\*\*My mistake:\*\* \S/gm) || []).length;
  bad(slips < 2 || slips > 6, `the candidate needs 2 to 6 mistakes, this has ${slips}`);
  bad(!/^### The framework, filled in$/m.test(t.after) || !FRAME.every((f) => new RegExp(`^\\| ${f.name} \\|`, 'm').test(t.after)), 'the last page needs "### The framework, filled in", with all six steps');
  bad(!/^```sql$/m.test(t.after) || !/^```js$/m.test(t.after), 'the last page needs the tables (sql) and the code (js)');
  if (board) {
    const known = (m) => minutes.includes(m);
    for (const m of board.marks) {
      const o = m.at(-1), at = m.at(-2), what = m[0] === 'text' ? `"${m[3]}"` : `a ${m[0]}`;
      bad(!['text', 'box', 'line'].includes(m[0]), `the board can't draw "${m[0]}"`);
      for (const [k, v] of [['written', at], ['wiped', o.wiped], ['crossed', o.crossed]]) bad(v !== undefined && !known(v), `on the board, ${what} is ${k} at minute ${v}, which isn't a moment`);
      bad(m[0] !== 'line' && (m[1] < 0 || m[2] < 0 || m[1] > board.size[0] || m[2] > board.size[1]), `on the board, ${what} is outside the frame`);
    }
    for (const m of minutes) bad(!board.look?.[m], `the board needs "look" for minute ${m}, for small screens`);
  }
  for (const m of raw.matchAll(/^```(?:sql|js)\n([\s\S]*?)^```/gm)) for (const l of m[1].split('\n')) bad(l.length > 86, `this code line is too wide (${l.length}, the limit is 86): ${l.trim().slice(0, 50)}`);
  bad(PRIVATE.test(raw), `company-specific name: ${raw.match(PRIVATE)?.[0]}`);
  if (dir) for (const m of raw.matchAll(/\]\(([^)#:]+\.md)\)/g)) bad(!fs.existsSync(path.join(dir, m[1])), `link to a page that doesn't exist: ${m[1]}`);
  return errors;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), ask = (process.argv[2] || '').toLowerCase(), all = await load(root);
  const KINDS = { t: ['topics', '', 'Topic'], p: ['patterns', 'P', 'Pattern'], m: ['problems', 'M', 'Problem'] }, letter = /^[pm]/.test(ask) ? ask[0] : ask ? 't' : '', only = Number(ask.replace(/^[tpm]/, '')) || null;
  const written = Object.entries(KINDS).filter(([k]) => !letter || k === letter).flatMap(([, [kind]]) => all[kind]).filter((t) => t.raw && (!only || t.number === only));
  let failed = !written.length;
  if (failed) console.log(only ? `${KINDS[letter][2]} ${only} isn't written yet.` : 'Nothing is written yet.');
  for (const t of written) {
    const dir = path.join(root, t.kind), short = Object.values(KINDS).find((k) => k[0] === t.kind)[1];
    const errors = t.kind === 'problems' ? [...(t.problem ? [t.problem] : []), ...checkProblem(t.raw, { dir, board: t.board })] : t.kind === 'patterns' ? checkPattern(t.raw, { dir, print: t.print, scene: t.switch }) : checkTopic(t.raw, { dir, drawing: t.drawing });
    console.log(`${errors.length ? 'FIX ' : 'OK  '} ${short}${t.number}. ${t.title}${errors.map((e) => `\n      ${e}`).join('')}`);
    failed ||= errors.length > 0;
  }
  process.exitCode = failed ? 1 : 0;
}
