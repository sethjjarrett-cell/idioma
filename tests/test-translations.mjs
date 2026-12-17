/* Sentences, checked for the faults a machine can actually see.

   All 1010 pairs have been read by hand once. This is what guards them
   afterwards, and it can only catch shapes, not meaning: no test can tell you
   that "vino rojo" is not what anybody calls red wine. What it can do is point
   at the sentences most likely to be wrong and refuse to let a new one appear
   without somebody looking at it.

   The fault worth catching is the wrong-sense homograph. Spanish is full of
   nouns that are also a verb form of something else, and an importer matching
   on spelling cannot tell them apart. "Sal ahora mismo" was filed under sal,
   the salt, and is the imperative of salir. "No entre usted" was filed under
   entre, between, and is the subjunctive of entrar. A learner meeting either
   one learns the wrong thing and has no way of knowing.

   Every flagged sentence has to be listed below as reviewed, with the sense it
   is actually using. A new one fails, which is the point: it cannot be waved
   through, only read and then listed.
*/
import { readFileSync } from 'fs';
import vm from 'vm';

const ctx = { window: { localStorage: { getItem: () => null, setItem: () => {} } },
  console, Math, Date, JSON, Blob: class {}, URL };
vm.createContext(ctx);
for (const f of ['seed.js', 'vocab.js', 'topics.js', 'senses.js', 'verbs.js',
                 'order.js', 'phrases.js', 'engine.js', 'store.js']) {
  vm.runInContext(readFileSync(new URL('../' + f, import.meta.url), 'utf8'), ctx);
  for (const k of Object.keys(ctx.window)) ctx[k] = ctx.window[k];
}
const E = ctx.window.Engine;
const Store = ctx.window.Store;
const state = Store.defaultState();
const words = Store.allWords(state);
const byId = new Map(words.map((w) => [w.id, w]));
const sentences = Store.allSentences(state);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('!! FAIL', name, extra); } };

/* Reviewed and correct: the sentence uses the noun, and the fact that the
   same spelling is also a verb form is a coincidence of Spanish rather than a
   mistake in the bank. Keyed by word and answer, so changing the sentence
   under one of these still asks for a fresh look. */
const REVIEWED = new Set([
  'como:como',        // how, not "I eat"
  'cocina:cocina',    // the kitchen, not "she cooks"
  'jugo:jugo',        // juice, not "I play"
  'viaje:viaje',      // the trip, not the subjunctive of viajar
  'trabajo:trabajo',  // the work, not "I work"
  'pregunta:pregunta',// the question, not "he asks"
  'cambio:cambio',    // change, not "I change"
  'camino:camino',    // the road, not "I walk"
  'se:se',            // the reflexive pronoun, not "I know"
  'bebe:bebe',        // the baby, not the subjunctive of beber
  /* Flagged when the second word list added the verbs, and read then. */
  'lleno:lleno',      // full, not "I fill"
  'para:para',        // for, not "it stops"
  'entre:entre',      // between, not the subjunctive of entrar
  'nada:nada',        // nothing, not "she swims"
  'desayuno:desayuno',// breakfast, not "I have breakfast"
  'cena:cena',        // dinner, not "she has dinner"
  'corto:corta',      // short, not "she cuts"
  'corto:corto',      // short, not "I cut"
  'bajo:bajo',        // low and short, not "I go down"
  'limpio:limpio',    // clean, not "I clean"
  'falta:falta',      // a lack, not "it is missing"
  'llamarse:llama',   // se llama is llamarse itself, filed where it belongs
  'ayuda:ayuda',      // help, the noun, not "she helps"
  'vino:vino',        // wine, not "he came"
  'reserva:reserva',  // a booking, not "she books"
  'recibo:recibo',    // a receipt, not "I receive"
  'baile:baile',      // a dance, not the subjunctive of bailar
  'saco:saco',        // a jumper, not "I take out"
  // The second word list, read on the same terms: each uses the sense it is
  // filed under, and the verb form is a coincidence.
  'casa:casa',        // the house, not "he marries"
  'almuerzo:almuerzo',// lunch, not "I have lunch"
  'cuenta:cuenta',    // the bill, not "she counts"
  'rio:rio',          // the river, not "I laugh"
  'juego:juego',      // the game, not "I play"
  'caso:caso',        // the case, not "I marry"
  'recuerdo:recuerdo',// a memory, not "I remember"
  'hacia:hacia',      // towards, not hacía, "was doing"
  'ducha:ducha',      // the shower, not "he showers"
  'vuelo:vuelo',      // the flight, not "I fly"
]);

