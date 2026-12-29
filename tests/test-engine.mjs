import { readFileSync } from 'fs';
import vm from 'vm';
const ctx = { window: {}, console, Math, Date, JSON };
vm.createContext(ctx);
for (const f of ['seed.js', 'engine.js']) vm.runInContext(readFileSync(new URL('../' + f, import.meta.url), 'utf8'), ctx);
const E = ctx.window.Engine;
const SEED = vm.runInContext('SEED', ctx);   // const does not land on the context object

let pass = 0, fail = 0;
const ok = (name, cond, extra='') => { if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('!! FAIL', name, extra); } };
const NOW = '2026-09-16T12:00:00Z';

console.log('--- bands ---');
ok('L1-L3 recognition', [1,2,3].every(l => E.bandForLevel(l).key === 'recognition'));
ok('L4-L7 production', [4,5,6,7].every(l => E.bandForLevel(l).key === 'production'));
ok('L8+ cloze', [8,10,14].every(l => E.bandForLevel(l).key === 'cloze'));

console.log('--- level movement ---');
let p = E.freshProgress();
ok('starts at L1', p.level === 1);
p = E.applyResult(p, true, NOW).progress;  ok('correct 1 -> 2', p.level === 2);
p = E.applyResult(p, true, NOW).progress;  ok('correct 2 -> 3', p.level === 3);
// at the L3 boundary the streak already stands at 2, so it should cross
ok('streak is 2 at L3', p.correctStreak === 2);
p = E.applyResult(p, true, NOW).progress;  ok('crosses L3 -> L4 on a standing streak', p.level === 4);

console.log('--- boundary needs two in a row ---');
let q = E.freshProgress(); q.level = 3; q.correctStreak = 0;
let r = E.applyResult(q, true, NOW); q = r.progress;
ok('L3 + 1 correct from cold holds at L3', q.level === 3, 'got L' + q.level);
r = E.applyResult(q, true, NOW); q = r.progress;
ok('L3 + 2nd correct promotes to L4', q.level === 4, 'got L' + q.level);
let s = E.freshProgress(); s.level = 7; s.correctStreak = 0;
s = E.applyResult(s, true, NOW).progress; ok('L7 + 1 correct holds', s.level === 7);
s = E.applyResult(s, true, NOW).progress; ok('L7 + 2nd correct -> L8', s.level === 8);
// a wrong answer in between must reset the streak
let t = E.freshProgress(); t.level = 3;
t = E.applyResult(t, true, NOW).progress;
t = E.applyResult(t, false, NOW).progress; ok('wrong at L3 drops to L2 and clears streak', t.level === 2 && t.correctStreak === 0);

console.log('--- floor and ceiling ---');
let u = E.freshProgress();
u = E.applyResult(u, false, NOW).progress; ok('never drops below L1', u.level === 1);
let v = E.freshProgress(); v.level = E.CONFIG.LEVEL_CEILING; v.correctStreak = 5;
v = E.applyResult(v, true, NOW).progress; ok('caps at ceiling', v.level === E.CONFIG.LEVEL_CEILING);

console.log('--- selection weight ---');
const w = (lvl, hoursAgo) => E.selectionWeight(
  { ...E.freshProgress(), level: lvl,
    lastSeen: hoursAgo === null ? null : new Date(Date.parse(NOW) - hoursAgo*3600e3).toISOString() }, NOW);
ok('lower level outweighs higher, same recency', w(1, 1) > w(10, 1), `${w(1,1)} vs ${w(10,1)}`);
ok('older outweighs recent, same level', w(5, 200) > w(5, 1), `${w(5,200)} vs ${w(5,1)}`);
ok('L10 seen recently still non-zero', w(10, 0) >= E.CONFIG.WEIGHT_FLOOR && w(10,0) > 0, String(w(10,0)));
ok('a struggling word outranks a mastered one however stale', w(1, 0) > w(10, 5000), `${w(1,0)} vs ${w(10,5000)}`);
ok('stale mastered beats fresh mastered by a lot', w(10, 400) > w(10, 0) * 3, `${w(10,400)} vs ${w(10,0)}`);
// From level 8 a word is drawn sparingly (and at 10 it retires, coming back
// only as a check), so a stale mastered word now weighs about half a
// just-practised mid-level one: still drawn, no longer level with it.
ok('stale mastered is half a recent mid-level word', w(10, 400) >= w(5, 0) * E.CONFIG.SPARING_FACTOR
  && w(10, 400) < w(5, 0), `${w(10,400)} vs ${w(5,0)}`);
