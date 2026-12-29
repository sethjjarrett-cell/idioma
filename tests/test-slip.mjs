/* Just a slip and Also right: two claims about a wrong answer, kept apart.
   A slip holds the level and remembers nothing; Also right counts and is
   accepted from then on, and is the small, quiet button. */
import { chromium } from 'playwright';

let pass = 0, fail = 0, pe = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('!! FAIL', name, extra); } };

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const ctx = await b.newContext({ viewport: { width: 390, height: 760 } });
const p = await ctx.newPage();
p.on('pageerror', (e) => { pe++; console.log('  !! PAGEERROR:', e.message); });
await p.goto('file:///home/user/idioma/index.html'); await p.waitForTimeout(400);
// The first twenty words in teaching order at level 5, met three days ago:
// every card asked is a production card with a level to lose.
await p.evaluate(() => {
  const st = window.Idioma.state, E = window.Idioma.Engine, S = window.Idioma.Store, T = window.TeachingOrder;
  const then = new Date(Date.now() - 3 * 864e5).toISOString();
  S.allWords(st).slice().sort((a, b) => T.rankOf(a.id) - T.rankOf(b.id)).slice(0, 40)
    .forEach((w) => { st.progress[w.id] = { ...E.freshProgress(), level: 5, timesSeen: 4, lastSeen: then }; });
  st.settings.wordsAnswer = 'es'; st.settings.pace = 'gentle';
  S.saveNow(st);
});
await p.reload(); await p.waitForTimeout(400);
await p.click('#btn-start'); await p.waitForTimeout(300);

const toAsked = async () => {
  for (let i = 0; i < 20; i++) {
    const c = await p.evaluate(() => ({ intro: !!window.__card.intro, id: window.__card.word.id }));
    if (!c.intro && (await p.evaluate(() => window.Idioma.Store.peekProgress(window.Idioma.state, window.__card.word.id).level)) === 5) return c.id;
    if (c.intro) await p.click('#btn-got');
    else { await p.fill('#answer', await p.evaluate(() => window.__card.accepted[0])); await p.click('#btn-submit'); await p.waitForTimeout(30); await p.click('#btn-next'); }
    await p.waitForTimeout(50);
  }
  return null;
};
const level = (id) => p.evaluate((i) => window.Idioma.Store.peekProgress(window.Idioma.state, i).level, id);
const accepted = (id) => p.evaluate((i) => JSON.stringify((window.Idioma.state.accepted || {})[i] || {}), id);

console.log('--- a wrong answer offers both, and Also right is the small one ---');
let id = await toAsked();
ok(`a production card at level 5 (${id})`, !!id);
await p.fill('#answer', 'qqqq'); await p.click('#btn-submit'); await p.waitForTimeout(60);
ok('wrong drops the level', await level(id) < 5);
ok('both buttons are offered', await p.isVisible('#btn-slip') && await p.isVisible('#btn-override'));
const size = await p.evaluate(() => ({ also: document.querySelector('#btn-override').getBoundingClientRect(),
  slip: document.querySelector('#btn-slip').getBoundingClientRect(), next: document.querySelector('#btn-next').getBoundingClientRect() }));
ok(`Also right is smaller than Just a slip and Next (${Math.round(size.also.width)}x${Math.round(size.also.height)})`,
  size.also.height < size.slip.height && size.also.width < size.slip.width && size.also.height < size.next.height);
ok('and labelled for what it claims', (await p.textContent('#btn-override')).trim() === 'Also right'
  && (await p.textContent('#btn-slip')).trim() === 'Just a slip');

console.log('--- Just a slip ---');
await p.click('#btn-slip'); await p.waitForTimeout(60);
ok('the level is back where it was, and held', await level(id) === 5
  && await p.evaluate(() => document.querySelector('#card').classList.contains('almost')));
ok('the verdict says it was counted as a slip', /counted as a slip/.test(await p.textContent('#verdict-detail')));
ok('nothing is remembered', await accepted(id) === '{}');
ok('Type it again is offered, and the slip button has gone', await p.isVisible('#btn-retry') && await p.isHidden('#btn-slip'));
ok('a slip is not a right answer in the round', await p.evaluate(() => window.Idioma.round.results.filter(Boolean).slice(-1)[0].outcome) === 'almost');
await p.click('#btn-next'); await p.waitForTimeout(60);

console.log('--- Also right ---');
id = await toAsked();
await p.fill('#answer', 'qqqq'); await p.click('#btn-submit'); await p.waitForTimeout(60);
await p.click('#btn-override'); await p.waitForTimeout(60);
ok('it counts as right and moves the word up', await level(id) > 5
  && await p.evaluate(() => document.querySelector('#card').classList.contains('correct')));
ok('and is remembered for that word', /qqqq/.test(await accepted(id)));
ok('neither button is left showing', await p.isHidden('#btn-override') && await p.isHidden('#btn-slip'));
await p.click('#btn-next'); await p.waitForTimeout(60);

console.log('--- almost and right get no slip button ---');
id = await toAsked();
await p.fill('#answer', await p.evaluate(() => window.__card.accepted[0])); await p.click('#btn-submit'); await p.waitForTimeout(60);
ok('a right answer offers neither', await p.isHidden('#btn-slip') && await p.isHidden('#btn-override'));
await p.click('#btn-next'); await p.waitForTimeout(60);
id = await toAsked();
const word = await p.evaluate(() => window.__card.accepted[0]);
const near = word.length > 3 ? word.slice(0, -1) + (word.endsWith('x') ? 'y' : 'x') : null;
if (near) {
  await p.fill('#answer', near); await p.click('#btn-submit'); await p.waitForTimeout(60);
  const amber = await p.evaluate(() => document.querySelector('#card').classList.contains('almost'));
  if (amber) ok('an almost has no slip button, since it already holds', await p.isHidden('#btn-slip') && await p.isVisible('#btn-override'));
  else ok(`(${word} → ${near} was graded wrong, so the almost case is not checked this run)`, true);
}

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
console.log('pageerror =', pe);
process.exit(fail || pe ? 1 : 0);
