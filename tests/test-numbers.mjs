/* Numbers on their own, and rounds that do not repeat.

   The number words no longer arrive as new words in ordinary rounds (they
   came fourteen in a row in Words 151 to 300); A1 has a numbers step whose
   drill (numbers.js) asks random numbers three ways round. And a topic or a
   Levels step gets its own new-word allowance, counted on its own words, so
   Twenty everyday verbs is not the same eight verbs every round. */
import { chromium } from 'playwright';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const N = require('../numbers.js');

let pass = 0, fail = 0, pe = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('!! FAIL', name, extra); } };

console.log('--- numbers.js ---');
const spelt = {
  0: 'cero', 16: 'dieciséis', 21: 'veintiuno', 22: 'veintidós', 30: 'treinta', 47: 'cuarenta y siete',
  100: 'cien', 101: 'ciento uno', 115: 'ciento quince', 500: 'quinientos', 777: 'setecientos setenta y siete',
  1000: 'mil', 1250: 'mil doscientos cincuenta', 2026: 'dos mil veintiséis', 21000: 'veintiún mil',
  31000: 'treinta y un mil', 100000: 'cien mil',
};
const wrongSpelt = Object.entries(spelt).filter(([n, s]) => N.spell(Number(n)) !== s);
ok('spells the awkward ones right (16, 21, 22, 100, 101, 500, 1000, 2026, 21000)', wrongSpelt.length === 0, JSON.stringify(wrongSpelt));
ok('and accepts the feminine forms too', N.spellings(200).includes('doscientas') && N.spellings(21).includes('veintiuna'));
ok('writes 12500 with a point, as Spain does, and 2026 without', N.digits(12500) === '12.500' && N.digits(2026) === '2026');
ok('reads digits with a point, a comma or spaces', N.readDigits('1.250') === 1250 && N.readDigits('1,250') === 1250
  && N.readDigits(' 47 ') === 47 && N.readDigits('cuarenta') === null);
ok('reads the words back to a number, whatever the accents', N.readWords('veintidos') === 22 && N.readWords('Cuarenta y siete') === 47);
let roundTrip = true;
for (let n = 0; n < 10000; n++) if (N.readWords(N.spell(n)) !== n) { roundTrip = false; break; }
ok('every number up to 9999 spells and reads back to itself', roundTrip);

const g = (n, dir, typed) => N.grade({ n, dir }, typed);
ok('write: the words are right, accents or not', g(22, 'write', 'veintidós').correct && g(22, 'write', 'veintidos').correct);
ok('write: another number spelt right is wrong, not almost', !g(47, 'write', 'cuarenta y seis').correct
  && !g(47, 'write', 'cuarenta y seis').almost && g(47, 'write', 'cuarenta y seis').reason === 'another number');
ok('write: a letter out of the right number is almost', g(47, 'write', 'cuarenta y sieta').almost);
ok('write: digits are not the words', !g(47, 'write', '47').correct && g(47, 'write', '47').reason === 'in words, not digits');
ok('read and hear: digits, and nothing near counts', g(47, 'read', '47').correct && !g(47, 'read', '46').correct
  && !g(47, 'read', '46').almost && g(1250, 'hear', '1.250').correct);
ok('hear: spelt out instead is still understood', g(47, 'hear', 'cuarenta y siete').correct);

const r = N.round(15, { canHear: true });
ok('a round is fifteen different numbers', r.length === 15 && new Set(r.map((x) => x.n)).size === 15);
let draws = [];
for (let i = 0; i < 4000; i++) draws.push(N.drawNumber());
const upTo100 = draws.filter((n) => n <= 100).length / draws.length;
ok(`mostly up to a hundred (${Math.round(upTo100 * 100)}%), and nothing past 9999`, upTo100 > 0.6 && upTo100 < 0.8 && Math.max(...draws) <= 9999);
const dirs = (canHear) => { const out = {}; for (let i = 0; i < 200; i++) for (const x of N.round(15, { canHear })) out[x.dir] = (out[x.dir] || 0) + 1; return out; };
const withVoice = dirs(true), noVoice = dirs(false);
ok(`all three ways round with a voice (${JSON.stringify(withVoice)})`, withVoice.write > withVoice.read && withVoice.hear > 0);
ok('and no hearing without one', !noVoice.hear && noVoice.read > 0);
let bigWrite = 0, bigOther = 0;
for (let i = 0; i < 300; i++) for (const x of N.round(15, { canHear: true })) {
  if (x.n > N.WRITE_MAX) { if (x.dir === 'write') bigWrite++; else bigOther++; }
}
ok(`nothing over ${N.WRITE_MAX} is asked in words, but thousands still come up to read and hear (${bigOther})`,
  bigWrite === 0 && bigOther > 100);

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
async function open(init) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 760 } });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => { pe++; console.log('  !! PAGEERROR:', e.message); });
  await p.goto('file:///home/user/idioma/index.html');
  await p.waitForTimeout(400);
  return { ctx, p };
}
const toLevels = async (p) => { await p.click('.tab[data-screen="levels"]'); await p.waitForTimeout(200); };