ok('recency orders within a level', w(4, 300) > w(4, 30) && w(4, 30) > w(4, 1));
ok('never seen gets full recency', w(5, null) === w(5, 10000));

console.log('--- answer checking ---');
const chk = (typed, acc, opt) => E.checkAnswer(typed, acc, opt).correct;
ok('exact', chk('room', ['room']));
ok('case insensitive', chk('ROOM', ['room']));
ok('accent insensitive (habitacion)', chk('habitacion', ['habitación']));
ok('accent insensitive reverse', chk('habitación', ['habitacion']));
ok('n for enye', chk('bano', ['baño']));
ok('inverted punctuation ignored', chk('¿como estas?', ['cómo estás']));
ok('whitespace trimmed', chk('  room  ', ['room']));
ok('article optional (typed without)', chk('mesa', ['la mesa']));
ok('article optional (typed with)', chk('la mesa', ['mesa']));
ok('any listed answer accepted', chk('toilet', ['bathroom','toilet']));
ok('wrong answer rejected', !chk('kitchen', ['bathroom']));
ok('typo rejected by default', !chk('habitacon', ['habitación']));
ok('typo accepted when on', chk('habitacon', ['habitación'], { typoTolerance: true }));
ok('typo flagged as near', E.checkAnswer('habitacon', ['habitación'], { typoTolerance: true }).near === true);
ok('two-letter slip still rejected with tolerance', !chk('habitcon', ['habitación'], { typoTolerance: true }));
ok('empty answer is wrong', !chk('   ', ['room']));

console.log('--- card building ---');
const byId = Object.fromEntries(SEED.vocabulary.map(w => [w.id, w]));
const sFor = (id) => SEED.sentences.filter(s => s.wordId === id);
const comer = byId['comer'];
// A word that has been met at least once, which is what the band rules are
// about; a word that has not is introduced instead, and is tested below.
const met = (level) => ({ ...E.freshProgress(), level, timesSeen: 1 });
let c = E.buildCard(comer, met(2), sFor);
ok('L2 shows Spanish, accepts English', c.band.key === 'recognition' && c.prompt === comer.es && c.accepted.join() === comer.en.join());
c = E.buildCard(comer, met(5), sFor);
ok('L5 shows English, accepts Spanish', c.band.key === 'production' && c.accepted.includes(comer.es));
c = E.buildCard(comer, met(9), sFor);
ok('L9 is cloze with a blank', c.band.key === 'cloze' && c.prompt.includes('_____') && !c.fellBack);
ok('cloze answer is the surface form', c.accepted.length === 1 && /^[a-záéíóúñ]+$/i.test(c.accepted[0]));
ok('cloze reveal restores the sentence', !c.revealContext.includes('{'));
// Built rather than found: every word in the bank has a sentence now, so
// there is no longer one lying around to stand in for a word that does not.
const noSent = { id: 'zz_no_sentence', es: 'palabra', en: ['word'], pos: 'noun' };
c = E.buildCard(noSent, met(9), sFor);
ok('cloze with no sentence falls back and flags', c.fellBack === true && c.band.key === 'production', noSent.es);

console.log('--- a word you have never met is shown, not asked ---');
c = E.buildCard(comer, E.freshProgress(), sFor);
ok('a never-seen word builds an intro card', c.intro === true && c.band.key === 'intro');
ok('it shows the word and what it means', c.prompt === comer.es && c.reveal === comer.en.join(', '));
ok('and there is nothing to type', c.accepted.length === 0);
ok('it carries an example with the word still in it',
  c.example && !c.example.es.includes('{') && c.example.es.includes(c.example.target), JSON.stringify(c.example));
ok('a word met once is tested instead', E.buildCard(comer, met(1), sFor).intro !== true);
ok('introducing can be turned off',
  E.buildCard(comer, E.freshProgress(), sFor, { introduce: false }).band.key === 'recognition');
