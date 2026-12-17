/* The three data files, checked on their own: every word has a topic, every
   conjugation in the tables is the form a Spanish speaker would use, and the
   respeller says what a speaker from Spain would say. No DOM, no browser. */
import { readFileSync } from 'fs';
import vm from 'vm';
const ctx = { window: {}, console, Math, Date, JSON };
vm.createContext(ctx);
for (const f of ['seed.js', 'topics.js', 'verbs.js', 'pronounce.js']) {
  vm.runInContext(readFileSync(new URL('../' + f, import.meta.url), 'utf8'), ctx);
}
const SEED = vm.runInContext('SEED', ctx);
const TOPICS = ctx.window.TOPICS;
const { VERBS, conjugate } = ctx.window.Verbs;
const P = ctx.window.Pronounce;

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('!! FAIL', name, extra); } };

console.log('--- topics ---');
const seeded = SEED.vocabulary.map(w => w.id);
const filed = TOPICS.flatMap(t => t.words);
ok('every seed word has a topic',
  seeded.every(id => filed.includes(id)),
  seeded.filter(id => !filed.includes(id)).join(', '));
ok('no word is filed twice',
  new Set(filed).size === filed.length,
  filed.filter((id, i) => filed.indexOf(id) !== i).join(', '));
ok('no topic lists a word that is not in the bank',
  filed.every(id => seeded.includes(id)),
  filed.filter(id => !seeded.includes(id)).join(', '));
ok('topic ids are unique', new Set(TOPICS.map(t => t.id)).size === TOPICS.length);
ok('every topic has a name and a blurb', TOPICS.every(t => t.name && t.blurb));
// A topic with no words listed here is not empty and not a mistake: topics.js
// only files the seed, and everything in vocab.js carries its own topic. That
// no topic ends up empty once both banks are loaded is test-bank.mjs's job.
ok('every topic that files words files real ones',
  TOPICS.every(t => t.words.every(id => seeded.includes(id))));

console.log('--- regular verb endings ---');
const reg = [
  ['hablar', 'present', 'yo', 'hablo'], ['hablar', 'present', 'nosotros', 'hablamos'],
  ['comer', 'present', 'nosotros', 'comemos'], ['vivir', 'present', 'nosotros', 'vivimos'],
  ['hablar', 'preterite', 'el', 'habló'], ['comer', 'preterite', 'el', 'comió'],
  ['vivir', 'preterite', 'ellos', 'vivieron'],
  ['hablar', 'imperfect', 'nosotros', 'hablábamos'], ['comer', 'imperfect', 'yo', 'comía'],
  ['hablar', 'future', 'yo', 'hablaré'], ['vivir', 'future', 'ellos', 'vivirán'],
  ['comer', 'conditional', 'nosotros', 'comeríamos'],
  ['hablar', 'subjunctive', 'yo', 'hable'], ['comer', 'subjunctive', 'yo', 'coma'],
  ['vivir', 'subjunctive', 'ellos', 'vivan'],
];
for (const [v, t, p, want] of reg) {
  ok(`${v} ${t} ${p} = ${want}`, conjugate(v, t, p) === want, 'got ' + conjugate(v, t, p));
}
ok('future and conditional keep the whole infinitive',
  conjugate('vivir', 'future', 'yo') === 'viviré' && conjugate('vivir', 'conditional', 'yo') === 'viviría');

console.log('--- irregulars beat the rule ---');
const irr = [
  ['ser', 'present', 'yo', 'soy'], ['ser', 'imperfect', 'nosotros', 'éramos'],
  ['ir', 'preterite', 'el', 'fue'], ['ir', 'imperfect', 'yo', 'iba'],
  ['tener', 'present', 'yo', 'tengo'], ['tener', 'preterite', 'el', 'tuvo'],
  ['hacer', 'preterite', 'el', 'hizo'], ['decir', 'preterite', 'ellos', 'dijeron'],
  ['traer', 'preterite', 'ellos', 'trajeron'], ['saber', 'present', 'yo', 'sé'],
  ['dormir', 'preterite', 'el', 'durmió'], ['pedir', 'preterite', 'el', 'pidió'],
  ['conseguir', 'present', 'yo', 'consigo'], ['dar', 'preterite', 'el', 'dio'],
  ['poder', 'present', 'yo', 'puedo'], ['encontrar', 'present', 'tu', 'encuentras'],
];
for (const [v, t, p, want] of irr) {
  ok(`${v} ${t} ${p} = ${want}`, conjugate(v, t, p) === want, 'got ' + conjugate(v, t, p));
}
ok('an irregular falls back to the rule where it does not list a form',
  conjugate('salir', 'preterite', 'yo') === 'salí');