console.log('--- number words are not new words ---');
{
  const { ctx, p } = await open();
  // Everything taught before the numbers, met and settled: next in teaching
  // order would be uno, dos, tres.
  await p.evaluate(() => {
    const st = window.Idioma.state, E = window.Idioma.Engine, S = window.Idioma.Store, T = window.TeachingOrder;
    const now = new Date().toISOString();
    const uno = T.rankOf('uno');
    for (const w of S.allWords(st)) if (T.rankOf(w.id) < uno) st.progress[w.id] = { ...E.freshProgress(), level: 7, timesSeen: 6, lastSeen: now };
    S.saveNow(st);
  });
  await p.reload(); await p.waitForTimeout(400);
  const fresh = await p.evaluate(() => {
    const st = window.Idioma.state, E = window.Idioma.Engine, S = window.Idioma.Store, T = window.TeachingOrder;
    const prog = (id) => S.peekProgress(st, id);
    return E.pickRound(S.allWords(st), prog, new Date().toISOString(), 15,
      { rankOf: T.rankOf, maxNew: 5, canIntroduce: (w) => w.pos !== 'number' })
      .filter((w) => !prog(w.id).timesSeen).map((w) => w.id);
  });
  ok(`the engine leaves out what canIntroduce refuses (${fresh.join(', ')})`, fresh.length === 5
    && fresh.every((id) => !/^(uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|veinte|cien|mil)$/.test(id)));
  await p.click('#btn-start'); await p.waitForTimeout(300);
  const roundNew = await p.evaluate(() => window.Idioma.round.queue
    .filter((w) => !window.Idioma.Store.peekProgress(window.Idioma.state, w.id).timesSeen).map((w) => `${w.id}:${w.pos}`));
  ok(`an ordinary round brings in no number words (${roundNew.join(', ')})`, roundNew.length > 0
    && roundNew.every((x) => !x.endsWith(':number')));
  ok('but the words before them still come back', await p.evaluate(() => window.Idioma.round.queue.length >= 10));

  // Asking for them by name still brings them in.
  await p.click('.tab[data-screen="course"]'); await p.waitForTimeout(200);
  await p.click('#topics-fold summary'); await p.waitForTimeout(150);
  await p.click('.topic[data-topic="numbers"] [data-act="practise-topic"]'); await p.waitForTimeout(350);
  const topicNew = await p.evaluate(() => window.Idioma.round.queue
    .filter((w) => !window.Idioma.Store.peekProgress(window.Idioma.state, w.id).timesSeen).map((w) => w.pos));
  ok(`the Numbers topic still teaches them (${topicNew.join(', ')})`, topicNew.includes('number'));
  await ctx.close();
}

console.log('--- a step gets its own allowance ---');
{
  const { ctx, p } = await open();
  // The learner's own case: eighteen words settling elsewhere, eight of the
  // twenty everyday verbs met.
  const set = await p.evaluate(() => {
    const st = window.Idioma.state, E = window.Idioma.Engine, S = window.Idioma.Store;
    const now = new Date().toISOString();
    const verbs = window.LEVELS[0].steps.find((s) => s.id === 'a1-everyday-verbs').ids;
    const others = S.allWords(st).filter((w) => !verbs.includes(w.id)).slice(0, 18);
    for (const w of others) st.progress[w.id] = { ...E.freshProgress(), level: 2, timesSeen: 2, lastSeen: now };
    for (const id of verbs.slice(0, 8)) st.progress[id] = { ...E.freshProgress(), level: 3, timesSeen: 3, lastSeen: now };
    st.settings.pace = 'steady';
    S.saveNow(st);
    return { verbs, bank: E.newWordAllowance(S.allWords(st), (id) => S.peekProgress(st, id)) };
  });
  await p.reload(); await p.waitForTimeout(400);
  await toLevels(p);
  await p.click('[data-practise="a1-everyday-verbs"]'); await p.waitForTimeout(300);
  const q = await p.evaluate(() => window.Idioma.round.queue.map((w) => ({ id: w.id,
    met: !!window.Idioma.Store.peekProgress(window.Idioma.state, w.id).timesSeen })));
  const newOnes = q.filter((x) => !x.met).length;
  ok(`the bank-wide allowance is small here (${set.bank})`, set.bank <= 2);
  ok(`but the step brings in its own five new verbs: a round of ${q.length}, ${newOnes} new`, newOnes === 5 && q.length === 13
    && q.every((x) => set.verbs.includes(x.id)));
  ok('and the start line says so', /Up to 5 new words/.test(await p.textContent('#start-blurb')));
  await ctx.close();
}