ok('a word with no sentence still introduces, just without the example',
  E.introCard(noSent, sFor).example === null);

console.log('--- an introduction is not an answer ---');
let seen = E.applyResult({ ...E.freshProgress(), level: 4, correctStreak: 1 }, 'seen', NOW);
ok('the level does not move', seen.levelAfter === 4);
ok('the streak is not broken', seen.progress.correctStreak === 1);
ok('nothing is counted right or wrong',
  seen.progress.totalCorrect === 0 && seen.progress.totalWrong === 0 && seen.progress.totalAlmost === 0);
ok('but the word counts as met, so it is not introduced twice',
  seen.progress.timesSeen === 1 && seen.progress.lastSeen === NOW);

console.log('--- round selection ---');
const progMap = {}; const pf = (id) => (progMap[id] ||= E.freshProgress());
const round = E.pickRound(SEED.vocabulary, pf, NOW, 15, { maxNew: 15 });
ok('round is the requested size', round.length === 15);
// Nothing tops a round back up out of the new pile, so on a fresh bank the
// round is exactly as long as the allowance permits.
ok('a fresh bank gives a short round rather than a pile of unknown words',
  E.pickRound(SEED.vocabulary, pf, NOW, 15, { maxNew: 5 }).length === 5);
ok('no duplicates in a round', new Set(round.map(w => w.id)).size === 15);
progMap['comer'] = { ...E.freshProgress(), enabled: false };
const r2 = E.pickRound(SEED.vocabulary, pf, NOW, 130);
ok('disabled words excluded', !r2.some(w => w.id === 'comer'));
ok('round cannot exceed the pool',
  E.pickRound(SEED.vocabulary.slice(0,5), pf, NOW, 15, { maxNew: 15 }).length === 5);

console.log('--- new words are rationed once there are others to draw on ---');
const mixed = {};
SEED.vocabulary.forEach((w, i) => {
  // Half the bank met, half never seen.
  mixed[w.id] = i % 2 ? { ...E.freshProgress(), timesSeen: 3, lastSeen: NOW } : E.freshProgress();
});
const mf = (id) => mixed[id];
let worst = 0;
for (let i = 0; i < 40; i++) {
  const r = E.pickRound(SEED.vocabulary, mf, NOW, 15, { maxNew: 5 });
  worst = Math.max(worst, r.filter(w => !mixed[w.id].timesSeen).length);
  if (r.length !== 15) { ok('rounds stay full length', false, 'got ' + r.length); break; }
}
ok('never more new words than the cap allows', worst <= 5, 'worst was ' + worst);
ok('and the cap can be lifted', E.pickRound(SEED.vocabulary, mf, NOW, 15, { maxNew: 15 }).length === 15);

console.log('--- new words arrive commonest first, and stop when you are full ---');
const order = ['ser', 'tener', 'hacer', 'comer', 'dormir'];
const rankOf = (id) => (order.indexOf(id) === -1 ? 999 : order.indexOf(id));
const blank = {}; const bf = (id) => (blank[id] ||= E.freshProgress());
const first = E.pickRound(SEED.vocabulary, bf, NOW, 3, { maxNew: 3, rankOf });
ok('the first words taught are the first words listed',
  first.map(w => w.id).join() === 'ser,tener,hacer', first.map(w => w.id).join());
ok('and that order is not luck, it repeats',
  E.pickRound(SEED.vocabulary, bf, NOW, 3, { maxNew: 3, rankOf }).map(w => w.id).join() === 'ser,tener,hacer');

const load = {};
const lf = (id) => (load[id] ||= E.freshProgress());
SEED.vocabulary.forEach((w, i) => { load[w.id] = { ...E.freshProgress(), timesSeen: 2, level: i < 20 ? 1 : 9 }; });
ok('twenty words short of settled counts as twenty settling',
  E.stillSettling(SEED.vocabulary, lf) === 20);
ok('and no new word is allowed through', E.newWordAllowance(SEED.vocabulary, lf) === 0);
load[SEED.vocabulary[0].id] = { ...E.freshProgress(), timesSeen: 2, level: E.CONFIG.SETTLED_LEVEL };
ok('one settling makes room for exactly one', E.newWordAllowance(SEED.vocabulary, lf) === 1);
ok('a word out of recognition counts as settled',
  E.stillSettling(SEED.vocabulary, lf) === 19);
