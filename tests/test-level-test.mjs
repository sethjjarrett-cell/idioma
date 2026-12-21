/* The end-of-level tests: fifteen questions, five each of writing,
   listening and speaking, different every time; a pass mark; testing out
   before the steps are done; a pass that opens the next level and stays a
   pass; and what happens where the browser cannot hear or cannot speak. */
import { chromium } from 'playwright';

let pass = 0, fail = 0, pe = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('!! FAIL', name, extra); } };

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
/* mic: a recogniser that hears window.__say; voice: speech synthesis there
   or not. What the app asks to be read aloud is kept in window.__said. */
async function open({ mic = true, voice = true } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 760 } });
  await ctx.addInitScript(({ mic, voice }) => {
    if (!voice) {
      Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: undefined, configurable: true });
    }
    if (!mic) {
      Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true });
      Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true });
    } else {
      window.SpeechRecognition = window.webkitSpeechRecognition = class {
        start() {
          setTimeout(() => {
            if (window.__micError) this.onerror && this.onerror({ error: window.__micError });
            else this.onresult && this.onresult({ results: [[{ transcript: window.__say || '' }]] });
            this.onend && this.onend();
          }, 20);
        }
        abort() { this.onend && this.onend(); }
      };
    }
    window.__said = [];
    document.addEventListener('DOMContentLoaded', () => {
      if (window.Speech && window.Speech.supported) {
        const real = window.Speech.say;
        window.Speech.say = (text, o) => { window.__said.push(text); return real(text, o); };
      }
    });
  }, { mic, voice });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => { pe++; console.log('  !! PAGEERROR:', e.message); });
  await p.goto('file:///home/user/idioma/index.html');
  await p.waitForTimeout(400);
  await p.click('.tab[data-screen="levels"]'); await p.waitForTimeout(200);
  return { ctx, p };
}
const T = (p) => p.evaluate(() => window.Idioma.levelTest);
const text = async (p, sel) => (await p.textContent(sel)).replace(/\s+/g, ' ');

/* Answer the current question: right gives the expected answer, a string
   gives that, null presses I don't know. */
async function answer(p, how) {
  const t = await T(p);
  const q = t.qs[t.index];
  if (how === null) { await p.click('[data-test="skip"]'); await p.waitForTimeout(30); return q; }
  const said = how === true ? q.reveal : how;
  if (q.section === 'speak' && await p.isVisible('#test-mic')) {
    await p.evaluate((s) => { window.__say = s; }, said);
    await p.click('#test-mic'); await p.waitForTimeout(80);
  } else {
    await p.fill('#test-answer', said);
  }
  await p.click('#test-form [type="submit"]'); await p.waitForTimeout(30);
  return q;
}
const next = async (p) => { await p.click('#test-next'); await p.waitForTimeout(30); };