ok('every listed irregular form is a non-empty string',
  VERBS.irregulars.every(v => Object.values(v.forms).every(t => Object.values(t).every(f => typeof f === 'string' && f))));
ok('every irregular names a family the tables know',
  VERBS.irregulars.every(v => VERBS.tenses[0].endings[v.family]));
ok('every tense has endings for all three families and all six persons, vosotros included',
  VERBS.tenses.every(t => ['ar', 'er', 'ir'].every(f =>
    VERBS.persons.every(p => typeof t.endings[f][p.id] === 'string'))));
ok('an unknown tense or person conjugates to nothing rather than nonsense',
  conjugate('hablar', 'pluperfect', 'yo') === null && conjugate('hablar', 'present', 'vos') === null);

console.log('--- pronunciation ---');
const said = {
  'mesa': 'MEH-sah', 'baño': 'BAH-nyoh', 'jueves': 'HWEH-behs', 'llegar': 'yeh-GAHR',
  'habitación': 'ah-bee-tah-THYOHN', 'cerrado': 'theh-RRAH-doh', 'agua': 'AH-gwah',
  'izquierda': 'eeth-KYEHR-dah', 'conseguir': 'kohn-seh-GEER', 'alguna': 'ahl-GOO-nah',
  'vivir': 'bee-BEER', 'hacer': 'ah-THEHR', 'vez': 'behth', 'día': 'DEE-ah',
  'efectivo': 'eh-fehk-TEE-boh', 'español': 'ehs-pah-NYOHL', 'hay': 'eye',
  'trabajar': 'trah-bah-HAHR', 'siguiente': 'see-GYEHN-teh', 'peor': 'peh-OHR',
};
for (const [w, want] of Object.entries(said)) {
  ok(`${w} is ${want}`, P.respell(w) === want, 'got ' + P.respell(w));
}
ok('h is silent', !P.respell('hambre').includes('h') || P.respell('hambre') === 'AHM-breh');
ok('stress falls on the second last syllable of a word ending in a vowel',
  P.stressedIndex(P.syllables('mesa')) === 0);
ok('and on the last of a word ending in a consonant',
  P.stressedIndex(P.syllables('hablar')) === 1);
ok('a written accent overrides both',
  P.stressedIndex(P.syllables('habitación')) === 3 && P.stressedIndex(P.syllables('sábado')) === 0);
ok('a one-syllable word is not shouted', P.respell('por') === 'pohr');
ok('a phrase keeps its spaces', P.respell('de nada') === 'deh NAH-dah');
ok('words that read as they look are not flagged',
  !P.isTricky('mesa') && !P.isTricky('tinto') && !P.isTricky('plato'));
ok('words that do not, are',
  P.isTricky('jueves') && P.isTricky('baño') && P.isTricky('llegar') && P.isTricky('vez'));
ok('every word in the bank respells to something',
  SEED.vocabulary.every(w => P.respell(w.es).length > 0));
ok('and none comes out with a capital inside a syllable',
  !SEED.vocabulary.some(w => /[a-z][A-Z]/.test(P.respell(w.es))),
  SEED.vocabulary.filter(w => /[a-z][A-Z]/.test(P.respell(w.es))).map(w => w.es).join(', '));

console.log('--- the future and conditional stems ---');
/* Twelve verbs build the future on a shortened stem. Without the table,
   conjugate produced teneré from the regular rule and handed back a word that
   does not exist. */