const empty = {}; const ef = (id) => (empty[id] ||= E.freshProgress());
ok('knowing nothing allows a full first helping, not more',
  E.newWordAllowance(SEED.vocabulary, ef) === E.CONFIG.MAX_NEW_PER_ROUND);
ok('a disabled word is not counted as settling',
  E.stillSettling([{ id: 'zzz' }], () => ({ enabled: false, timesSeen: 3, level: 1 })) === 0);

console.log('--- the amber band ---');
const near = (typed, acc, opt) => E.checkAnswer(typed, acc, opt);
ok('English article flagged, not failed',
  near('a glass of water', ['glass of water']).almost === true);
ok('and named as an article',
  near('a glass of water', ['glass of water']).reason === 'article');
ok('an amber answer is not a correct one',
  near('a glass of water', ['glass of water']).correct === false);
ok('article the other way round too', near('table', ['the table']).almost === true);
ok('Spanish article stays free, not amber', near('mesa', ['la mesa']).correct === true);
ok('missing infinitive flagged', near('walk', ['to walk']).reason === 'infinitive');
ok('one-letter slip is amber with tolerance off',
  near('habitacon', ['habitación']).reason === 'spelling');
ok('the same slip is a clean pass with tolerance on',
  near('habitacon', ['habitación'], { typoTolerance: true }).correct === true);
ok('a different word is still wrong',
  near('kitchen', ['bathroom']).almost === false);
ok('two letters out of a short answer is still wrong',
  near('bano', ['casa']).almost === false);
ok('two letters out of a long answer is amber',
  near('por supueso', ['por supuesto']).almost === true);
ok('a swapped pair of letters costs one edit, not two',
  E.damerau('hunegr', 'hunger') === 1 && E.levenshtein('hunegr', 'hunger') === 2);
ok('so a transposition is amber, not wrong',
  near('hunegr', ['hunger']).reason === 'spelling');
ok('and it passes outright with typo tolerance on',
  near('hunegr', ['hunger'], { typoTolerance: true }).correct === true);
ok('a transposition in an accented word too',
  near('habitacino', ['habitación']).almost === true);
ok('but a genuinely mangled word is still wrong',
  near('tsire', ['triste']).almost === false);

console.log('--- the correction ---');
const d1 = near('a glass of water', ['glass of water']).diff;
ok('extra word marked as typed', d1[0].op === 'extra' && d1[0].text === 'a');
ok('the rest of the answer left alone', d1.slice(1).every(o => o.op === 'same'));
const d2 = near('habitacon', ['habitación']).diff;
ok('a misspelling is one changed word, not two edits', d2.length === 1 && d2[0].op === 'changed');
ok('the missing letter is picked out', d2[0].fix === 'i', JSON.stringify(d2[0]));
ok('and the accent survives into the highlight', d2[0].head + d2[0].fix + d2[0].tail === 'habitación');
const d3 = near('walk', ['to walk']).diff;
ok('a dropped word is marked missing', d3[0].op === 'missing' && d3[0].text === 'to');

console.log('--- an amber answer holds the word ---');
let a = { ...E.freshProgress(), level: 5, correctStreak: 1 };
const held = E.applyResult(a, 'almost', NOW);
ok('level does not move', held.levelAfter === 5 && held.held === true);
ok('streak stands rather than breaking', held.progress.correctStreak === 1);
ok('it is not counted as right or wrong',
  held.progress.totalCorrect === 0 && held.progress.totalWrong === 0);
ok('but it is counted', held.progress.totalAlmost === 1);
ok('the card still counts as seen', held.progress.timesSeen === 1);
ok('booleans still mean correct and wrong',
  E.applyResult(a, true, NOW).levelAfter === 6 && E.applyResult(a, false, NOW).levelAfter === 4);
// A near miss at a band boundary must not promote on its own, but must not
// cost the streak that a later right answer needs either.
let b = { ...E.freshProgress(), level: 3, correctStreak: 1 };
b = E.applyResult(b, 'almost', NOW).progress;
ok('amber at a boundary does not promote', b.level === 3);
b = E.applyResult(b, true, NOW).progress;
ok('and the standing streak still carries it over', b.level === 4);

