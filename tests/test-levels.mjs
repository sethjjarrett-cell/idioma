/* The Levels tab: A1 to B2 as steps, each measured on what the app already
   keeps, the next level locked until this one is passed (by its test, for
   A1 and A2), and Practise starting exactly the round a step is measured on.
   Verb endings answers and test results are recorded for it, saved, and
   merged between devices. The test itself is tests/test-level-test.mjs. */
import { chromium } from 'playwright';

let pass = 0, fail = 0, pe = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('!! FAIL', name, extra); } };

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
const stepDone = (p, id) => p.evaluate((i) => document.querySelector(`[data-step="${i}"]`).classList.contains('done'), id);

console.log('--- a fresh start ---');
{
  const { ctx, p } = await open();
  ok('there is a Levels tab, and all five tabs fit a phone', await p.isVisible('.tab[data-screen="levels"]')
    && await p.evaluate(() => [...document.querySelectorAll('.tab')].every((t) => t.getBoundingClientRect().right <= 390)));
  await toLevels(p);
  ok('it is working on A1', /Working on A1/.test(await p.textContent('#level-head')));
  ok('A1 is open with its steps, each with a target', await p.evaluate(() => document.querySelector('[data-level="A1"]').open)
    && (await p.$$('[data-level="A1"] .lstep')).length >= 8
    && /135 needed/.test(await p.textContent('[data-step="a1-words-1"] .measure')));
  ok('A2, B1 and B2 are there but locked', await p.evaluate(() => ['A2', 'B1', 'B2'].every((id) =>
    document.querySelector(`[data-level="${id}"]`).classList.contains('locked'))));
  ok('and their buttons do nothing yet', await p.isDisabled('[data-practise="a2-pret-reg"]'));

  console.log('--- practise starts the right round ---');
  await p.click('[data-practise="a1-words-1"]'); await p.waitForTimeout(300);
  const ids = await p.evaluate(() => window.Idioma.round.queue.map((w) => w.id));
  const first150 = await p.evaluate(() => {
    const T = window.TeachingOrder, S = window.Idioma.Store;
    return S.allWords(window.Idioma.state).filter((w) => w.pos !== 'number').sort((a, b) => T.rankOf(a.id) - T.rankOf(b.id)).slice(0, 150).map((w) => w.id);
  });
  ok(`a words step draws only its own words (${ids.length})`, ids.length > 0 && ids.every((id) => first150.includes(id)));
  ok('and the start line names it', /Your first 150 words/.test(await p.textContent('#picker-summary-text')));

  await toLevels(p);
  await p.click('[data-practise="a1-present-reg"]'); await p.waitForTimeout(300);
  const v = await p.evaluate(() => ({ mode: window.Idioma.state.settings.mode, tense: window.Idioma.state.settings.tense,
    kind: window.Idioma.state.settings.verbKind, prompt: window.__card.prompt }));
  ok('a verb step runs that tense on those verbs', v.mode === 'verbs' && v.tense === 'present' && v.kind === 'regular'
    && await p.evaluate((inf) => window.Verbs.drillKind(inf).regular, v.prompt));
  // Only A1's own verbs: the ones in its words steps.
  const a1Verbs = await p.evaluate(() => {
    const S = window.Idioma.Store, st = window.Idioma.state, T = window.TeachingOrder;
    const all = S.allWords(st), ordered = all.filter((w) => w.pos !== 'number').sort((a, b) => T.rankOf(a.id) - T.rankOf(b.id));
    const ids = new Set();
    for (const s of window.LEVELS[0].steps.filter((x) => x.kind === 'words')) {
      (s.ids ? all.filter((w) => s.ids.includes(w.id)) : ordered.slice(s.from, s.to)).forEach((w) => ids.add(w.es));
    }
    return [...ids];
  });
  const roundVerbs = await p.evaluate(() => [...new Set(window.Idioma.round.queue.map((x) => x.infinitive))]);
  ok(`and only A1's verbs (${roundVerbs.join(', ')})`, roundVerbs.every((v) => a1Verbs.includes(v)));
  ok('the chip says so', /A1 verbs/.test(await p.textContent('#picker-summary-text')));
  // Answer thirty right: the step is measured on the last thirty.
  for (let i = 0; i < 30; i++) {
    if (await p.isVisible('#btn-again')) { await p.click('#btn-again'); await p.waitForTimeout(150); }
    const a = await p.evaluate(() => window.__card.accepted[0]);
    await p.fill('#answer', a); await p.click('#btn-submit'); await p.waitForTimeout(30);
    await p.click('#btn-next'); await p.waitForTimeout(30);
  }
  const rec = await p.evaluate(() => window.Idioma.state.drills['present|regular|A1']);
  ok(`verb answers are recorded per tense, kind and level (${rec && rec.recent})`, rec && rec.recent === '1'.repeat(30) && rec.n === 30);
  ok('and an A1 verb counts for every level above too', await p.evaluate(() =>
    ['A2', 'B1', 'B2'].every((l) => (window.Idioma.state.drills[`present|regular|${l}`] || {}).n === 30)));
  await toLevels(p);
  ok('and thirty right finishes the step', await stepDone(p, 'a1-present-reg'));
  ok('the step says how it stands', /30 of your last 30 right/.test(await p.textContent('[data-step="a1-present-reg"] .measure')));

  await p.click('[data-practise="a1-ser-estar"]'); await p.waitForTimeout(300);
  ok('a grammar step runs that lesson', await p.evaluate(() => window.Idioma.state.settings.mode === 'grammar'
    && window.Idioma.state.settings.grammar === 'ser-estar' && !!window.__card.grammar));
  await toLevels(p);
  await p.click('[data-practise="a1-write"]'); await p.waitForTimeout(300);
  ok('a sentences step runs Write it at that level, into Spanish', await p.evaluate(() =>
    window.__card.isWrite && !window.__card.toEnglish && window.__card.item.level === 'basic'));
  await toLevels(p);
  await p.click('[data-practise="a1-course"]'); await p.waitForTimeout(300);
  ok('a Course step opens the unit', await p.isVisible('#unit-view') && /Meeting people/.test(await p.textContent('.unit-head')));
  await ctx.close();
}