const stems = [
  ['tener', 'future', 'yo', 'tendré'], ['tener', 'conditional', 'el', 'tendría'],
  ['hacer', 'future', 'yo', 'haré'], ['decir', 'future', 'yo', 'diré'],
  ['poder', 'future', 'tu', 'podrás'], ['poner', 'future', 'yo', 'pondré'],
  ['salir', 'conditional', 'yo', 'saldría'], ['venir', 'future', 'ellos', 'vendrán'],
  ['querer', 'future', 'yo', 'querré'], ['saber', 'future', 'yo', 'sabré'],
  // and a regular verb keeps the whole infinitive
  ['comer', 'future', 'yo', 'comeré'], ['hablar', 'conditional', 'nosotros', 'hablaríamos'],
];
for (const [v, t, p2, want] of stems) {
  ok(`${v} ${t} ${p2} is ${want}`, conjugate(v, t, p2) === want, conjugate(v, t, p2));
}
/* Only ser, ir and ver have an irregular imperfect, and all three are written
   out, so the regular rule is vouched for there. Any other tense an irregular
   verb does not list is still a guess. */
ok('the imperfect of an irregular verb is vouched for, the rule being right',
  ctx.window.Verbs.isVouchedFor('tener', 'imperfect') === true
  && conjugate('tener', 'imperfect', 'yo') === 'tenía', conjugate('tener', 'imperfect', 'yo'));
{
  const guess = [];
  for (const v of VERBS.irregulars) for (const t of VERBS.tenses) {
    if (!v.forms[t.id] && t.id !== 'imperfect' && t.base !== 'infinitive') guess.push([v.infinitive, t.id]);
  }
  ok(`a tense an irregular verb does not list is not vouched for (${guess.length} such)`,
    guess.every(([v, t]) => ctx.window.Verbs.isVouchedFor(v, t) === false));
}
ok('one it does list is', ctx.window.Verbs.isVouchedFor('hacer', 'preterite') === true);
ok('a regular verb is vouched for everywhere',
  VERBS.tenses.every((t) => ctx.window.Verbs.isVouchedFor('hablar', t.id)));
ok('and so is the future of anything, because the stems cover it',
  ctx.window.Verbs.isVouchedFor('tener', 'future') === true);

console.log('--- the regular verbs really are regular ---');
{
  const R = ctx.window.Verbs.REGULARS;
  const wrong = [];
  for (const { infinitive } of R) {
    const family = infinitive.slice(-2);
    for (const tense of VERBS.tenses) {
      const base = tense.base === 'infinitive' ? infinitive : infinitive.slice(0, -2);
      for (const person of VERBS.persons) {
        const want = base + tense.endings[family][person.id];
        const got = conjugate(infinitive, tense.id, person.id);
        if (got !== want) wrong.push(`${infinitive} ${tense.id} ${person.id}: ${got}, not ${want}`);
      }
    }
  }
  ok(`${R.length} regular verbs, every form plain stem plus ending`, R.length >= 20 && wrong.length === 0, wrong.slice(0, 6).join(' | '));
  ok('none of them is in the irregular list', R.every((r) => !VERBS.irregulars.some((v) => v.infinitive === r.infinitive)));
  ok('all three families are there', ['ar', 'er', 'ir'].every((f) => R.filter((r) => r.infinitive.endsWith(f)).length >= 5));
  const eng = ctx.window.Verbs.englishPhrase;
  ok('each has an English past and present',
    R.every((r) => /^I \S/.test(eng(r.gloss, 'yo', 'preterite') || '') && /^he \S/.test(eng(r.gloss, 'el', 'present') || '')));
  ok('British spelling in the English: travelled', eng('to travel', 'yo', 'preterite') === 'I travelled');
}