console.log('--- sticking points ---');
/* A word met and then missed. The count is of the current run of trouble, so
   what matters as much as it going up is it going back down again. */
let k = { ...E.freshProgress(), level: 5, timesSeen: 4 };
k = E.applyResult(k, 'wrong', NOW).progress;
ok('a miss is counted', k.lapses === 1);
ok('one miss is not a sticking point', !E.isSticking(k));
ok('and does not ask for the word to be taught again', !k.needsTeaching);
k = E.applyResult(k, 'almost', NOW).progress;
ok('a near miss does not count against the word', k.lapses === 1);
k = E.applyResult(k, 'wrong', NOW).progress;
k = E.applyResult(k, 'wrong', NOW).progress;
ok('three misses make a sticking point', E.isSticking(k) && k.lapses === 3);
ok('which asks for the word to be taught again', k.needsTeaching === true);
ok('and pulls it forward in the draw',
  E.selectionWeight(k, NOW) > E.selectionWeight({ ...k, lapses: 0 }, NOW));
ok('the pull is the configured multiple',
  Math.abs(E.selectionWeight(k, NOW)
    - E.selectionWeight({ ...k, lapses: 0 }, NOW) * E.CONFIG.STICKY_WEIGHT) < 1e-9);

const taught = E.buildCard(comer, k, sFor);
ok('a sticking word is shown again rather than asked', taught.intro === true);
ok('and says it is a second look, not a new word',
  taught.relearn === true && taught.band.key === 'relearn');
ok('unless introductions are turned off',
  E.buildCard(comer, k, sFor, { introduce: false }).intro !== true);

let m = E.applyResult(k, 'seen', NOW).progress;
ok('being shown it clears the request to teach it', m.needsTeaching === false);
ok('but not the count: one look is not learning it', m.lapses === 3);
ok('so it is still a sticking point', E.isSticking(m));

m = E.applyResult(m, true, NOW).progress;
ok('one right answer does not clear it either', E.isSticking(m));
m = E.applyResult(m, true, NOW).progress;
m = E.applyResult(m, true, NOW).progress;
ok('three in a row does', !E.isSticking(m) && m.lapses === 0);
ok('and the lifetime tally is untouched by any of it', m.totalWrong === 3);

// A word nobody has met is not a sticking point, whatever else is true of it.
ok('a fresh word is not sticking', !E.isSticking(E.freshProgress()));
// The flag has to survive a state written before it existed.
ok('progress from an older save reads as not sticking',
  !E.isSticking({ level: 2, correctStreak: 0, totalWrong: 9, timesSeen: 9 }));
const older = E.applyResult({ level: 2, correctStreak: 0, totalCorrect: 0,
  totalWrong: 9, timesSeen: 9, lastSeen: NOW }, 'wrong', NOW).progress;
ok('and starts counting from the next miss', older.lapses === 1);

console.log('--- pace ---');
/* The default has to be exactly what the numbers were before there was a
   setting, or every other assertion in this file is testing a moving target. */
const steady = E.applyPace('steady');
ok('steady is the default', E.applyPace('nonsense such as this').label === steady.label);
ok('and it is five new words, twenty on the go',
  E.CONFIG.MAX_NEW_PER_ROUND === 5 && E.CONFIG.LEARNING_CAP === 20);
ok('every pace has a label and a blurb saying what it does',
  Object.values(E.PACES).every((x) => x.label && x.blurb));

E.applyPace('gentle');
ok('gentle takes on fewer at once',
  E.CONFIG.MAX_NEW_PER_ROUND === 3 && E.CONFIG.LEARNING_CAP === 12);
ok('and keeps a sentence on tiles longer', E.CONFIG.SENTENCE_TILE_TOP === 3);
ok('and calls a word a sticking point sooner', E.CONFIG.STICKY_LAPSES === 2);
ok('a fresh word is still shown before it is asked',
  E.buildCard(comer, E.freshProgress(), sFor).intro === true);

E.applyPace('brisk');
ok('brisk takes on more', E.CONFIG.MAX_NEW_PER_ROUND === 10 && E.CONFIG.LEARNING_CAP === 40);
ok('and asks a word it has never shown you',
  E.buildCard(comer, E.freshProgress(), sFor).intro !== true);