const verbForm = new Map();
for (const w of words) {
  if (w.pos !== 'verb') continue;
  for (const form of Store.verbForms(w.es)) {
    const t = E.wordToken(form);
    if (t && !verbForm.has(t)) verbForm.set(t, w.id);
  }
}

console.log('--- the answer is a form of a different word ---');
const flagged = [];
for (const s of sentences) {
  const token = E.wordToken(s.answer);
  const owner = verbForm.get(token);
  if (owner && owner !== s.wordId) {
    const key = `${s.wordId}:${token}`;
    if (!REVIEWED.has(key)) {
      flagged.push(`${key} ("${s.answer}" is also a form of ${owner}): ${s.es} | ${s.en}`);
    }
  }
}
ok(`every one is reviewed (${REVIEWED.size} known, ${flagged.length} new)`,
  flagged.length === 0,
  '\n    ' + flagged.join('\n    ')
  + '\n    Read the sentence. If it uses the sense it is filed under, add it to'
  + ' REVIEWED. If not, the sentence teaches the wrong word and has to go.');

console.log('--- the answer really is in the sentence ---');
const missing = sentences.filter((s) => {
  const inside = String(s.es).match(/\{([^}]*)\}/);
  return !inside || inside[1].trim() !== String(s.answer).trim();
});
ok('the braced form and the answer are the same string', missing.length === 0,
  missing.slice(0, 5).map((s) => s.id).join(', '));

console.log('--- both halves are actually there ---');
const empty = sentences.filter((s) => !String(s.es).trim() || !String(s.en).trim());
ok('no sentence is missing its Spanish or its English', empty.length === 0,
  empty.map((s) => s.id).join(', '));

const untranslated = sentences.filter((s) => E.fold(s.es.replace(/[{}]/g, '')) === E.fold(s.en));
ok('and the English is not just the Spanish again', untranslated.length === 0,
  untranslated.map((s) => s.id).join(', '));

console.log('--- the calques that keep creeping in ---');
/* English idioms translated word for word. Each of these was in the bank and
   is not something a Spanish speaker says. */
const CALQUES = [
  [/\bno hay punto en\b/i, 'no hay punto en X', 'no tiene sentido X'],
  [/\bqué hay de mal\s+(?!en\b)/i, 'qué hay de mal X', 'qué hay de malo en X'],
  [/\bvino rojo\b/i, 'vino rojo', 'vino tinto'],
  [/\bmuy\s+\w+\s+como para\b/i, 'muy X como para', 'demasiado X como para'],
  [/\bcambió de mano\b(?!s)/i, 'cambió de mano', 'cambió de manos'],
];
const calqued = [];
for (const s of sentences) {
  for (const [re, was, want] of CALQUES) {
    if (re.test(s.es)) calqued.push(`${s.id}: "${was}" should be "${want}" in ${s.es}`);
  }
}
ok('none of them is back', calqued.length === 0, calqued.join(' | '));

console.log('--- regional words, in a bank that teaches Spain first ---');
/* The bank teaches Spain's word and accepts the Latin American one, so an
   example sentence uses Spain's. A regional word's own sentence is the
   exception: ¡pilas! is Colombian, and so is everything around it. */
const REGIONAL_WORDS = new Set(['plata', 'parce', 'chevere', 'a-la-orden', 'quiubo', 'que-mas', 'ahorita',
  'pilas', 'de-una', 'que-pena', 'cuadra', 'boleto', 'pasaje', 'apartamento', 'arepa', 'lindo', 'bus']);