console.log('--- testing out of A1 from a fresh start ---');
{
  const { ctx, p } = await open();
  ok('A1 ends in a test, open to test out of', /The A1 test/.test(await text(p, '[data-step="A1-test"]'))
    && (await text(p, '[data-level-test="A1"]')).trim() === 'Test out'
    && /Opens at 12 of 15 steps; 0 done/.test(await text(p, '[data-step="A1-test"] .measure')));
  ok('A2 has one too, locked with the rest of A2', await p.isDisabled('[data-level-test="A2"]'));
  ok('B1 and B2 have none', !(await p.$('[data-level-test="B1"]')) && !(await p.$('[data-level-test="B2"]')));
  await p.click('[data-level-test="A1"]'); await p.waitForTimeout(100);
  const intro = await text(p, '#level-test');
  ok('the start says what it is and that this is testing out', /15 questions/.test(intro) && /11 right to pass/.test(intro)
    && /Testing out/.test(intro) && /0 of A1's 15 steps/.test(intro), intro);
  ok('and the levels list is out of the way meanwhile', await p.isHidden('#level-list') && await p.isHidden('#level-head'));
  await p.click('[data-test="close"]'); await p.waitForTimeout(100);
  ok('Back goes back, with nothing recorded', await p.isVisible('#level-list')
    && await p.evaluate(() => JSON.stringify(window.Idioma.state.levelTests) === '{}'));

  await p.click('[data-level-test="A1"]'); await p.waitForTimeout(100);
  await p.click('[data-test="start"]'); await p.waitForTimeout(100);
  const t = await T(p);
  ok('fifteen questions: five writing, five listening, five speaking, in that order',
    t.qs.length === 15 && t.qs.map((q) => q.section).join(',') === 'write,'.repeat(5) + 'listen,'.repeat(5) + 'speak,'.repeat(4) + 'speak');
  const writeLevels = await p.evaluate((qs) => qs.filter((q) => q.section === 'write')
    .map((q) => (window.WRITING.items.find((i) => i.en === q.prompt && i.es === q.reveal) || {}).level), t.qs);
  ok(`the writing is A1's own Write it level (${writeLevels.join(', ')})`, writeLevels.every((l) => l === 'basic'));
  const tooHard = await p.evaluate((qs) => {
    const S = window.Idioma.Store, st = window.Idioma.state, Tg = window.TeachingOrder;
    const verbs = new Set(window.LEVELS[0].steps.find((s) => s.id === 'a1-everyday-verbs').ids);
    // A1's words: the first 300 that are not numbers, its verbs, and the
    // number words its numbers step teaches.
    const all = S.allWords(st);
    const a1 = new Set(all.filter((w) => w.pos !== 'number').sort((a, b) => Tg.rankOf(a.id) - Tg.rankOf(b.id))
      .slice(0, 300).map((w) => w.id).concat([...verbs], all.filter((w) => w.pos === 'number').map((w) => w.id)));
    const rows = S.sentenceIndex(st).rows;
    return qs.filter((q) => q.section === 'listen').filter((q) => {
      const r = rows.find((x) => String(x.item.es).replace(/[{}]/g, '') === q.say);
      return !r || r.needs.some((id) => !a1.has(id));
    }).map((q) => q.say);
  }, t.qs);
  ok('the listening uses only words A1 teaches', tooHard.length === 0, tooHard.join(' | '));
  const units = await p.evaluate((qs) => qs.filter((q) => q.section === 'speak').map((q) =>
    (window.UNITS.find((u) => u.frames.some((f) => f.examples.some(([es]) => es === q.reveal))) || {}).id), t.qs);
  ok(`the speaking is from A1's course units (${units.join(', ')})`, units.every((u) => u === 'u1' || u === 'u2'));

  ok('a question says where it is', /Writing · 1 of 15/.test(await text(p, '.test-top')));
  await p.click('#test-form [type="submit"]'); await p.waitForTimeout(30);
  ok('Check with nothing typed does nothing', (await T(p)).stage === 'question');
  // Writing: right, with the subject left in, which Spanish allows.
  for (let i = 0; i < 5; i++) {
    await answer(p, true);
    ok(i === 0 ? 'a right answer says so, with the Spanish' : `writing ${i + 1} right`,
      /Right/.test(await text(p, '.test-verdict')) && (await T(p)).results[i].right);
    await next(p);
  }
  ok('the first listening question reads itself out', await p.evaluate(() => window.__said.length === 1
    && window.__said[0] === window.Idioma.levelTest.qs[5].say));
  await p.click('[data-test="play"]'); await p.click('[data-test="slow"]'); await p.waitForTimeout(30);
  ok('and Listen and Slower read it again', await p.evaluate(() => window.__said.length === 3));
  ok('listening asks for what you hear, with no text to read', /Type what you hear/.test(await text(p, '#level-test'))
    && !(await p.$('.test-prompt')));
  for (let i = 5; i < 10; i++) { await answer(p, true); await next(p); }
  ok('speaking asks for it said, with a Speak key and a box only the microphone fills',
    /Say this in Spanish/.test(await text(p, '#level-test')) && await p.isVisible('#test-mic')
    && await p.evaluate(() => document.getElementById('test-answer').readOnly));
  await answer(p, true); await next(p);
  await answer(p, null);
  ok('I don\'t know counts as wrong and moves on', !(await T(p)).results[11].right
    && /Not this one/.test(await text(p, '.test-verdict')));
  await next(p);
  for (let i = 12; i < 15; i++) { await answer(p, true); if (i < 14) await next(p); }
  ok('the last one leads to the result', /See the result/.test(await text(p, '#test-next')));
  await next(p);
  const end = await text(p, '#level-test');
  ok('14 of 15 passes, per part, and says A2 is open', /Passed: 14 of 15/.test(end) && /11 needed/.test(end)
    && /Writing 5 of 5/.test(end) && /Listening 5 of 5/.test(end) && /Speaking 4 of 5/.test(end) && /A2 is open/.test(end), end);
  ok('the miss is listed, with the answer', /The ones you missed/.test(end) && /did not know/.test(end));
  const rec = await p.evaluate(() => window.Idioma.state.levelTests.A1);
  ok('the result is kept, as an early pass', rec && rec.passed && rec.early && rec.tries === 1
    && Math.abs(rec.best - 14 / 15) < 0.01 && !!rec.passedAt, JSON.stringify(rec));
  ok('and nothing else moved: no word was touched', await p.evaluate(() => Object.keys(window.Idioma.state.progress).length === 0
    && Object.keys(window.Idioma.state.writing || {}).length === 0));
  await p.click('[data-test="close"]'); await p.waitForTimeout(100);
  ok('A2 is open and current', /Working on A2/.test(await text(p, '#level-head'))
    && !(await p.isDisabled('[data-practise="a2-pret-reg"]')));
  ok('A1 says passed, with its steps still to do', /passed · 0 of 15/.test(await text(p, '[data-level="A1"] .level-state'))
    && /tested out early/.test(await text(p, '[data-step="A1-test"] .measure'))
    && !(await p.isDisabled('[data-practise="a1-words-1"]')));
  ok('the A2 test is there to test out of in turn', (await text(p, '[data-level-test="A2"]')).trim() === 'Test out'
    && !(await p.isDisabled('[data-level-test="A2"]')));
  await p.reload(); await p.waitForTimeout(400);
  await p.click('.tab[data-screen="levels"]'); await p.waitForTimeout(200);
  ok('and it is still so after a reload', /Working on A2/.test(await text(p, '#level-head')));

  console.log('--- a worse go later ---');
  const first = rec;
  ok('A1 folds away now that A2 is current', await p.evaluate(() => !document.querySelector('[data-level="A1"]').open));
  await p.click('[data-level="A1"] > summary'); await p.waitForTimeout(100);
  ok('opened, its test reads Again', (await text(p, '[data-level-test="A1"]')).trim() === 'Again');
  await p.click('[data-level-test="A1"]'); await p.waitForTimeout(100);
  ok('a passed test can be taken again, and is not testing out now', !/Testing out/.test(await text(p, '#level-test')));
  await p.click('[data-test="start"]'); await p.waitForTimeout(100);
  const prompts1 = t.qs.filter((q) => q.section === 'write').map((q) => q.prompt).join('|');
  const prompts2 = (await T(p)).qs.filter((q) => q.section === 'write').map((q) => q.prompt).join('|');
  ok('the questions are different this time', prompts1 !== prompts2);
  for (let i = 0; i < 15; i++) { await answer(p, i < 5 ? 'no sé' : null); await next(p); }
  const end2 = await text(p, '#level-test');
  ok('0 of 15 is not a pass', /Not this time: 0 of 15/.test(end2) && /The next go has different questions/.test(end2), end2);
  ok('but A1 stays passed, with its best and first pass kept', await p.evaluate((f) => {
    const r = window.Idioma.state.levelTests.A1;
    return r.passed && r.tries === 2 && r.best === f.best && r.passedAt === f.passedAt && r.early === true;
  }, first));
  await p.click('[data-test="close"]'); await p.waitForTimeout(100);
  ok('so A2 is still open', /Working on A2/.test(await text(p, '#level-head')));
  await ctx.close();
}

console.log('--- stopping part way ---');
{
  const { ctx, p } = await open();
  await p.click('[data-level-test="A1"]'); await p.waitForTimeout(100);
  await p.click('[data-test="start"]'); await p.waitForTimeout(100);
  await answer(p, true); await next(p);
  await p.click('[data-test="stop"]'); await p.waitForTimeout(50);
  ok('Stop asks first', /Stop and lose this go/.test(await text(p, '[data-test="stop"]')) && await p.isVisible('#level-test'));
  await p.click('[data-test="stop"]'); await p.waitForTimeout(100);
  ok('and the second tap stops, recording nothing', await p.isVisible('#level-list')
    && await p.evaluate(() => JSON.stringify(window.Idioma.state.levelTests) === '{}'));
  await ctx.close();
}

console.log('--- marking ---');
{
  const { ctx, p } = await open();
  const g = (q, typed) => p.evaluate(([q, typed]) => window.Idioma.gradeTest(q, typed).correct, [q, typed]);
  const speak = { section: 'speak', accepted: ['Me levanto a las seis.'], reveal: 'Me levanto a las seis.' };
  ok('a recogniser writing a number as digits is still right', await g(speak, 'me levanto a las 6'));
  ok('and "a las 8:00" is "a las ocho"', await g({ section: 'speak', accepted: ['¿Quedamos a las ocho?'] }, 'quedamos a las 8:00'));
  ok('one letter misheard is let through when the microphone wrote it', await g(speak, 'me levanto a las sais'));
  ok('a different word is not', !(await g(speak, 'me levanto a las siete')));
  ok('a woman says inglesa', await g({ section: 'speak', accepted: ['Soy inglés.', 'Soy inglesa.'] }, 'soy inglesa'));
  const listen = { section: 'listen', accepted: ['Tengo dos hermanos.'], reveal: 'Tengo dos hermanos.' };
  ok('listening takes digits typed for a number heard', await g(listen, 'tengo 2 hermanos'));
  ok('and not a word missed', !(await g(listen, 'tengo hermanos')));
  ok('writing takes the subject left in', await g({ section: 'write', accepted: ['Hablo inglés.'] }, 'Yo hablo ingles'));
  const a2 = await p.evaluate(() => {
    const t = window.Idioma.testPools('A2');
    return { levels: [...new Set(t.write.map((x) => x.level))], helped: t.write.filter((x) => (x.help || []).length).length,
      speak: t.speak.length, listen: t.listen.length };
  });
  ok(`A2 draws from Medium sentences, the u3 to u6 frames and its own listening (${JSON.stringify(a2)})`,
    a2.levels.join() === 'medium' && a2.helped > 0 && a2.speak >= 30 && a2.listen >= 100);
  await ctx.close();
}

console.log('--- no microphone, no voice ---');
{
  const { ctx, p } = await open({ mic: false, voice: false });
  await p.click('[data-level-test="A1"]'); await p.waitForTimeout(100);
  const intro = await text(p, '#level-test');
  ok('with no voice the listening is left out: 10 questions, 7 to pass', /10 questions/.test(intro) && /7 right to pass/.test(intro)
    && /cannot read aloud/.test(intro), intro);
  ok('and with no microphone, speaking is said aloud and typed', /say the answer out loud and then type/.test(intro));
  await p.click('[data-test="start"]'); await p.waitForTimeout(100);
  const t = await T(p);
  ok('so the test is writing and speaking', t.qs.length === 10 && !t.qs.some((q) => q.section === 'listen'));
  for (let i = 0; i < 5; i++) { await answer(p, true); await next(p); }
  ok('speaking asks for it typed, in a box that takes typing', /then type what you said/.test(await text(p, '#level-test'))
    && !(await p.$('#test-mic')) && await p.evaluate(() => !document.getElementById('test-answer').readOnly));
  for (let i = 5; i < 10; i++) { await answer(p, i < 7 ? true : 'nada'); await next(p); }
  ok('7 of 10 passes', /Passed: 7 of 10/.test(await text(p, '#level-test')));
  await ctx.close();
}

console.log('--- a blocked microphone ---');
{
  const { ctx, p } = await open();
  await p.click('[data-level-test="A1"]'); await p.waitForTimeout(100);
  await p.click('[data-test="start"]'); await p.waitForTimeout(100);
  for (let i = 0; i < 10; i++) { await answer(p, true); await next(p); }
  await p.evaluate(() => { window.__micError = 'not-allowed'; });
  await p.click('#test-mic'); await p.waitForTimeout(100);
  ok('the test falls back to typing what you said', !(await p.$('#test-mic'))
    && await p.evaluate(() => !document.getElementById('test-answer').readOnly)
    && /then type what you said/.test(await text(p, '#level-test')));
  await answer(p, true);
  ok('and marks it', (await T(p)).results[10].right);
  await ctx.close();
}

console.log('--- on a phone ---');
{
  const { ctx, p } = await open();
  await p.click('[data-level-test="A1"]'); await p.waitForTimeout(100);
  await p.click('[data-test="start"]'); await p.waitForTimeout(100);
  ok('nothing runs off the side', await p.evaluate(() => document.documentElement.scrollWidth <= 390));
  await ctx.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
console.log('pageerror =', pe);
await b.close();
process.exit(fail || pe ? 1 : 0);