ok('and sends a sentence to typing after one right answer',
  E.sentenceCard({ id: 'x', es: 'No sé.', en: 'I do not know.' }, { level: 2 }).band.key === 'translate');
ok('the allowance follows the pace',
  E.newWordAllowance(SEED.vocabulary, () => E.freshProgress()) === 10);

E.applyPace('gentle');
ok('and back down again',
  E.newWordAllowance(SEED.vocabulary, () => E.freshProgress()) === 3);
E.applyPace('steady');
ok('switching back restores every number',
  E.CONFIG.MAX_NEW_PER_ROUND === 5 && E.CONFIG.LEARNING_CAP === 20
  && E.CONFIG.INTRODUCE_UNTIL_SEEN === 1 && E.CONFIG.SENTENCE_TILE_TOP === 2
  && E.CONFIG.SENTENCE_MAX_NEW === 3 && E.CONFIG.STICKY_LAPSES === 3,
  'a pace that only sets some of them would leave the others stuck');

console.log('--- words still being learnt get half the review places ---');
{
  // Five on the way up among sixty long settled: by weight alone a round of
  // ten would take about one of the five.
  const book = {};
  const ws = SEED.vocabulary.slice(0, 65);
  ws.forEach((w, i) => { book[w.id] = { ...E.freshProgress(), timesSeen: 9, lastSeen: NOW,
    level: i < 5 ? 2 : 7 }; });
  const pfx = (id) => book[id];
  let low = 0, least = 99;
  for (let i = 0; i < 40; i++) {
    const r = E.pickRound(ws, pfx, NOW, 10, { maxNew: 0 });
    const n = r.filter((w) => book[w.id].level < E.CONFIG.SETTLED_LEVEL).length;
    low += n; least = Math.min(least, n);
    if (r.length !== 10 || new Set(r.map((w) => w.id)).size !== 10) least = -1;
  }
  ok('all five are in every round of ten, and nothing is drawn twice', least === 5, `least ${least}`);
  // With nothing settling, the round is drawn as it always was.
  ws.forEach((w) => { book[w.id].level = 7; });
  ok('with none on the way up the round is still full',
    E.pickRound(ws, pfx, NOW, 10, { maxNew: 0 }).length === 10);
}

console.log('--- learnt words leave the rounds ---');
{
  const DAY = 24 * 3600e3, t = Date.parse(NOW);
  const ago = (d) => new Date(t - d * DAY).toISOString();
  const ws = SEED.vocabulary.slice(0, 40);
  const book = {};
  // 10 at level 6, 20 learnt and seen yesterday, 5 learnt and unseen for a
  // month, 5 learnt but being missed.
  ws.forEach((w, i) => {
    book[w.id] = { ...E.freshProgress(), timesSeen: 6, level: i < 10 ? 6 : 10,
      lastSeen: i >= 25 && i < 30 ? ago(30 + i) : ago(1) };
    if (i >= 30) book[w.id].lapses = E.CONFIG.STICKY_LAPSES;
  });
  const pfx = (id) => book[id];
  const learnt = ws.slice(10, 30).map((w) => w.id), old = ws.slice(25, 30).map((w) => w.id);
  const sticky = ws.slice(30).map((w) => w.id);
  ok('a learnt word still being missed is not retired', sticky.every((id) => book[id].level === 10 && !E.isRetiredAt(book[id])));
  let leaked = 0, checks = 0, worst = 0;
  for (let i = 0; i < 30; i++) {
    const r = E.pickRound(ws, pfx, NOW, 15, { maxNew: 0 }).map((w) => w.id);
    const ret = r.filter((id) => learnt.includes(id) && E.isRetiredAt(book[id]));
    leaked += ret.filter((id) => !old.includes(id)).length;
    checks = Math.max(checks, ret.filter((id) => old.includes(id)).length);
    worst = Math.max(worst, ret.length);
  }
  ok('a learnt word seen recently is never drawn', leaked === 0, `leaked ${leaked}`);
  ok(`one long unseen comes back as a check, ${E.CONFIG.RETIRE_CHECKS_PER_ROUND} a round at most (${checks})`,
    checks === E.CONFIG.RETIRE_CHECKS_PER_ROUND && worst <= E.CONFIG.RETIRE_CHECKS_PER_ROUND);
  const stepR = E.pickRound(ws, pfx, NOW, 15, { maxNew: 0, retireAt: 5, checks: 0 }).map((w) => w.id);
  ok('a step leaves out everything at its target, with no checks', stepR.every((id) => book[id].level < 5
    || !E.isRetiredAt(book[id], 5)));
  ok(`retiring is at level ${E.CONFIG.RETIRE_LEVEL}, the top of the sentence stage`, E.CONFIG.RETIRE_LEVEL === 10
    && !E.isRetiredAt({ timesSeen: 3, level: 9 }) && E.isRetiredAt({ timesSeen: 3, level: 10 }));
  const w5 = E.selectionWeight({ ...E.freshProgress(), timesSeen: 3, level: 7, lastSeen: NOW }, NOW);
  const w8 = E.selectionWeight({ ...E.freshProgress(), timesSeen: 3, level: 8, lastSeen: NOW }, NOW);
  ok(`from level 8 a word is drawn more sparingly (${w5} at 7, ${w8} at 8)`, w8 <= (w5 - 1) * E.CONFIG.SPARING_FACTOR + 1e-9);
  ok('the level-6 words are still asked in an ordinary round', E.pickRound(ws, pfx, NOW, 15, { maxNew: 0 })
    .filter((w) => book[w.id].level === 6).length > 0);
}