console.log('--- the drill verbs ---');
{
  const D = ctx.window.Verbs.DRILL_VERBS, kindOf = ctx.window.Verbs.drillKind;
  ok(`a hundred and more verbs to drill (${D.length})`, D.length >= 140);
  ok('no verb twice', new Set(D.map((d) => d.infinitive)).size === D.length);
  const reg = D.filter((d) => kindOf(d.infinitive).regular), irr = D.filter((d) => !kindOf(d.infinitive).regular);
  ok(`plenty of both (${reg.length} regular, ${irr.length} irregular)`, reg.length >= 60 && irr.length >= 50);
  // The label is worked out from the forms, so check it against them.
  const plainEverywhere = (inf) => VERBS.tenses.every((t) => VERBS.persons.every((p) => {
    const base = t.base === 'infinitive' ? inf.replace('ír', 'ir') : inf.replace('ír', 'ir').slice(0, -2);
    return ctx.window.Verbs.isVouchedFor(inf, t.id) && conjugate(inf, t.id, p.id) === base + t.endings[inf.replace('ír', 'ir').slice(-2)][p.id];
  }));
  ok('every verb called regular is plain in every tense', reg.every((d) => plainEverywhere(d.infinitive)));
  ok('and every one called irregular is not', irr.every((d) => !plainEverywhere(d.infinitive)));
  const label = (inf) => kindOf(inf).label;
  ok('irregulars say how: a stem change', /stem change o to ue/.test(label('volver')) && /stem change e to ie/.test(label('pensar')));
  ok('a yo form of its own', /yo conozco/.test(label('conocer')));
  ok('a spelling change', /spelling change/.test(label('llegar')) && /spelling change/.test(label('empezar')));
  ok('or a whole verb of its own', label('ser') === 'irregular' && label('tener') === 'irregular');
  ok('and a regular one says so', label('trabajar') === 'regular');
  const eng = ctx.window.Verbs.englishPhrase;
  const noEnglish = D.filter((d) => !/^I \S/.test(eng(d.gloss, 'yo', 'preterite') || '') || !/^he \S/.test(eng(d.gloss, 'el', 'present') || ''));
  ok('every one has English for the card', noEnglish.length === 0, noEnglish.map((d) => d.infinitive).join(', '));
  const madeUp = D.map((d) => eng(d.gloss, 'yo', 'preterite')).filter((x) => /\b(teached|buyed|thinked|bringed|catched|fighted|sended|spended|swimmed|singed|winned|losed|feeled|flyed|growed|heared|choosed|falled|forgived|forgeted|drived|breaked|cutted|lended|telled|goed|maked|taked)\b/.test(x));
  ok('and no English past tense is invented', madeUp.length === 0, madeUp.join(', '));
}