console.log('--- finishing A1 opens its test, and passing that opens A2 ---');
{
  const { ctx, p } = await open();
  await p.evaluate(() => {
    const st = window.Idioma.state, E = window.Idioma.Engine, S = window.Idioma.Store, T = window.TeachingOrder;
    const now = new Date().toISOString();
    const a1Words = S.allWords(st).filter((w) => w.pos !== 'number').sort((a, b) => T.rankOf(a.id) - T.rankOf(b.id)).slice(0, 300).map((w) => w.id)
      .concat(window.LEVELS[0].steps.find((s) => s.id === 'a1-everyday-verbs').ids);
    for (const id of a1Words) st.progress[id] = { ...E.freshProgress(), level: 6, timesSeen: 5, lastSeen: now };
    const full = (r) => ({ n: 30, r, recent: '1'.repeat(r) + '0'.repeat(30 - r), at: now });
    st.drills = { 'present|regular|A1': full(30), 'present|irregular|A1': full(28),
      'progressive|both|A1': full(28), numbers: full(27) };
    st.grammar = {};
    for (const id of ['ser-estar', 'gender', 'tener', 'hay-esta', 'ir-a', 'little-words']) {
      for (const it of window.GRAMMAR.lessons.find((l) => l.id === id).items) {
        st.grammar[`${id}|${it.es}`] = { n: 1, r: 1, last: 'r', streak: 1, at: now };
      }
    }
    for (const x of window.WRITING.items.filter((i) => i.level === 'basic').slice(0, 20)) {
      st.writing[x.id] = { ...E.freshProgress(), level: 3, timesSeen: 2, lastSeen: now };
    }
    st.units = {};
    for (const id of ['u1', 'u2']) {
      const u = window.UNITS.find((x) => x.id === id);
      for (const w of u.words) if (!st.progress[w]) st.progress[w] = { ...E.freshProgress(), level: 2, timesSeen: 1, lastSeen: now };
      st.units[id] = { read: now, retold: now, write: Object.fromEntries(u.tasks.map((t) => [t.id, { text: 'hola', at: now }])) };
    }
    S.saveNow(st);
  });
  await p.reload(); await p.waitForTimeout(400);
  await toLevels(p);
  const a1 = await p.evaluate(() => document.querySelector('[data-level="A1"]').classList.contains('done'));
  const missing = await p.$$eval('[data-level="A1"] .lstep:not(.done):not(.ltest) h3', (els) => els.map((e) => e.textContent));
  ok(`with every step met, A1's steps are all done (${missing.join(', ') || 'all met'})`, missing.length === 0);
  ok('but A1 is not done without its test', !a1 && /Working on A1/.test(await p.textContent('#level-head'))
    && /pass the A1 test, and A2 opens/.test(await p.textContent('#level-head')));
  ok('A2 is still locked, and says what opens it', await p.evaluate(() => document.querySelector('[data-level="A2"]').classList.contains('locked'))
    && /Opens when you pass the A1 test/.test(await p.textContent('[data-level="A2"] .level-body')));
  ok('the test is open, and the button to press', (await p.textContent('[data-level-test="A1"]')).trim() === 'Take the test'
    && await p.evaluate(() => document.querySelector('[data-level-test="A1"]').classList.contains('primary'))
    && /Open: 15 of 15 steps done/.test(await p.textContent('[data-step="A1-test"] .measure')));
  await p.click('[data-level-test="A1"]'); await p.waitForTimeout(100);
  ok('and taking it now is not testing out', /15 questions/.test(await p.textContent('#level-test'))
    && !/Testing out/.test(await p.textContent('#level-test')));
  await p.click('[data-test="close"]'); await p.waitForTimeout(100);
  await p.evaluate(() => {
    const st = window.Idioma.state, now = new Date().toISOString();
    window.Idioma.Store.recordLevelTest(st, 'A1', 12 / 15, true, false, now);
    window.Idioma.Store.saveNow(st);
  });
  await p.reload(); await p.waitForTimeout(400);
  await toLevels(p);
  ok('passed, A1 is done', await p.evaluate(() => document.querySelector('[data-level="A1"]').classList.contains('done'))
    && /Passed on .*, best 80%$/.test((await p.textContent('[data-step="A1-test"] .measure')).trim()));
  ok('A2 is open and current', /Working on A2/.test(await p.textContent('#level-head'))
    && /A1 passed/.test(await p.textContent('#level-head'))
    && await p.evaluate(() => !document.querySelector('[data-level="A2"]').classList.contains('locked')));
  ok('its buttons work now', !(await p.isDisabled('[data-practise="a2-pret-reg"]')));
  ok('and A1, passed, can still be practised to keep it fresh', !(await p.isDisabled('[data-practise="a1-words-1"]'))
    && !(await p.isDisabled('[data-practise="a1-numbers"]')));
  ok('B1 is still locked', await p.evaluate(() => document.querySelector('[data-level="B1"]').classList.contains('locked')));
  ok('and its note says the A2 test opens it', /Opens when you pass the A2 test/.test(await p.textContent('[data-level="B1"] .level-body')));
  await ctx.close();
}