console.log('--- a round of sentences is varied ---');
{
  // Ten sentences on "ir", ten on "comer", ten on other words, all new.
  const pool = [];
  for (let i = 0; i < 10; i++) pool.push({ id: 'i' + i, es: `ir ${i}`, k: ['ir'] });
  for (let i = 0; i < 10; i++) pool.push({ id: 'c' + i, es: `comer ${i}`, k: ['comer'] });
  for (let i = 0; i < 10; i++) pool.push({ id: 'o' + i, es: `otro ${i}`, k: ['w' + i] });
  pool.push({ id: 'dup', es: 'otro 0', k: ['zz'] });
  const book = {};
  const pf = (id) => book[id] || E.freshProgress();
  const opts = { maxNew: 10, keysOf: (x) => x.k, rankOf: (x) => pool.indexOf(x) };
  const r = E.pickSentenceRound(pool, pf, NOW, 10, opts);
  ok('the round is full', r.length === 10);
  ok('no two sentences share a content word while there is a choice',
    r.filter((x) => x.k[0] === 'ir').length === 1 && r.filter((x) => x.k[0] === 'comer').length === 1);
  ok('and the same words under two ids never share a round', !(r.some((x) => x.id === 'o0') && r.some((x) => x.id === 'dup')));
  // Everything answered right just now rests; one got wrong comes back.
  for (const x of pool) book[x.id] = { ...E.freshProgress(), timesSeen: 1, level: 2, correctStreak: 1, lastSeen: NOW };
  book.c3 = { ...book.c3, correctStreak: 0 };
  const extra = { id: 'new1', es: 'nuevo', k: ['nuevo'] };
  const r2 = E.pickSentenceRound(pool.concat(extra), pf, NOW, 3, opts);
  ok('a sentence got right just now rests, and a miss and a new one come first',
    r2.some((x) => x.id === 'c3') && r2.some((x) => x.id === 'new1'), r2.map((x) => x.id).join(','));
  const later = new Date(Date.parse(NOW) + (E.CONFIG.SENTENCE_REST_HOURS + 1) * 3600e3).toISOString();
  ok('and comes back once it has rested', E.pickSentenceRound(pool, pf, later, 10, opts).length === 10);
  ok('a round words being learnt come first among new ones',
    E.pickSentenceRound([{ id: 'a', es: 'a', k: ['a'] }, { id: 'b', es: 'b', k: ['b'] }], () => E.freshProgress(), NOW, 1,
      { maxNew: 1, keysOf: (x) => x.k, rankOf: (x) => (x.id === 'a' ? 0 : 1), boostOf: (x) => (x.id === 'b' ? 1 : 0) })[0].id === 'b');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