console.log('--- the progressive, the perfect and commands ---');
{
  const V = ctx.window.Verbs;
  const forms = [
    ['hablar', 'progressive', 'yo', 'estoy hablando'], ['comer', 'progressive', 'el', 'está comiendo'],
    ['leer', 'progressive', 'nosotros', 'estamos leyendo'], ['pedir', 'progressive', 'ellos', 'están pidiendo'],
    ['dormir', 'progressive', 'tu', 'estás durmiendo'], ['seguir', 'progressive', 'yo', 'estoy siguiendo'],
    ['ir', 'progressive', 'yo', 'estoy yendo'], ['decir', 'progressive', 'el', 'está diciendo'],
    ['hablar', 'perfect', 'yo', 'he hablado'], ['vivir', 'perfect', 'el', 'ha vivido'],
    ['hacer', 'perfect', 'nosotros', 'hemos hecho'], ['escribir', 'perfect', 'tu', 'has escrito'],
    ['volver', 'perfect', 'ellos', 'han vuelto'], ['leer', 'perfect', 'yo', 'he leído'], ['ver', 'perfect', 'el', 'ha visto'],
    ['hablar', 'imperative', 'tu', 'habla'], ['hablar', 'imperative', 'el', 'hable'], ['comer', 'imperative', 'ellos', 'coman'],
    ['tener', 'imperative', 'tu', 'ten'], ['hacer', 'imperative', 'el', 'haga'], ['ir', 'imperative', 'tu', 've'],
    ['ir', 'imperative', 'ellos', 'vayan'], ['decir', 'imperative', 'tu', 'di'], ['pensar', 'imperative', 'tu', 'piensa'],
    ['pedir', 'imperative', 'el', 'pida'], ['buscar', 'imperative', 'el', 'busque'], ['ser', 'imperative', 'tu', 'sé'],
  ];
  const wrong = forms.filter(([v, t, p, want]) => V.conjugate(v, t, p) !== want)
    .map(([v, t, p, want]) => `${v} ${t} ${p}: ${V.conjugate(v, t, p)}, not ${want}`);
  ok(`${forms.length} forms come out right`, wrong.length === 0, wrong.join(' | '));
  ok('no command to yo or nosotros', V.conjugate('hablar', 'imperative', 'yo') === null && V.conjugate('hablar', 'imperative', 'nosotros') === null);
  ok('states take no progressive, and modal verbs no command',
    !V.isVouchedFor('ser', 'progressive') && !V.isVouchedFor('poder', 'progressive') && !V.isVouchedFor('poder', 'imperative')
    && V.isVouchedFor('hablar', 'progressive') && V.isVouchedFor('tener', 'imperative'));
  // Every drill verb that takes one of the three gets a real form.
  const missing = [];
  for (const d of V.DRILL_VERBS) for (const t of ['progressive', 'perfect', 'imperative']) {
    if (!V.isVouchedFor(d.infinitive, t)) continue;
    for (const p of t === 'imperative' ? ['tu', 'el', 'vosotros', 'ellos'] : ['yo', 'tu', 'el', 'nosotros', 'vosotros', 'ellos']) {
      const f = V.conjugate(d.infinitive, t, p);
      if (!f || /undefined|null|iyendo|uyendo/.test(f)) missing.push(`${d.infinitive} ${t} ${p}: ${f}`);
    }
  }
  ok('every drill verb that takes them has all its forms', missing.length === 0, missing.slice(0, 6).join(' | '));
  ok('an odd participle or gerund is named', V.extraIrregularity('escribir', 'perfect', 'yo') === 'participle escrito'
    && V.extraIrregularity('pedir', 'progressive', 'el') === 'gerund pidiendo' && V.extraIrregularity('hablar', 'perfect', 'yo') === null);
  const eng = V.englishPhrase;
  ok('and the English for each', eng('to talk', 'el', 'progressive') === 'he is talking' && eng('to run', 'yo', 'progressive') === 'I am running'
    && eng('to write', 'yo', 'perfect') === 'I have written' && eng('to go', 'el', 'perfect') === 'he has gone'
    && eng('to have breakfast', 'nosotros', 'perfect') === 'we have had breakfast' && eng('to talk', 'el', 'imperative') === 'talk! (to usted)');
  ok('the drill offers them in the order the levels teach', V.DRILL_TENSES.map((x) => x.id).join() ===
    'present,progressive,preterite,imperfect,perfect,imperative,future,conditional,subjunctive');
}

console.log('--- vosotros ---');
{
  const V = ctx.window.Verbs;
  const forms = [
    ['hablar', 'present', 'habláis'], ['comer', 'present', 'coméis'], ['vivir', 'present', 'vivís'],
    ['ser', 'present', 'sois'], ['ir', 'present', 'vais'], ['dar', 'present', 'dais'], ['ver', 'present', 'veis'],
    ['pensar', 'present', 'pensáis'], ['volver', 'present', 'volvéis'], ['dormir', 'present', 'dormís'],
    ['hablar', 'preterite', 'hablasteis'], ['comer', 'preterite', 'comisteis'], ['ser', 'preterite', 'fuisteis'],
    ['tener', 'preterite', 'tuvisteis'], ['leer', 'preterite', 'leísteis'], ['oír', 'preterite', 'oísteis'],
    ['hablar', 'imperfect', 'hablabais'], ['ser', 'imperfect', 'erais'], ['ir', 'imperfect', 'ibais'],
    ['tener', 'future', 'tendréis'], ['hacer', 'conditional', 'haríais'],
    ['hablar', 'subjunctive', 'habléis'], ['sentir', 'subjunctive', 'sintáis'], ['buscar', 'subjunctive', 'busquéis'],
    ['conocer', 'subjunctive', 'conozcáis'], ['reír', 'subjunctive', 'riais'],
    ['hablar', 'progressive', 'estáis hablando'], ['hacer', 'perfect', 'habéis hecho'],
    ['hablar', 'imperative', 'hablad'], ['ir', 'imperative', 'id'], ['oír', 'imperative', 'oíd'],
  ];
  const wrong = forms.filter(([v, t, want]) => V.conjugate(v, t, 'vosotros') !== want)
    .map(([v, t, want]) => `${v} ${t}: ${V.conjugate(v, t, 'vosotros')}, not ${want}`);
  ok(`${forms.length} vosotros forms come out right`, wrong.length === 0, wrong.join(' | '));
  ok('every written-out irregular has its vosotros form', VERBS.irregulars.every((v) =>
    Object.values(v.forms).every((f) => typeof f.vosotros === 'string')));
  ok('and the English says you all', V.englishPhrase('to talk', 'vosotros', 'present') === 'you all talk'
    && V.englishPhrase('to be', 'vosotros', 'preterite') === 'you all were'
    && V.englishPhrase('to talk', 'vosotros', 'imperative') === 'talk! (to vosotros)');
}

