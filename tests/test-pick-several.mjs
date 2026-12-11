/* Picking several tenses, or several kinds of word, at once; and the verb
   card saying in English what to say. */
import { chromium } from 'playwright';

let pass = 0, fail = 0, pe = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('!! FAIL', name, extra); } };

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const ctx = await b.newContext({ viewport: { width: 390, height: 760 } });
const p = await ctx.newPage();
p.on('pageerror', (e) => { pe++; console.log('  !! PAGEERROR:', e.message); });
await p.goto('file:///home/user/idioma/index.html');
await p.waitForTimeout(400);
const on = () => p.$$eval('#filter-pills .pill.on', (ps) => ps.map((x) => x.dataset.value));

console.log('--- tenses ---');
await p.click('[data-mode="verbs"]'); await p.waitForTimeout(100);
ok('starts on Present alone', JSON.stringify(await on()) === '["present"]');
ok('and says more than one can be picked', await p.isVisible('#filter-hint'));
await p.click('#filter-pills [data-value="preterite"]'); await p.waitForTimeout(100);
ok('tapping Preterite adds it', JSON.stringify(await on()) === '["present","preterite"]');
ok('the start line names both', /Present and Preterite/.test(await p.textContent('#start-blurb')));
await p.click('#btn-start'); await p.waitForTimeout(300);
const seen = new Set(), hints = [];
for (let i = 0; i < 15 && await p.isVisible('#answer'); i++) {
  const c = await p.evaluate(() => ({ t: window.__card.target.tense, a: window.__card.accepted[0],
    hint: document.getElementById('card-hint').textContent, person: window.__card.target.person }));
  seen.add(c.t); hints.push(c);
  await p.fill('#answer', c.a); await p.click('#btn-submit'); await p.waitForTimeout(40);
  await p.click('#btn-next'); await p.waitForTimeout(40);
}
ok(`a round asks only those two, and both (${[...seen].join(', ')})`,
  seen.size === 2 && seen.has('Present') && seen.has('Preterite'));
const past = hints.find((h) => h.t === 'Preterite');
ok(`a preterite card says what to say in English: ${past && past.hint}`,
  !!past && /^Say “.+” \(preterite\)/.test(past.hint) && !/“to /.test(past.hint));
const heShe = hints.find((h) => h.t === 'Preterite' && h.person.startsWith('él'));
ok('and he / she, not just he', !heShe || /he \/ she/.test(heShe.hint), heShe && heShe.hint);
const now = hints.find((h) => h.t === 'Present');
ok(`so does a present one: ${now && now.hint}`, !!now && /\(present\)/.test(now.hint));

await p.reload(); await p.waitForTimeout(400);
ok('the choice survives a reload', JSON.stringify(await on()) === '["present","preterite"]');
await p.click('#filter-pills [data-value="present"]'); await p.waitForTimeout(100);
ok('tapping one again takes it away', JSON.stringify(await on()) === '["preterite"]');
await p.click('#filter-pills [data-value="preterite"]'); await p.waitForTimeout(100);
ok('taking away the last leaves every tense, not none', JSON.stringify(await on()) === '["mixed"]');
await p.click('#filter-pills [data-value="future"]');
await p.click('#filter-pills [data-value="mixed"]'); await p.waitForTimeout(100);
ok('and Mixed clears a selection', JSON.stringify(await on()) === '["mixed"]');