console.log('--- the numbers step ---');
{
  const { ctx, p } = await open();
  await toLevels(p);
  ok('A1 has a numbers step', await p.isVisible('[data-step="a1-numbers"]')
    && /Not started: 27 of your last 30/.test(await p.textContent('[data-step="a1-numbers"] .measure')));
  const wordsSteps = await p.evaluate(() => window.LEVELS.flatMap((l) => l.steps).filter((s) => s.kind === 'words').length);
  ok('and the words steps count no number words', await p.evaluate(() => {
    const st = window.Idioma.state, S = window.Idioma.Store, T = window.TeachingOrder;
    const list = S.allWords(st).filter((w) => w.pos !== 'number').sort((a, b) => T.rankOf(a.id) - T.rankOf(b.id));
    return /of 150 words/.test(document.querySelector('[data-step="a1-words-2"] .measure').textContent)
      && list.slice(150, 300).every((w) => w.pos !== 'number');
  }) && wordsSteps > 0);
  await p.click('[data-practise="a1-numbers"]'); await p.waitForTimeout(300);
  ok('the months are A1 words, next to the days', await p.evaluate(() => {
    const st = window.Idioma.state, S = window.Idioma.Store, T = window.TeachingOrder;
    const list = S.allWords(st).filter((w) => w.pos !== 'number').sort((a, b) => T.rankOf(a.id) - T.rankOf(b.id)).slice(0, 300).map((w) => w.id);
    return ['enero', 'mayo', 'diciembre', 'fecha', 'fin-de-semana'].every((id) => list.includes(id))
      && T.rankOf('enero') - T.rankOf('domingo') <= 2;
  }));
  ok('Practise starts a numbers round', await p.evaluate(() => window.Idioma.round.numbers && window.Idioma.round.queue.length === 15)
    && /Numbers/.test(await p.textContent('#picker-summary-text')));
  const seen = new Set();
  for (let i = 0; i < 15; i++) {
    const c = await p.evaluate(() => ({ dir: window.__card.dir, prompt: window.__card.prompt, accepted: window.__card.accepted,
      n: window.__card.item.n, mic: !document.querySelector('#btn-mic') || document.querySelector('#btn-mic').hidden,
      promptShown: !document.querySelector('#card-prompt').hidden }));
    seen.add(c.dir);
    if (c.dir === 'write' && !seen.has('checked-write')) {
      seen.add('checked-write');
      ok(`a write card shows the digits and wants the words (${c.prompt} → ${c.accepted[0]})`,
        c.prompt === N.digits(c.n) && c.accepted[0] === N.spell(c.n) && c.mic && c.promptShown);
    }
    if (c.dir === 'read' && !seen.has('checked-read')) {
      seen.add('checked-read');
      ok(`a read card shows the words and wants the digits (${c.prompt} → ${c.accepted[0]})`,
        c.prompt === N.spell(c.n) && c.accepted[0] === N.digits(c.n));
    }
    // One wrong on purpose, on the first card, to see the verdict say why.
    if (i === 0) {
      await p.fill('#answer', c.dir === 'write' ? N.spell(c.n === 5 ? 6 : 5) : String(c.n === 5 ? 6 : 5));
      await p.click('#btn-submit'); await p.waitForTimeout(40);
      ok('a different number is wrong, and the verdict says so', await p.evaluate(() => document.querySelector('#card').classList.contains('wrong'))
        && /another number/.test(await p.textContent('#verdict-detail')));
    } else {
      await p.fill('#answer', c.accepted[0]); await p.click('#btn-submit'); await p.waitForTimeout(40);
      if (i === 1) ok('the right one is right', await p.evaluate(() => document.querySelector('#card').classList.contains('correct')));
    }
    if (c.dir !== 'write' && !seen.has('checked-context')) {
      seen.add('checked-context');
      ok('and a digits card shows the words with the answer', (await p.textContent('#verdict-context')).trim() === N.spell(c.n));
    }
    await p.click('#btn-next'); await p.waitForTimeout(40);
  }
  const rec = await p.evaluate(() => window.Idioma.state.drills.numbers);
  ok(`the answers are kept in one record (${rec && rec.recent})`, rec && rec.n === 15 && rec.recent === '0' + '1'.repeat(14));
  ok('no word has moved', await p.evaluate(() => Object.keys(window.Idioma.state.progress).length === 0));
  ok('the end of the round says where the step stands', /14 of your last 15 right; the A1 step wants 27 of 30/.test(await p.textContent('#end-movers')));
  await p.click('#btn-again'); await p.waitForTimeout(200);
  ok('Another round is numbers again', await p.evaluate(() => !!window.Idioma.round.numbers));
  await p.evaluate(() => {
    const st = window.Idioma.state, now = new Date().toISOString();
    st.drills.numbers = { n: 40, r: 37, recent: '1'.repeat(27) + '000', at: now };
    window.Idioma.Store.saveNow(st);
  });
  await p.reload(); await p.waitForTimeout(400);
  await toLevels(p);
  ok('27 of the last 30 finishes the step', await p.evaluate(() => document.querySelector('[data-step="a1-numbers"]').classList.contains('done'))
    && /27 of your last 30 right/.test(await p.textContent('[data-step="a1-numbers"] .measure')));
  await ctx.close();
}

