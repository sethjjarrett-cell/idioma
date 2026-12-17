/* The Progress screen's bars count only words you have met.

   A word never seen sits at level 1, the recognition band, and counting it
   there put 877 unmet words under Recognition beside 238 seen, so the bars
   added up to the whole bank and said nothing about the learner. */
import { chromium } from 'playwright';

let pass = 0, fail = 0, pe = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('!! FAIL', name, extra); } };

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const p = await b.newPage({ viewport: { width: 390, height: 760 } });
p.on('pageerror', (e) => { pe++; console.log('  !! PAGEERROR:', e.message); });
await p.goto('file:///home/user/idioma/index.html');
await p.waitForTimeout(400);

const counts = () => p.$$eval('#band-bars .band-count', (els) => els.map((e) => Number(e.textContent)));

await p.click('.tab[data-screen="progress"]'); await p.waitForTimeout(200);
ok('with nothing met, every bar is empty', JSON.stringify(await counts()) === '[0,0,0]');
ok('and the line under them says so', /None of the \d+ words/.test(await p.textContent('#band-bars')));

await p.evaluate(() => {
  const st = window.Idioma.state, E = window.Idioma.Engine;
  window.TeachingOrder.TEACHING_ORDER.slice(0, 20).forEach((id, i) => {
    st.progress[id] = { ...E.freshProgress(), timesSeen: 2, lastSeen: new Date().toISOString(), level: i < 5 ? 2 : i < 17 ? 5 : 9 };
  });
  window.Idioma.Store.saveNow(st);
});
await p.reload(); await p.waitForTimeout(400);
await p.click('.tab[data-screen="progress"]'); await p.waitForTimeout(200);
const c = await counts();
ok(`the bars share out the words met, and only those (${c.join(', ')})`, JSON.stringify(c) === '[5,12,3]');
ok('the heading says how many', /Where your 20 words sit/.test(await p.textContent('#bands-title')));
const total = await p.evaluate(() => window.Idioma.Store.allWords(window.Idioma.state).length);
ok('the rest are a line of their own', (await p.textContent('#band-bars')).includes(`${total - 20} of the ${total} words in the bank not met yet`));

console.log(`\n${pass} passed, ${fail} failed`);
console.log('pageerror =', pe);
await b.close();
process.exit(fail || pe ? 1 : 0);