const REGIONAL = [
  [/\b¿a poco\b/i, 'a poco', 'Mexican'],
  [/\bcarros?\b/i, 'carro', 'coche in Spain'],
  [/\bcelular(es)?\b/i, 'celular', 'móvil in Spain'],
  [/\bjugos?\b/i, 'jugo', 'zumo in Spain'],
  [/\bmeser[oa]s?\b/i, 'mesero', 'camarero in Spain'],
  [/\bme regala\b/i, 'me regala', 'me pone in Spain'],
  [/\b(un|dos|otro|el) tintos?\b/i, 'tinto for coffee', 'red wine in Spain'],
  [/\bpesos\b/i, 'pesos', 'euros in Spain'],
  [/\bmanej(o|as|a|ar|é|ó)\b/i, 'manejar', 'conducir in Spain'],
  [/\b(Colombia|Bogotá|Medellín|Cartagena|Cali)\b/, 'set in Colombia', 'the bank is set in Spain'],
];
const regional = [];
for (const s of sentences) {
  if (REGIONAL_WORDS.has(s.wordId)) continue;
  for (const [re, was, why] of REGIONAL) {
    if (re.test(s.es)) regional.push(`${s.id}: ${was} (${why}): ${s.es}`);
  }
}
ok('none of those either', regional.length === 0, regional.join(' | '));

/* When a word's Spanish changes, Spain's word for Colombia's, its sentences
   have to change with it, or a gap card asks for the old word under the new
   one: papelera on the card, caneca in the gap. A noun or adjective's gap
   starts the way the word does (luz and luces, once z is c), which catches
   a sentence left behind without tripping over plurals and endings. Verbs
   and phrases change too much to check this way. */
const leftBehind = [];
for (const s of sentences) {
  const w = byId.get(s.wordId);
  if (!w || !s.answer || w.pos === 'verb' || w.pos === 'phrase') continue;
  const fold = (t) => E.normalise(t).replace(/z/g, 'c');
  const stem = fold(w.es).replace(/^(el|la|los|las|un|una) /, '').slice(0, 3);
  if (!fold(s.answer).includes(stem)) leftBehind.push(`${s.id}: ${w.es}, gap ${s.answer}`);
}
ok('every sentence asks for the word it is filed under', leftBehind.length === 0, leftBehind.join(' | '));

console.log('--- the English side ---');
/* Contractions are fine in speech and wrong here: the bank is written out in
   full everywhere else, and a learner typing "do not" for "don't" would be
   marked wrong on a translate card. */
const contractions = sentences.filter((s) => /\b(don't|doesn't|isn't|aren't|won't|can't|didn't|wasn't|weren't|there's|it's|I'm|you're|we're|they're|he's|she's|I've|there're)\b/i.test(s.en));
console.log(`  ${contractions.length} sentences use a contraction in the English`);
ok('the generated bank is written out in full',
  contractions.every((s) => !String(s.id).startsWith('g')),
  contractions.filter((s) => String(s.id).startsWith('g')).slice(0, 6).map((s) => `${s.id}: ${s.en}`).join(' | '));

/* There was a check here for two-word English sides, on the theory that they
   were fragments. They are not: "Turn left." and "He laughed." are complete
   sentences, and "No way." is the idiom. The real fault it was aimed at, an
   infinitive rendered as an imperative ("Llegar a casa" as "Arrive home"),
   needs a reader rather than a rule, and both cases are fixed. */

console.log('--- the ladder ---');
const PHRASES = ctx.window.PHRASES.items;
ok('every ladder item has both halves',
  PHRASES.every((it) => it.es.trim() && it.en.trim()));
ok('every question opens with an upside-down mark',
  PHRASES.filter((it) => it.es.trim().endsWith('?')).every((it) => it.es.includes('¿')),
  PHRASES.filter((it) => it.es.trim().endsWith('?') && !it.es.includes('¿')).map((i) => i.id).join(', '));
ok('and so does every exclamation',
  PHRASES.filter((it) => it.es.trim().endsWith('!')).every((it) => it.es.includes('¡')));

console.log('--- and the bank does too ---');
const noOpener = sentences.filter((s) => {
  const es = s.es.replace(/[{}]/g, '').trim();
  return (es.endsWith('?') && !es.includes('¿')) || (es.endsWith('!') && !es.includes('¡'));
});
ok('every question and exclamation is opened properly', noOpener.length === 0,
  noOpener.slice(0, 8).map((s) => `${s.id}: ${s.es}`).join(' | '));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