console.log('--- the English a drill card asks for ---');
const eng = ctx.window.Verbs.englishPhrase;
const phrases = [
  ['to talk', 'yo', 'present', 'I talk'],
  ['to talk', 'el', 'present', 'he talks'],
  ['to be', 'yo', 'present', 'I am'],
  ['to be', 'el', 'present', 'he is'],
  ['to be', 'tu', 'present', 'you are'],
  ['to have', 'el', 'present', 'he has'],
  ['to do, to make', 'el', 'present', 'he does'],
  ['to go', 'el', 'present', 'he goes'],
  ['to be able to', 'yo', 'present', 'I am able to'],
  ['to ask for', 'el', 'present', 'he asks for'],
  ['to talk', 'yo', 'future', 'I will talk'],
  ['to talk', 'el', 'conditional', 'he would talk'],
  ['to talk', 'nosotros', 'imperfect', 'we used to talk'],
];
for (const [g, person, t, want] of phrases) {
  ok(`${g} / ${person} / ${t} is "${want}"`, eng(g, person, t) === want, eng(g, person, t));
}
for (const [g, person, want] of [
  ['to talk', 'yo', 'I talked'], ['to live', 'el', 'he lived'], ['to go', 'nosotros', 'we went'],
  ['to be', 'yo', 'I was'], ['to be', 'ellos', 'they were'], ['to be able to', 'tu', 'you were able to'],
  ['to do, to make', 'el', 'he did'], ['to order, to ask for', 'yo', 'I ordered'], ['to ask for', 'el', 'he asked for'],
  ['to say', 'yo', 'I said'], ['to sleep', 'ellos', 'they slept'], ['to want', 'nosotros', 'we wanted'],
  ['to study', 'yo', 'I studied'], ['to stop', 'yo', 'I stopped'], ['to visit', 'yo', 'I visited'],
]) ok(`the preterite: ${g} / ${person} is "${want}"`, eng(g, person, 'preterite') === want, eng(g, person, 'preterite'));
{
  // Every gloss a drill can use has an English past that is a real word.
  const glosses = [...new Set(VERBS.irregulars.map((v) => v.gloss).concat(VERBS.families.map((f) => f.gloss)))];
  const odd = glosses.filter((g) => !/^\S+ (\S+)/.test(eng(g, 'yo', 'preterite') || ''));
  ok(`and every verb in the tables has one (${glosses.length})`, odd.length === 0, odd.join(', '));
}
ok('and so is the subjunctive, which has no clean English',
  eng('to talk', 'yo', 'subjunctive') === null);
ok('a missing gloss is no phrase rather than a broken one',
  eng('', 'yo', 'present') === null && eng('to talk', 'nobody', 'present') === null);
ok('every person has a subject pronoun and a short label',
  VERBS.persons.every((p2) => p2.subject && p2.short));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