console.log('--- heard: read aloud, typed as digits ---');
{
  const { ctx, p } = await open(() => {
    window.__spoken = [];
    const synth = { speaking: false, pending: false,
      getVoices: () => [{ name: 'Mónica', lang: 'es-ES', localService: true }],
      speak(u) { if (u.text.trim()) window.__spoken.push(u.text); setTimeout(() => { u.onstart && u.onstart(); u.onend && u.onend(); }, 0); },
      cancel() {}, addEventListener() {} };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  });
  await toLevels(p);
  await p.click('[data-practise="a1-numbers"]'); await p.waitForTimeout(300);
  let found = null;
  for (let i = 0; i < 15 && !found; i++) {
    const c = await p.evaluate(() => ({ dir: window.__card.dir, n: window.__card.item.n }));
    if (c.dir === 'hear') { found = c; break; }
    await p.fill('#answer', await p.evaluate(() => window.__card.accepted[0])); await p.click('#btn-submit'); await p.waitForTimeout(30);
    await p.click('#btn-next'); await p.waitForTimeout(30);
  }
  if (!found) ok('a round with a voice has a heard card (none drawn this time, which is rare)', true);
  else {
    await p.waitForTimeout(100);
    ok(`it reads the words, not the digits (${found.n})`, await p.evaluate((w) => window.__spoken.includes(w), N.spell(found.n))
      && await p.isHidden('#card-prompt'));
    await p.fill('#answer', N.digits(found.n)); await p.click('#btn-submit'); await p.waitForTimeout(40);
    ok('the digits are right, and the words are shown with them', await p.evaluate(() => document.querySelector('#card').classList.contains('correct'))
      && (await p.textContent('#verdict-context')).trim() === N.spell(found.n) && await p.isHidden('#verdict-en'));
  }
  await ctx.close();
}

console.log('--- a save from before, and two devices ---');
{
  const { ctx, p } = await open(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('idioma.state.v1', JSON.stringify({ version: 1, savedAt: '2026-12-01T00:00:00Z',
      settings: { roundSize: 15, mode: 'words' }, progress: { treinta: { level: 6, timesSeen: 4 } },
      drills: { 'present|regular|A1': { n: 3, r: 3, recent: '111', at: '2026-12-01T00:00:00Z' } },
      customWords: [], customSentences: [], editedWords: {}, stats: {} }));
  });
  ok('an old save loads with its number word kept and no numbers record', await p.evaluate(() =>
    window.Idioma.state.progress.treinta.level === 6 && !window.Idioma.state.drills.numbers
    && window.Idioma.state.drills['present|regular|A1'].n === 3));
  const back = await p.evaluate(() => {
    const st = window.Idioma.state;
    st.drills.numbers = { n: 2, r: 1, recent: '10', at: '2026-12-02T00:00:00Z' };
    return window.Idioma.Store.parseImport(window.Idioma.Store.exportJson ? window.Idioma.Store.exportJson(st) : JSON.stringify(st)).drills.numbers;
  });
  ok('the numbers record survives an export and import', back && back.recent === '10');
  const merged = await p.evaluate(() => window.Sync.merge(
    { savedAt: '2026-12-01T00:00:00Z', progress: {}, drills: { numbers: { n: 5, r: 5, recent: '11111', at: '2026-12-01T00:00:00Z' } } },
    { savedAt: '2026-12-02T00:00:00Z', progress: {}, drills: { numbers: { n: 9, r: 8, recent: '111111110', at: '2026-12-02T00:00:00Z' } } }).drills);
  ok('and merges between devices, the later winning', merged.numbers.n === 9, JSON.stringify(merged));
  await ctx.close();
}

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
console.log('pageerror =', pe);
process.exit(fail || pe ? 1 : 0);
