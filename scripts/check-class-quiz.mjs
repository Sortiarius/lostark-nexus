// Tests the class quiz: node scripts/check-class-quiz.mjs
// After changing questions, spec scores or weights: node scripts/check-class-quiz.mjs --write
//
// Accuracy: a player who wants exactly one spec answers the way that spec plays, with some answers random.
// Balance: random answers should not favor or bury any spec. Specs with no close neighbors would win too often, because
// similar specs split their wins. --write measures that and saves a small correction per spec to balance.json.
import fs from 'node:fs';
import { parse } from 'yaml';
import { questionsFor, rankSpecs, scoreTable, specsFor } from '../src/lib/classQuiz.ts';

const BALANCE_FILE = 'src/data/class-quiz/balance.json';
const RUNS = 150; // simulated players per spec
const RANDOM_RUNS = 20000; // random quizzes per balance check
const MAX_SHARE = 1.8; // warn when a spec comes first this many times more often than an even share

const write = process.argv.includes('--write');
const quizzes = ['dps', 'support'].map((role) => JSON.parse(fs.readFileSync(`src/data/class-quiz/${role}.json`, 'utf8')));
const specs = Object.fromEntries(
  fs.globSync('src/content/specs/*/*.yaml').sort().flatMap((path) => {
    const { playstyle, support } = parse(fs.readFileSync(path, 'utf8'));
    const id = path.replaceAll('\\', '/').replace(/^src\/content\/specs\/|\.yaml$/g, '');
    return playstyle ? [[id, { ...playstyle, role: support ? 'support' : 'dps' }]] : [];
  }),
);
const balance = fs.existsSync(BALANCE_FILE) ? JSON.parse(fs.readFileSync(BALANCE_FILE, 'utf8')) : {};
const RANGES = ['melee', 'short', 'medium', 'long'];
let seed = 1;
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const percent = (x) => `${Math.round(100 * x)}%`;
const name = (id) => id.split('/')[1];

const known = new Set(Object.values(specs).flatMap(Object.keys));
for (const q of quizzes.flatMap((quiz) => quiz.questions)) for (const a of q.answers) {
  for (const f in a.wants) if (!known.has(f)) throw new Error(`${q.id}: unknown field ${f}`);
  for (const s of a.specs ?? []) if (!specs[s]) throw new Error(`${q.id}: unknown spec ${s}`);
}

// Average distance between what an answer wants and what the spec is. Written separately from the quiz scoring on purpose.
function distance(answer, id, spec) {
  const gaps = Object.entries(answer.wants).filter(([f]) => spec[f] !== undefined).map(([f, w]) =>
    f === 'range' ? Math.abs(RANGES.indexOf(spec[f]) - RANGES.indexOf(w)) / 3 : typeof w === 'string' ? (spec[f] === w ? 0 : 1) : Math.abs(spec[f] - w) / 4);
  if (answer.specs) gaps.push(answer.specs.includes(id) ? 0 : 1);
  return gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0.5;
}

const randomPicks = (asked) => asked.map((q) => Math.floor(random() * q.answers.length));
const scores = (table, picks, offsets) => table.map((row, i) => picks.reduce((sum, pick, q) => sum + row.gains[q][pick], 0) / row.spread - offsets[i]);

/** How often each spec comes first with random answers, from 0 to 1. */
function firstShares(asked, table, offsets, runs) {
  const wins = table.map(() => 0);
  for (let run = 0; run < runs; run++) {
    const all = scores(table, randomPicks(asked), offsets);
    wins[all.indexOf(Math.max(...all))]++;
  }
  return wins.map((count) => count / runs);
}

/** Nudges each spec until random answers put every spec first about equally often. */
function calibrate(asked, table) {
  let offsets = table.map(() => 0);
  for (let step = 0; step < 40; step++) {
    const shares = firstShares(asked, table, offsets, 10000);
    const rate = step < 20 ? 0.3 : 0.1;
    offsets = offsets.map((offset, i) => offset + rate * Math.log((shares[i] + 0.001) * table.length));
  }
  const mean = offsets.reduce((a, b) => a + b, 0) / offsets.length;
  return offsets.map((offset) => Math.round(1000 * (offset - mean)) / 1000);
}

for (const quiz of quizzes) {
  const candidates = specsFor(specs, quiz.role);
  const ids = Object.keys(candidates);
  for (const mode of ['short', 'deep']) {
    const asked = questionsFor(quiz, mode);
    const table = scoreTable(asked, candidates);
    if (write) (balance[quiz.role] ??= {})[mode] = Object.fromEntries(calibrate(asked, table).map((offset, i) => [ids[i], offset]));
    const saved = balance[quiz.role]?.[mode] ?? {};
    const offsets = ids.map((id) => saved[id] ?? 0);
    console.log(`\n${quiz.role} ${mode}: ${asked.length} questions${quiz.incomplete ? ' (unfinished)' : ''}`);

    // The table shortcut has to agree with what the site runs.
    for (let run = 0; run < 50; run++) {
      const picks = randomPicks(asked);
      const all = scores(table, picks, offsets);
      const site = rankSpecs(asked, Object.fromEntries(asked.map((q, i) => [q.id, picks[i]])), candidates, saved);
      if (Math.abs(site[0].score - Math.max(...all)) > 1e-9) throw new Error('scoreTable and rankSpecs disagree');
    }

    for (const noise of [0, 0.2, 0.4]) {
      let first = 0, four = 0;
      const missed = {};
      ids.forEach((id, index) => {
        const gaps = asked.map((q) => q.answers.map((a) => distance(a, id, specs[id])));
        for (let run = 0; run < RUNS; run++) {
          const picks = asked.map((q, i) => {
            if (random() < noise) return Math.floor(random() * q.answers.length);
            const d = gaps[i].map((gap) => gap + random() * 1e-6);
            return d.indexOf(Math.min(...d));
          });
          const all = scores(table, picks, offsets);
          const better = all.filter((score) => score > all[index]).length;
          if (better === 0) first++;
          if (better < 4) four++; else missed[id] = (missed[id] ?? 0) + 1;
        }
      });
      const n = ids.length * RUNS;
      const worst = Object.entries(missed).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, m]) => `${name(id)} ${percent(m / RUNS)}`);
      console.log(`  ${percent(noise)} random answers: first ${percent(first / n)}, top four ${percent(four / n)}${worst.length ? `; most missed: ${worst.join(', ')}` : ''}`);
    }

    const shares = firstShares(asked, table, offsets, RANDOM_RUNS).map((share, i) => [ids[i], share]).sort((a, b) => b[1] - a[1]);
    const list = shares.map(([id, share]) => `${name(id)} ${(100 * share).toFixed(1)}%`);
    console.log(`  balance, first place (even share ${(100 / ids.length).toFixed(1)}%): most ${list.slice(0, 4).join(', ')}; least ${list.slice(-4).join(', ')}`);
    if (shares[0][1] * ids.length > MAX_SHARE) console.log('  WARNING: out of balance. Run this script again with --write.');
  }
}
if (write) {
  fs.writeFileSync(BALANCE_FILE, `${JSON.stringify(balance, null, 2)}\n`);
  console.log(`\nSaved ${BALANCE_FILE}`);
}