console.log('--- regular, irregular or both ---');
{
  await p.click('#filter-pills [data-value="present"]'); await p.waitForTimeout(100);
  ok('Verb endings offers regular, irregular or both, both to begin with', await p.isVisible('#verbkinds')
    && (await p.textContent('#verbkind-pills .pill.on')).trim() === 'Both');
  const infinitives = async () => {
    await p.click('#btn-start'); await p.waitForTimeout(300);
    const seen = new Set();
    for (let i = 0; i < 15 && await p.isVisible('#answer'); i++) {
      const c = await p.evaluate(() => ({ v: window.__card.prompt, a: window.__card.accepted[0] }));
      seen.add(c.v);
      await p.fill('#answer', c.a); await p.click('#btn-submit'); await p.waitForTimeout(30);
      await p.click('#btn-next'); await p.waitForTimeout(30);
    }
    await p.click('#picker-summary').catch(() => {});
    return [...seen];
  };
  const regulars = await p.evaluate(() => window.Verbs.REGULARS.map((r) => r.infinitive));
  // Irregular in the drill's sense: anything that is not plain stem plus ending.
  const irregulars = await p.evaluate(() => window.Verbs.DRILL_VERBS
    .filter((d) => !window.Verbs.drillKind(d.infinitive).regular).map((d) => d.infinitive));
  await p.click('#verbkind-pills [data-kind="regular"]'); await p.waitForTimeout(100);
  ok('the start line says regular verbs', /regular verbs/.test(await p.textContent('#start-blurb')));
  const reg = await infinitives();
  ok(`Regular asks only regular verbs, and more than three of them (${reg.join(', ')})`,
    reg.every((v) => regulars.includes(v)) && reg.length > 3);
  await p.click('#verbkind-pills [data-kind="irregular"]'); await p.waitForTimeout(100);
  const irr = await infinitives();
  ok(`Irregular asks only irregular verbs (${irr.join(', ')})`, irr.length > 0 && irr.every((v) => irregulars.includes(v)));
  await p.reload(); await p.waitForTimeout(400);
  ok('the choice survives a reload', (await p.textContent('#verbkind-pills .pill.on')).trim() === 'Irregular');
  await p.click('#verbkind-pills [data-kind="both"]'); await p.waitForTimeout(100);
  const both = await infinitives();
  ok(`Both mixes them, as it always did (${both.join(', ')})`,
    both.some((v) => irregulars.includes(v)) && both.some((v) => !irregulars.includes(v)));
  await p.click('[data-mode="words"]'); await p.waitForTimeout(100);
  ok('and the choice is only shown for Verb endings', await p.isHidden('#verbkinds'));
}

console.log('--- kinds of word ---');
await p.evaluate(() => {
  const st = window.Idioma.state, E = window.Idioma.Engine;
  for (const id of window.TeachingOrder.TEACHING_ORDER.slice(0, 200)) {
    st.progress[id] = { ...E.freshProgress(), level: 3, timesSeen: 3, lastSeen: new Date().toISOString() };
  }
  window.Idioma.Store.saveNow(st);
});
await p.reload(); await p.waitForTimeout(400);
await p.click('[data-mode="words"]'); await p.waitForTimeout(100);
await p.click('#filter-pills [data-value="noun"]');
await p.click('#filter-pills [data-value="verb"]'); await p.waitForTimeout(100);
ok('Nouns and Verbs together', JSON.stringify(await on()) === '["noun","verb"]');
await p.click('#btn-start'); await p.waitForTimeout(300);
const kinds = await p.evaluate(() => window.Idioma.round.queue.map((w) => w.pos));
ok(`a round draws only nouns and verbs (${[...new Set(kinds)].join(', ')})`,
  kinds.length > 0 && kinds.every((k) => k === 'noun' || k === 'verb'));

console.log('--- an old save ---');
{
  const old = await b.newContext();
  await old.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('idioma.state.v1', JSON.stringify({ version: 1, savedAt: '2026-10-01T00:00:00Z',
      settings: { roundSize: 15, mode: 'verbs', tense: 'future', pos: 'noun' }, progress: {},
      customWords: [], customSentences: [], editedWords: {}, stats: {} }));
  });
  const q = await old.newPage();
  q.on('pageerror', (e) => { pe++; console.log('  !! PAGEERROR:', e.message); });
  await q.goto('file:///home/user/idioma/index.html'); await q.waitForTimeout(400);
  ok('a save with one tense picked opens on just that one',
    JSON.stringify(await q.$$eval('#filter-pills .pill.on', (ps) => ps.map((x) => x.dataset.value))) === '["future"]');
  await old.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
console.log('pageerror =', pe);
await b.close();
process.exit(fail || pe ? 1 : 0);