console.log('--- B1 has no test: every step opens B2 ---');
{
  const { ctx, p } = await open();
  await p.evaluate(() => {
    const st = window.Idioma.state, now = new Date().toISOString();
    st.levelTests = { A1: { tries: 1, best: 0.8, passed: true, passedAt: now, early: true, at: now },
      A2: { tries: 1, best: 0.8, passed: true, passedAt: now, early: true, at: now } };
    window.Idioma.Store.saveNow(st);
  });
  await p.reload(); await p.waitForTimeout(400);
  await toLevels(p);
  ok('both tests passed early: B1 is current, with A1 and A2 passed but not done', /Working on B1/.test(await p.textContent('#level-head'))
    && await p.evaluate(() => ['A1', 'A2'].every((id) => {
      const el = document.querySelector(`[data-level="${id}"]`);
      return el.classList.contains('passed') && !el.classList.contains('done');
    })));
  ok('B1 says finish every step', /Finish them all and B2 opens/.test(await p.textContent('#level-head')));
  ok('B2 is locked until every step of B1 is done', /Opens when every step of B1 is done/.test(await p.textContent('[data-level="B2"] .level-body')));
  await ctx.close();
}

console.log('--- 27 of the last 30 means 27 ---');
{
  const { ctx, p } = await open();
  await p.evaluate(() => {
    const st = window.Idioma.state, now = new Date().toISOString();
    st.drills = { 'present|regular|A1': { n: 30, r: 26, recent: '1'.repeat(26) + '0000', at: now } };
    window.Idioma.Store.saveNow(st);
  });
  await p.reload(); await p.waitForTimeout(400);
  await toLevels(p);
  ok('26 of the last 30 is not yet enough', !(await stepDone(p, 'a1-present-reg'))
    && /26 of your last 30 right; 27 of 30 needed/.test(await p.textContent('[data-step="a1-present-reg"] .measure')));
  await ctx.close();
}

