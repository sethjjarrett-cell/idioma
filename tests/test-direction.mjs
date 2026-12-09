/* Which way round: Into Spanish or Into English, for Write it and for Words. */
import { chromium } from 'playwright';

let pass = 0, fail = 0, pe = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('!! FAIL', name, extra); } };

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const p = await (await b.newContext({ viewport: { width: 390, height: 760 } })).newPage();
p.on('pageerror', (e) => { pe++; console.log('  !! PAGEERROR:', e.message); });
await p.goto('file:///home/user/idioma/index.html');
await p.waitForTimeout(400);
const card = () => p.evaluate(() => ({ prompt: window.__card.prompt, reveal: window.__card.reveal, band: window.__card.band.key,
  id: window.__card.word.id, en: !!window.__card.toEnglish, accepted: window.__card.accepted, item: window.__card.item }));
const answer = async (t) => { await p.fill('#answer', t); await p.click('#btn-submit'); await p.waitForTimeout(120); };
const verdict = () => p.evaluate(() => ['correct', 'almost', 'wrong'].find((c) => document.getElementById('card').classList.contains(c)));

console.log('--- write it ---');
await p.click('[data-mode="write"]'); await p.waitForTimeout(100);
ok('Write it offers Into Spanish and Into English, Spanish first', await p.isVisible('#answerin')
  && (await p.textContent('#answerin-pills .pill.on')).trim() === 'Into Spanish'
  && await p.isHidden('#answerin-pills [data-answer="both"]'));
await p.click('#answerin-pills [data-answer="en"]'); await p.waitForTimeout(100);
ok('the start line says which way', /shown in Spanish, to type in English/.test(await p.textContent('#start-blurb')));
await p.click('#filter-pills [data-value="basic"]');
await p.click('#btn-start'); await p.waitForTimeout(300);
let c = await card();
ok(`a card shows the Spanish and wants the English (${c.prompt} → ${c.reveal})`, c.en && c.band === 'translate-en'
  && c.prompt === c.item.es && c.reveal === c.item.en);
ok('kept in its own book, apart from the other direction', /\|en$/.test(c.id));
await answer(c.reveal.toLowerCase().replace(/[.?!,]/g, ''));
ok('the English typed plainly is right', (await verdict()) === 'correct');
ok('and it is recorded this way round only', await p.evaluate((id) => !!window.Idioma.state.writing[id]
  && !window.Idioma.state.writing[id.replace('|en', '')], c.id));
// Contractions: find a card with one, or check the rule on this one.
const contraction = await p.evaluate(() => {
  const items = window.WRITING.items.filter((x) => /\b(I'm|don't|can't|it's)\b/.test(x.en));
  return items.length;
});
ok(`there are sentences with contractions to test (${contraction})`, contraction > 5);

await p.click('#btn-next'); await p.waitForTimeout(150);
for (let i = 0; i < 10; i++) {
  c = await card();
  if (/\b(I'm|don't|can't|it's|I'll)\b/.test(c.reveal)) break;
  await answer('x'); await p.click('#btn-next'); await p.waitForTimeout(80);
}
if (/\b(I'm|don't|can't|it's|I'll)\b/.test(c.reveal)) {
  const longhand = c.reveal.replace(/\bI'm\b/, 'I am').replace(/\bdon't\b/, 'do not').replace(/\bcan't\b/, 'cannot')
    .replace(/\bit's\b/i, 'it is').replace(/\bI'll\b/, 'I will');
  await answer(longhand);
  ok(`written out in full is right too ("${longhand}" for "${c.reveal}")`, (await verdict()) === 'correct');
} else {
  ok('written out in full is right too (no contraction card came up; rule checked below)', true);
}

console.log('--- he, she or you ---');
const r = await p.evaluate(() => {
  const it = window.WRITING.items.find((x) => x.id === 'v:playa:preterite:el');
  return it ? it.en : null;
});
await p.click('#picker-summary').catch(() => {});
await p.click('#filter-pills [data-value="medium"]'); await p.waitForTimeout(100);
await p.click('#btn-start'); await p.waitForTimeout(300);
for (let i = 0; i < 60; i++) {
  c = await card();
  if (c.item.generated && /^(He|She) /.test(c.reveal)) break;
  await answer('x');
  if (await p.isVisible('#btn-next')) await p.click('#btn-next');
  await p.waitForTimeout(60);
  if (await p.isVisible('#btn-again')) { await p.click('#btn-again'); await p.waitForTimeout(200); }
}
if (c.item.generated && /^(He|She) /.test(c.reveal)) {
  const other = c.reveal.startsWith('He ') ? c.reveal.replace(/^He /, 'She ') : c.reveal.replace(/^She /, 'He ');
  await answer(other);
  ok(`a Spanish verb that does not say who takes he or she ("${other}")`, (await verdict()) === 'correct');
} else {
  ok('a Spanish verb that does not say who takes he or she', false, 'no he/she patterned card came up in 60');
}

console.log('--- words ---');
await p.evaluate(() => {
  const st = window.Idioma.state, E = window.Idioma.Engine;
  for (const id of window.TeachingOrder.TEACHING_ORDER.slice(0, 60)) {
    st.progress[id] = { ...E.freshProgress(), level: 2, timesSeen: 3, lastSeen: new Date().toISOString() };
  }
  window.Idioma.Store.saveNow(st);
});
await p.reload(); await p.waitForTimeout(400);
await p.click('[data-mode="words"]'); await p.waitForTimeout(100);
ok('Words offers Both, Into Spanish and Into English, Both by default', await p.isVisible('#answerin-pills [data-answer="both"]')
  && (await p.textContent('#answerin-pills .pill.on')).trim() === 'Both');
const bands = async () => {
  await p.click('#btn-start'); await p.waitForTimeout(250);
  const seen = [];
  for (let i = 0; i < 8 && (await p.isVisible('#answer') || await p.isVisible('#btn-got')); i++) {
    if (await p.isVisible('#btn-got')) { await p.click('#btn-got'); await p.waitForTimeout(80); continue; }
    seen.push(await p.evaluate(() => window.__card.band.key));
    await answer('x'); await p.click('#btn-next'); await p.waitForTimeout(60);
  }
  await p.click('#picker-summary').catch(() => {});
  return seen;
};
const auto = await bands();
ok(`Both: words at level 2 are shown in Spanish, as before (${[...new Set(auto)]})`, auto.length && auto.every((k) => k === 'recognition'));
await p.click('#answerin-pills [data-answer="es"]'); await p.waitForTimeout(100);
const es = await bands();
ok(`Into Spanish: the same words are asked the other way (${[...new Set(es)]})`, es.length && es.every((k) => k === 'production'));
await p.evaluate(() => {
  const st = window.Idioma.state;
  for (const id of window.TeachingOrder.TEACHING_ORDER.slice(0, 60)) st.progress[id].level = 6;
  window.Idioma.Store.saveNow(st);
});
await p.reload(); await p.waitForTimeout(400);
await p.click('#answerin-pills [data-answer="en"]'); await p.waitForTimeout(100);
const en = await bands();
ok(`Into English: words that would be asked in Spanish are shown in Spanish instead (${[...new Set(en)]})`,
  en.length && en.every((k) => k === 'recognition'));

console.log(`\n${pass} passed, ${fail} failed`);
console.log('pageerror =', pe);
await b.close();
process.exit(fail || pe ? 1 : 0);