console.log('--- a step puts what needs work first, and refreshes the rest ---');
{
  const { ctx, p } = await open();
  const verbs = await p.evaluate(() => {
    const st = window.Idioma.state, E = window.Idioma.Engine, now = new Date().toISOString();
    const ids = window.LEVELS[0].steps.find((s) => s.id === 'a1-everyday-verbs').ids;
    ids.forEach((id, i) => { st.progress[id] = { ...E.freshProgress(), level: i < 10 ? 6 : 3, timesSeen: 4, lastSeen: now }; });
    st.settings.roundSize = 15;
    window.Idioma.Store.saveNow(st);
    return ids;
  });
  await p.reload(); await p.waitForTimeout(400);
  await toLevels(p);
  await p.click('[data-practise="a1-everyday-verbs"]'); await p.waitForTimeout(300);
  const q = await p.evaluate(() => window.Idioma.round.queue.map((w) => w.id));
  ok(`the ten still short of level 5 come first (${q.slice(0, 10).join(', ')})`, q.slice(0, 10).every((id) => verbs.slice(10).includes(id)));
  ok(`and the round is filled up from the ones already there (${q.length})`, q.length === 15
    && q.slice(10).every((id) => verbs.slice(0, 10).includes(id)) && new Set(q).size === 15);
  ok('the start line says they come after, as a refresher', /10 already at level 5 come after the rest, as a refresher/.test(await p.textContent('#start-blurb')));
  await p.evaluate(() => {
    const st = window.Idioma.state;
    for (const id of window.LEVELS[0].steps.find((s) => s.id === 'a1-everyday-verbs').ids) st.progress[id].level = 6;
    window.Idioma.Store.saveNow(st);
  });
  await p.reload(); await p.waitForTimeout(400);
  await toLevels(p);
  await p.click('[data-practise="a1-everyday-verbs"]'); await p.waitForTimeout(300);
  ok('with all twenty there, the step still runs, as a refresher', await p.evaluate(() => window.Idioma.round && window.Idioma.round.queue.length === 15)
    && /rounds are a refresher/.test(await p.textContent('#start-blurb')));
  await p.evaluate(() => {
    const st = window.Idioma.state, now = new Date().toISOString();
    for (const id of window.LEVELS[0].steps.find((s) => s.id === 'a1-everyday-verbs').ids) Object.assign(st.progress[id], { level: 10, lastSeen: now });
    window.Idioma.Store.saveNow(st);
  });
  await p.reload(); await p.waitForTimeout(400);
  await toLevels(p);
  await p.click('[data-practise="a1-everyday-verbs"]'); await p.waitForTimeout(300);
  ok('only when every word is fully learnt and seen lately is there nothing to do', !(await p.evaluate(() => !!window.Idioma.round)));
  await ctx.close();
}

console.log('--- saved, merged, and an old save ---');
{
  const { ctx, p } = await open(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('idioma.state.v1', JSON.stringify({ version: 1, savedAt: '2026-10-01T00:00:00Z',
      settings: { roundSize: 15, mode: 'words' }, progress: { ser: { level: 6, timesSeen: 4 } },
      customWords: [], customSentences: [], editedWords: {}, stats: {} }));
  });
  ok('a save from before Levels loads with no verb record and its progress kept', await p.evaluate(() =>
    JSON.stringify(window.Idioma.state.drills) === '{}' && window.Idioma.state.progress.ser.level === 6));
  ok('and with no level tests: nothing passed, nothing lost', await p.evaluate(() =>
    JSON.stringify(window.Idioma.state.levelTests) === '{}'));
  await toLevels(p);
  ok('and the tab draws from it', /Working on A1/.test(await p.textContent('#level-head')));
  const merged = await p.evaluate(() => window.Sync.merge(
    { savedAt: '2026-11-01T00:00:00Z', progress: {}, drills: { 'present|regular': { n: 5, r: 5, recent: '11111', at: '2026-11-01T00:00:00Z' } } },
    { savedAt: '2026-11-02T00:00:00Z', progress: {}, drills: { 'present|regular': { n: 9, r: 8, recent: '111111110', at: '2026-11-02T00:00:00Z' },
      'preterite|irregular': { n: 1, r: 1, recent: '1', at: '2026-11-02T00:00:00Z' } } }).drills);
  ok('verb records from two devices merge, the later answer winning per tense',
    merged['present|regular'].n === 9 && merged['preterite|irregular'].n === 1, JSON.stringify(merged));
  ok('a broken record is dropped, not drawn', await p.evaluate(() => JSON.stringify(window.Idioma.Store.cleanDrills(
    { a: { n: 'x' }, b: { n: 2, r: 1, recent: '1x0', at: 'z' } })) === '{"b":{"n":2,"r":1,"recent":"10","at":"z"}}'));
  const tests = await p.evaluate(() => window.Sync.merge(
    { savedAt: '2026-11-01T00:00:00Z', progress: {}, levelTests: {
      A1: { tries: 3, best: 0.8, passed: true, passedAt: '2026-10-20T00:00:00Z', early: true, at: '2026-10-25T00:00:00Z' } } },
    { savedAt: '2026-11-02T00:00:00Z', progress: {}, levelTests: {
      A1: { tries: 1, best: 0.6, passed: false, passedAt: null, early: false, at: '2026-11-02T00:00:00Z' },
      A2: { tries: 1, best: 0.9, passed: true, passedAt: '2026-11-02T00:00:00Z', early: false, at: '2026-11-02T00:00:00Z' } } }).levelTests);
  ok('test results merge: a pass on either device is a pass, the best and the first pass kept',
    tests.A1.passed && tests.A1.early && tests.A1.passedAt === '2026-10-20T00:00:00Z' && tests.A1.best === 0.8
    && tests.A1.tries === 3 && tests.A1.at === '2026-11-02T00:00:00Z' && tests.A2.passed, JSON.stringify(tests));
  ok('a state with no tests merges with one that has none to exactly that', await p.evaluate(() =>
    !('levelTests' in window.Sync.merge({ savedAt: 'a', progress: {} }, { savedAt: 'b', progress: {} }))));
  ok('a broken test record is cleaned, not trusted', await p.evaluate(() => JSON.stringify(window.Idioma.Store.cleanLevelTests(
    { A1: { passed: 'yes', best: 7, tries: -2 }, Z9: { passed: true }, A2: { passed: true, best: 0.8, tries: 2, passedAt: 'x', at: 'x' } }))
    === '{"A1":{"tries":0,"best":1,"passed":false,"passedAt":null,"early":false,"at":null},'
    + '"A2":{"tries":2,"best":0.8,"passed":true,"passedAt":"x","early":false,"at":"x"}}'));
  await ctx.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
console.log('pageerror =', pe);
await b.close();
process.exit(fail || pe ? 1 : 0);
