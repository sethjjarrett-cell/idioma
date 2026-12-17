/* Verb endings, as data.

   These tables are the single source of truth for both the lesson and the
   drill. The drill can only ask what a table already answers, so a form
   cannot be invented on the fly and cannot be wrong in the drill while
   being right in the lesson; if a form here is wrong it is wrong in one
   visible place and is fixed in one edit.

   Regular verbs are stored as endings and built: base + ending, where the
   base is the stem for most tenses and the whole infinitive for the future
   and the conditional. Irregular verbs are written out in full rather than
   derived, because the whole point of an irregular is that the rule does
   not reach it.

   Six persons, vosotros included: it is Spain's informal you-plural, and
   ustedes covers it everywhere in Latin America. See the notes at the
   bottom for vos, which you will hear in Argentina and parts of Colombia.
*/
const VERBS = {

  /* Six persons. The él column doubles as usted, and the ellos column as
     ustedes. */
  persons: [
    { id: "yo",       label: "yo",                gloss: "I",                       short: "I",    subject: "I" },
    { id: "tu",       label: "tú",                gloss: "you",                     short: "you",  subject: "you" },
    { id: "el",       label: "él / ella / usted", gloss: "he, she, you (polite)",   short: "he, she", subject: "he" },
    { id: "nosotros", label: "nosotros",          gloss: "we",                      short: "we",   subject: "we" },
    // Spain's you-plural, for friends and family. Latin America uses ustedes for every you-plural.
    { id: "vosotros", label: "vosotros / vosotras", gloss: "you all (Spain, informal)", short: "you all", subject: "you all" },
    { id: "ellos",    label: "ellos / ustedes",   gloss: "they, you all (polite)",  short: "they", subject: "they" },
  ],

  /* base: "stem" drops the last two letters of the infinitive, "infinitive"
     keeps the lot. Future and conditional are the easy ones precisely
     because they keep it. */
  tenses: [
    {
      id: "present",
      name: "Present",
      base: "stem",
      blurb: "What is happening now, and what happens generally. Also does the job of the English “I am -ing”.",
      note: "-er and -ir are the same tense apart from one square: comemos against vivimos.",
      endings: {
        ar: { yo: "o", tu: "as", el: "a", nosotros: "amos", vosotros: "áis", ellos: "an" },
        er: { yo: "o", tu: "es", el: "e", nosotros: "emos", vosotros: "éis", ellos: "en" },
        ir: { yo: "o", tu: "es", el: "e", nosotros: "imos", vosotros: "ís", ellos: "en" },
      },
    },
    {
      id: "preterite",
      name: "Preterite",
      base: "stem",
      blurb: "A finished action at a point in the past. I ate, I went, I said it once.",
      note: "-er and -ir take identical endings here. The yo and él forms carry the accent, and it is the accent that does the work: hablo is I speak, habló is he spoke.",
      endings: {
        ar: { yo: "é",  tu: "aste", el: "ó",   nosotros: "amos", vosotros: "asteis", ellos: "aron" },
        er: { yo: "í",  tu: "iste", el: "ió",  nosotros: "imos", vosotros: "isteis", ellos: "ieron" },
        ir: { yo: "í",  tu: "iste", el: "ió",  nosotros: "imos", vosotros: "isteis", ellos: "ieron" },
      },
    },
    {
      id: "imperfect",
      name: "Imperfect",
      base: "stem",
      blurb: "The past as a background: used to, was doing, kept doing. No end point in view.",
      note: "Only three verbs in the language are irregular here: ser, ir and ver.",
      endings: {
        ar: { yo: "aba", tu: "abas", el: "aba", nosotros: "ábamos", vosotros: "abais", ellos: "aban" },
        er: { yo: "ía", tu: "ías", el: "ía", nosotros: "íamos", vosotros: "íais", ellos: "ían" },
        ir: { yo: "ía", tu: "ías", el: "ía", nosotros: "íamos", vosotros: "íais", ellos: "ían" },
      },
    },
    {
      id: "future",
      name: "Future",
      base: "infinitive",
      blurb: "Will do. Endings go on the whole infinitive, so there is nothing to chop off.",
      note: "One set of endings for all three families. Every form but nosotros carries an accent.",
      endings: {
        ar: { yo: "é", tu: "ás", el: "á", nosotros: "emos", vosotros: "éis", ellos: "án" },
        er: { yo: "é", tu: "ás", el: "á", nosotros: "emos", vosotros: "éis", ellos: "án" },
        ir: { yo: "é", tu: "ás", el: "á", nosotros: "emos", vosotros: "éis", ellos: "án" },
      },
    },
    {
      id: "conditional",
      name: "Conditional",
      base: "infinitive",
      blurb: "Would do. Also the polite one: ¿podrías...? is softer than ¿puedes...?",
      note: "Same endings as the imperfect of -er and -ir, but stuck on the full infinitive.",
      endings: {
        ar: { yo: "ía", tu: "ías", el: "ía", nosotros: "íamos", vosotros: "íais", ellos: "ían" },
        er: { yo: "ía", tu: "ías", el: "ía", nosotros: "íamos", vosotros: "íais", ellos: "ían" },
        ir: { yo: "ía", tu: "ías", el: "ía", nosotros: "íamos", vosotros: "íais", ellos: "ían" },
      },
    },
    {
      id: "subjunctive",
      name: "Present subjunctive",
      base: "stem",
      blurb: "For wanting, doubting, hoping and anything after ojalá or para que. Not a tense so much as a mood.",
      note: "The endings swap sides: -ar takes the -er endings and -er/-ir take the -ar ones.",
      endings: {
        ar: { yo: "e", tu: "es", el: "e", nosotros: "emos", vosotros: "éis", ellos: "en" },
        er: { yo: "a", tu: "as", el: "a", nosotros: "amos", vosotros: "áis", ellos: "an" },
        ir: { yo: "a", tu: "as", el: "a", nosotros: "amos", vosotros: "áis", ellos: "an" },
      },
    },
  ],

  /* One worked example per family, each a word already in the bank. */
  families: [
    { id: "ar", name: "-ar verbs", example: "hablar", gloss: "to talk", note: "Much the biggest family, and the one new verbs join." },
    { id: "er", name: "-er verbs", example: "comer",  gloss: "to eat" },
    { id: "ir", name: "-ir verbs", example: "vivir",  gloss: "to live" },
  ],

  /* Written out, not derived. Only the tenses that actually misbehave are
     listed; anything absent follows the regular table for its family. */
  irregulars: [
    {
      infinitive: "ser", gloss: "to be", family: "er",
      note: "Permanent: who or what something is. Soy ingeniero. Paired against estar below, and the two are not interchangeable.",
      forms: {
        present:   { yo: "soy",  tu: "eres",   el: "es",   nosotros: "somos",   vosotros: "sois",   ellos: "son" },
        preterite: { yo: "fui",  tu: "fuiste", el: "fue",  nosotros: "fuimos",  vosotros: "fuisteis",  ellos: "fueron" },
        imperfect: { yo: "era",  tu: "eras",   el: "era",  nosotros: "éramos", vosotros: "erais", ellos: "eran" },
      },
    },
    {
      infinitive: "estar", gloss: "to be", family: "ar",
      note: "Temporary, and location. Estoy cansado, and estoy en casa. Where you are is always estar, however permanently you live there.",
      forms: {
        present:   { yo: "estoy",  tu: "estás",    el: "está",  nosotros: "estamos",    vosotros: "estáis",    ellos: "están" },
        preterite: { yo: "estuve", tu: "estuviste", el: "estuvo", nosotros: "estuvimos", vosotros: "estuvisteis", ellos: "estuvieron" },
      },
    },
    {
      infinitive: "ir", gloss: "to go", family: "ir",
      note: "Its preterite is borrowed wholesale from ser, so fui is both I went and I was; context tells them apart. Voy a + infinitive is the everyday future.",
      forms: {
        present:   { yo: "voy", tu: "vas",    el: "va",  nosotros: "vamos",  vosotros: "vais",  ellos: "van" },
        preterite: { yo: "fui", tu: "fuiste", el: "fue", nosotros: "fuimos", vosotros: "fuisteis", ellos: "fueron" },
        imperfect: { yo: "iba", tu: "ibas",   el: "iba", nosotros: "íbamos", vosotros: "ibais", ellos: "iban" },
      },
    },
    {
      infinitive: "tener", gloss: "to have", family: "er",
      note: "Also does age and hunger: tengo veinticinco años, tengo hambre. Tener que + infinitive is have to.",
      forms: {
        present:   { yo: "tengo", tu: "tienes",  el: "tiene", nosotros: "tenemos", vosotros: "tenéis", ellos: "tienen" },
        preterite: { yo: "tuve",  tu: "tuviste", el: "tuvo",  nosotros: "tuvimos", vosotros: "tuvisteis", ellos: "tuvieron" },
      },
    },
    {
      infinitive: "hacer", gloss: "to do, to make", family: "er",
      note: "Note the c to z in hizo, which keeps the sound rather than changing it.",
      forms: {
        present:   { yo: "hago", tu: "haces",   el: "hace", nosotros: "hacemos", vosotros: "hacéis", ellos: "hacen" },
        preterite: { yo: "hice", tu: "hiciste", el: "hizo", nosotros: "hicimos", vosotros: "hicisteis", ellos: "hicieron" },
      },
    },
    {
      infinitive: "poder", gloss: "to be able to", family: "er",
      note: "o to ue in the present, everywhere except nosotros. Draw a boot round the table and the change is inside it.",
      forms: {
        present:   { yo: "puedo", tu: "puedes",  el: "puede", nosotros: "podemos", vosotros: "podéis", ellos: "pueden" },
        preterite: { yo: "pude",  tu: "pudiste", el: "pudo",  nosotros: "pudimos", vosotros: "pudisteis", ellos: "pudieron" },
      },
    },
    {
      infinitive: "querer", gloss: "to want", family: "er",
      note: "e to ie, same boot shape. Quise in the preterite leans towards I tried; no quise is I refused.",
      forms: {
        present:   { yo: "quiero", tu: "quieres", el: "quiere", nosotros: "queremos", vosotros: "queréis", ellos: "quieren" },
        preterite: { yo: "quise",  tu: "quisiste", el: "quiso", nosotros: "quisimos", vosotros: "quisisteis", ellos: "quisieron" },
      },
    },
    {
      infinitive: "venir", gloss: "to come", family: "ir",
      forms: {
        present:   { yo: "vengo", tu: "vienes",  el: "viene", nosotros: "venimos", vosotros: "venís", ellos: "vienen" },
        preterite: { yo: "vine",  tu: "viniste", el: "vino",  nosotros: "vinimos", vosotros: "vinisteis", ellos: "vinieron" },
      },
    },
    {
      infinitive: "decir", gloss: "to say", family: "ir",
      note: "A j stem in the preterite swallows the i of the ellos ending: dijeron, never dijieron. Traer does the same.",
      forms: {
        present:   { yo: "digo", tu: "dices",   el: "dice", nosotros: "decimos", vosotros: "decís", ellos: "dicen" },
        preterite: { yo: "dije", tu: "dijiste", el: "dijo", nosotros: "dijimos", vosotros: "dijisteis", ellos: "dijeron" },
      },
    },
    {
      infinitive: "dar", gloss: "to give", family: "ar",
      note: "Takes -er endings in the preterite, and takes no accents at all there: di, dio.",
      forms: {
        present:   { yo: "doy", tu: "das",    el: "da",  nosotros: "damos", vosotros: "dais", ellos: "dan" },
        preterite: { yo: "di",  tu: "diste",  el: "dio", nosotros: "dimos", vosotros: "disteis", ellos: "dieron" },
      },
    },
    {
      infinitive: "saber", gloss: "to know", family: "er",
      note: "Facts, not people. Knowing a person is conocer. Sé carries an accent to keep it apart from se.",
      forms: {
        present:   { yo: "sé", tu: "sabes",   el: "sabe", nosotros: "sabemos", vosotros: "sabéis", ellos: "saben" },
        preterite: { yo: "supe",    tu: "supiste", el: "supo", nosotros: "supimos", vosotros: "supisteis", ellos: "supieron" },
      },
    },
    {
      infinitive: "poner", gloss: "to put", family: "er",
      forms: {
        present:   { yo: "pongo", tu: "pones",   el: "pone", nosotros: "ponemos", vosotros: "ponéis", ellos: "ponen" },
        preterite: { yo: "puse",  tu: "pusiste", el: "puso", nosotros: "pusimos", vosotros: "pusisteis", ellos: "pusieron" },
      },
    },
    {
      infinitive: "salir", gloss: "to leave", family: "ir",
      note: "Irregular in the yo only; the preterite is entirely regular.",
      forms: {
        present:   { yo: "salgo", tu: "sales", el: "sale", nosotros: "salimos", vosotros: "salís", ellos: "salen" },
      },
    },
    {
      infinitive: "traer", gloss: "to bring", family: "er",
      forms: {
        present:   { yo: "traigo", tu: "traes",    el: "trae", nosotros: "traemos", vosotros: "traéis", ellos: "traen" },
        preterite: { yo: "traje",  tu: "trajiste", el: "trajo", nosotros: "trajimos", vosotros: "trajisteis", ellos: "trajeron" },
      },
    },
    {
      infinitive: "dormir", gloss: "to sleep", family: "ir",
      note: "o to ue in the present, and o to u in the third persons of the preterite: durmió, durmieron.",
      forms: {
        present:   { yo: "duermo", tu: "duermes",  el: "duerme",  nosotros: "dormimos", vosotros: "dormís", ellos: "duermen" },
        preterite: { yo: "dormí", tu: "dormiste", el: "durmió", nosotros: "dormimos", vosotros: "dormisteis", ellos: "durmieron" },
      },
    },
    {
      infinitive: "pedir", gloss: "to order, to ask for", family: "ir",
      note: "e to i. The one you want in a restaurant.",
      forms: {
        present:   { yo: "pido", tu: "pides",    el: "pide",   nosotros: "pedimos", vosotros: "pedís", ellos: "piden" },
        preterite: { yo: "pedí", tu: "pediste", el: "pidió", nosotros: "pedimos", vosotros: "pedisteis", ellos: "pidieron" },
      },
    },
    {
      infinitive: "encontrar", gloss: "to find", family: "ar",
      note: "o to ue in the present. The preterite is regular.",
      forms: {
        present: { yo: "encuentro", tu: "encuentras", el: "encuentra", nosotros: "encontramos", vosotros: "encontráis", ellos: "encuentran" },
      },
    },
    {
      infinitive: "conseguir", gloss: "to get", family: "ir",
      note: "e to i, and the u of gu is dropped before o or a, because it was only there to keep the g hard before e.",
      forms: {
        present: { yo: "consigo", tu: "consigues", el: "consigue", nosotros: "conseguimos", vosotros: "conseguís", ellos: "consiguen" },
      },
    },
  ],

  /* The future and the conditional are the one place in Spanish where a
     handful of verbs share one irregularity: they build on a shortened stem
     instead of the infinitive, and then take the ordinary endings. tendré and
     tendría, not teneré and tenería.

     There are twelve of them and that is the lot, which is why they are a
     table rather than twelve entries in `irregulars`. Without it, conjugate
     would build teneré from the regular rule and hand back a word that does
     not exist. */
  futureStems: {
    tener: "tendr", poner: "pondr", venir: "vendr", salir: "saldr",
    valer: "valdr", poder: "podr", querer: "querr", saber: "sabr",
    haber: "habr", caber: "cabr", hacer: "har", decir: "dir",
    suponer: "supondr",
  },

  /* Stem-changing verbs. Not irregular so much as patterned: the last e or o
     of the stem changes whenever it carries the stress, which is every
     person of the present and the subjunctive except nosotros. An -ir verb
     also changes in the preterite's él and ellos, and in the subjunctive's
     nosotros, to i or u (sintió, durmamos). Without this table the rule
     builds "cerran" and "dole", which nobody has ever said. */
  stemChanges: {
    "e>ie": ["pensar", "empezar", "entender", "sentir", "cerrar", "perder", "extender", "despertar",
      "sentar", "preferir", "mentir", "querer", "encender"],
    "o>ue": ["volver", "devolver", "recordar", "doler", "mostrar", "acostar", "contar", "mover", "probar",
      "llover", "volar", "almorzar", "morir", "dormir", "encontrar", "poder"],
    "u>ue": ["jugar"],
    "e>i": ["seguir", "conseguir", "servir", "vestir", "elegir", "pedir"],
  },

  /* A yo form the rule cannot build. The subjunctive is built on it as well:
     conozco gives conozca, sigo gives siga. */
  yoForms: {
    conocer: "conozco", parecer: "parezco", nacer: "nazco", crecer: "crezco", agradecer: "agradezco",
    caer: "caigo", oír: "oigo", coger: "cojo", elegir: "elijo", seguir: "sigo", conseguir: "consigo",
    ver: "veo",
    // The g verbs: listed in full for the present, but the subjunctive
    // still needs to know: tenga, ponga, salga.
    tener: "tengo", poner: "pongo", venir: "vengo", salir: "salgo", hacer: "hago",
    decir: "digo", traer: "traigo",
    conducir: "conduzco",
  },

  /* Verbs that stress the i, so it takes an accent wherever the stem is
     stressed: confío, confíe, but confiamos. */
  stressedI: ["confiar"],

  /* A verb built on a listed irregular, which it follows form for form. */
  prefixed: { suponer: "poner" },

  /* The few forms no pattern produces, listed here rather than in
     `irregulars` because they are not worth a lesson of their own. A listed
     form wins over every rule. */
  special: {
    ver: {
      // Veis, one syllable, so no accent: the rule alone would write véis.
      present: { vosotros: "veis" },
      preterite: { yo: "vi", tu: "viste", el: "vio", nosotros: "vimos", vosotros: "visteis", ellos: "vieron" },
      imperfect: { yo: "veía", tu: "veías", el: "veía", nosotros: "veíamos", vosotros: "veíais", ellos: "veían" },
    },
    oír: {
      present: { yo: "oigo", tu: "oyes", el: "oye", nosotros: "oímos", vosotros: "oís", ellos: "oyen" },
    },
    // conduje, like every -ducir verb: a j in the preterite, and -eron after it.
    conducir: {
      preterite: { yo: "conduje", tu: "condujiste", el: "condujo", nosotros: "condujimos", vosotros: "condujisteis", ellos: "condujeron" },
    },
    reír: {
      present: { yo: "río", tu: "ríes", el: "ríe", nosotros: "reímos", vosotros: "reís", ellos: "ríen" },
      preterite: { yo: "reí", tu: "reíste", el: "rio", nosotros: "reímos", vosotros: "reísteis", ellos: "rieron" },
      subjunctive: { yo: "ría", tu: "rías", el: "ría", nosotros: "riamos", vosotros: "riais", ellos: "rían" },
    },
  },

  /* Short pieces that are not tables. */
  notes: [
    {
      title: "The boot",
      body: "Stem changes (o to ue, e to ie, e to i) hit every person except nosotros. Write the table out and the changed forms sit in a boot shape round the outside. Nothing changes in the infinitive, so the change is something you learn per verb and then apply by shape.",
    },
    {
      title: "The yo-go verbs",
      body: "A cluster of common verbs add a g in the yo form and are otherwise well behaved: tengo, vengo, pongo, salgo, hago, digo, traigo. Learning them as a set is quicker than learning them as seven separate irregulars.",
    },
    {
      title: "Participles",
      body: "The -ing form is -ando for -ar verbs and -iendo for -er and -ir: hablando, comiendo, viviendo. The been-done form is -ado and -ido: hablado, comido, vivido. Estoy hablando is I am talking; he hablado is I have talked.",
    },
    {
      title: "Vosotros and ustedes",
      body: "Spain has two you-plurals: vosotros for friends and family (habláis, coméis, vivís) and ustedes for people you would call usted. Latin America uses ustedes for both, so it is understood everywhere, and in Spain it simply sounds polite. These tables give both. In parts of Latin America, Argentina and Uruguay above all, and parts of Colombia and Central America, you will also hear vos instead of tú, with its own present forms (vos tenés, vos podés, vos sos). Understanding it matters more than using it."
    },
    {
      title: "The accent pairs",
      body: "A handful of very common words come in pairs that differ by one accent and nothing else, and the accent is the whole meaning. si is if, sí is yes. tu is your, tú is you. el is the, él is he. mi is my, mí is me. se is the reflexive, sé is I know. mas is but in old writing, más is more. The question words take one when they are asking: qué, cuándo, cómo, dónde, cuánto, and por qué as two words against porque, because. This app strips accents before it marks your answer, so you will not be failed for missing one on a phone keyboard, but the pairs are worth knowing on sight because the accent is how you tell which word you are reading.",
    },
    {
      title: "Whose: mi, tu, su",
      body: "Possessives agree with the thing owned, not the owner: mi coche, mis coches, tu casa, tus casas. Both tu and su mean your. Tu is the your that goes with tú, su is the your that goes with usted, and su is also his, her and their. Spain uses tú with almost everyone, while much of Latin America uses usted far more, so there su is the safer default with anyone you have just met. Neither takes an accent: tu is your, tú is you. Su doing four jobs at once means su coche is ambiguous on its own, and when it matters you say el coche de ella instead. Vuestro, the your that goes with vosotros, and nuestro agree in gender as well: nuestro coche, nuestra casa, vuestra casa.",
    },
    {
      title: "Preterite against imperfect",
      body: "The commonest tangle in Spanish. Preterite is a finished event, imperfect is a state or a habit. Comí a la una is I ate at one; comía a la una is I used to eat at one. When a story has both, the imperfect sets the scene and the preterite is what happened.",
    },
  ],
};

/* Build one form. Regular verbs are stem plus ending; an irregular that
   lists the form wins over the rule, and one that does not falls back to
   its family's table with the patterns below applied: stem changes, an odd
   yo form, the spelling that keeps a sound (busqué, llegué, empecé, cojo)
   and the y between vowels (leyó). Returns null when the tense has no
   entry, which is how the drill knows not to ask.

   A reflexive infinitive is conjugated without its se: levantarse gives
   levanto, and the pronoun is the learner's to add. */
function conjugate(infinitive, tenseId, personId) {
  if (/se$/.test(infinitive) && infinitive.length > 4 && /[aeií]r$/.test(infinitive.slice(0, -2))) {
    return conjugate(infinitive.slice(0, -2), tenseId, personId);
  }
  if (tenseId === "progressive") return `${conjugate("estar", "present", personId)} ${gerund(infinitive)}`;
  if (tenseId === "perfect") return `${HABER[personId]} ${participle(infinitive)}`;
  if (tenseId === "imperative") return imperative(infinitive, personId);
  const tense = VERBS.tenses.find((t) => t.id === tenseId);
  if (!tense) return null;

  const irregular = VERBS.irregulars.find((v) => v.infinitive === infinitive);
  const listed = irregular && irregular.forms[tenseId] && irregular.forms[tenseId][personId];
  if (listed) return listed;
  const special = VERBS.special[infinitive];
  if (special && special[tenseId] && special[tenseId][personId]) return special[tenseId][personId];

  const root = VERBS.prefixed[infinitive];
  if (root) {
    const prefix = infinitive.slice(0, -root.length);
    const form = conjugate(root, tenseId, personId);
    // supondré, but supón would need its accent moved; no tense here has one.
    return form ? prefix + form : null;
  }

  const family = infinitive.slice(-2).replace("í", "i");
  const endings = tense.endings[family];
  if (!endings || !endings[personId]) return null;
  const ending = endings[personId];

  /* The future and the conditional build on the infinitive, or on one of
     the shortened stems. An accented infinitive loses the accent: oiré. */
  if (tense.base === "infinitive") {
    const base = VERBS.futureStems[infinitive] || infinitive.replace("í", "i");
    return base + ending;
  }

  let stem = infinitive.slice(0, -2);
  const change = Object.keys(VERBS.stemChanges).find((k) => VERBS.stemChanges[k].includes(infinitive));
  // The stem carries the stress everywhere but nosotros and vosotros.
  const stressed = personId !== "nosotros" && personId !== "vosotros";
  const yo = VERBS.yoForms[infinitive];

  if (tenseId === "present") {
    if (personId === "yo" && yo) return yo;
    if (change && stressed) stem = changeStem(stem, change);
    if (stressed && VERBS.stressedI.includes(infinitive)) stem = stem.replace(/i$/, "í");
    return stem + ending;
  }

  if (tenseId === "subjunctive") {
    // Built on the yo form, which is already spelt right: siga, conozca.
    if (yo) return yo.slice(0, -1) + ending;
    if (change && stressed) {
      stem = changeStem(stem, change);
    } else if (change && family === "ir") {
      stem = changeStem(stem, change === "o>ue" ? "o>u" : "e>i");
    }
    if (stressed && VERBS.stressedI.includes(infinitive)) stem = stem.replace(/i$/, "í");
    return spell(stem, ending, family);
  }

  if (tenseId === "preterite") {
    // -ir stem changers, in the third person: sintió, durmieron, siguió.
    if (change && family === "ir" && (personId === "el" || personId === "ellos")) {
      stem = changeStem(stem, change === "o>ue" ? "o>u" : "e>i");
    }
    // A stem ending in a vowel: leyó, cayeron, creíste.
    if (family !== "ar" && /[aeo]$/.test(stem)) {
      const y = { yo: "í", tu: "íste", el: "yó", nosotros: "ímos", vosotros: "ísteis", ellos: "yeron" };
      return stem + y[personId];
    }
    return personId === "yo" && family === "ar" ? spell(stem, ending, family) : stem + ending;
  }

  return stem + ending;
}

/* Change the last e, o or u of a stem: piens, vuelv, jueg, sigu. */
function changeStem(stem, change) {
  const [from, to] = change.split(">");
  const at = stem.lastIndexOf(from);
  return at < 0 ? stem : stem.slice(0, at) + to + stem.slice(at + 1);
}

/* Keep the consonant's sound when the ending changes the vowel after it:
   c before e is qu (busque), g before e is gu (llegue), z before e is c
   (empiece), g before a or o is j (coja), and gu before a or o is g (siga). */
function spell(stem, ending, family) {
  const front = /^[eé]/.test(ending);
  if (front && family === "ar") {
    if (/c$/.test(stem)) return stem.slice(0, -1) + "qu" + ending;
    if (/g$/.test(stem)) return stem + "u" + ending;
    if (/z$/.test(stem)) return stem.slice(0, -1) + "c" + ending;
  }
  if (!front && family !== "ar") {
    if (/gu$/.test(stem)) return stem.slice(0, -1) + ending;
    if (/[^u]g$/.test(stem)) return stem.slice(0, -1) + "j" + ending;
  }
  return stem + ending;
}

/* The English the form actually means, for the drill card.

   "hablar, yo, present" is only a question if you already know what yo does to
   a verb, which is the thing being learned. "I talk" is the question everybody
   can read, and it is the point of the ending.

   Built rather than stored, because it is mechanical in four of the six
   tenses: will and would and used to just sit in front of the plain form, and
   the present needs nothing but a third-person s. The preterite would need
   English past tenses, which are irregular in their own right and not worth a
   second table, and the subjunctive has no clean English at all, so both
   return null and the card falls back to naming the person. */
const ENGLISH_IRREGULAR = {
  be: { I: "am", you: "are", he: "is", we: "are", "you all": "are", they: "are" },
  have: { he: "has" },
};

function thirdPerson(verb) {
  if (/(s|sh|ch|x|z|o)$/.test(verb)) return verb + "es";
  if (/[^aeiou]y$/.test(verb)) return verb.slice(0, -1) + "ies";
  return verb + "s";
}

/* ---------------------------------------------------------------
   Three forms that are not tables of endings: the present progressive
   (estoy hablando), the present perfect (he hablado) and affirmative
   commands (habla, hable, hablen). A1 and A2 need all three, and none of
   them fits the stem-plus-ending shape of VERBS.tenses, so they live here
   and the Lessons tables leave them out.
   --------------------------------------------------------------- */
const EXTRA_TENSES = [
  { id: "progressive", name: "Present progressive",
    blurb: "estoy hablando: what is happening right now. Estar in the present, then the -ando or -iendo form." },
  { id: "perfect", name: "Present perfect",
    blurb: "he hablado: what has happened, up to now. Haber in the present, then the -ado or -ido form. Used far more in Spain than in Latin America." },
  { id: "imperative", name: "Commands",
    blurb: "habla, hable, hablen: telling or asking someone to do something, to tú, usted or ustedes." },
];
// In the order the Levels tab teaches them, so the pill row reads as a path.
const DRILL_TENSES = ["present", "progressive", "preterite", "imperfect", "perfect", "imperative",
  "future", "conditional", "subjunctive"]
  .map((id) => VERBS.tenses.concat(EXTRA_TENSES).find((t) => t.id === id));

const HABER = { yo: "he", tu: "has", el: "ha", nosotros: "hemos", vosotros: "habéis", ellos: "han" };

/* Verbs that do not take the progressive in ordinary Spanish: states, not
   things in progress. "Estoy pudiendo" and "estoy sabiendo" are not said. */
const NO_PROGRESSIVE = ["ser", "estar", "poder", "saber", "conocer", "querer", "deber", "parecer", "preferir",
  "creer", "depender", "suponer", "amar", "necesitar", "gustar"];
/* And ones that make no sense as a command, or would be a different verb. */
const NO_IMPERATIVE = ["poder", "querer", "saber", "deber", "parecer", "necesitar", "gustar", "depender",
  "morir", "crecer", "suponer", "preferir", "caer", "doler", "llover", "nacer", "extender"];

const GERUND_IRREGULAR = {
  ir: "yendo", ser: "siendo", poder: "pudiendo", decir: "diciendo", venir: "viniendo", reír: "riendo",
  oír: "oyendo",
};
const PARTICIPLE_IRREGULAR = {
  hacer: "hecho", decir: "dicho", ver: "visto", escribir: "escrito", poner: "puesto", volver: "vuelto",
  devolver: "devuelto", abrir: "abierto", romper: "roto", morir: "muerto", suponer: "supuesto",
};

function plainGerund(infinitive) {
  const inf = infinitive.replace("ír", "ir");
  return inf.slice(0, -2) + (inf.endsWith("ar") ? "ando" : "iendo");
}
function gerund(infinitive) {
  if (GERUND_IRREGULAR[infinitive]) return GERUND_IRREGULAR[infinitive];
  const inf = infinitive.replace("ír", "ir");
  if (inf.endsWith("ar")) return inf.slice(0, -2) + "ando";
  let stem = inf.slice(0, -2);
  // An -ir stem changer narrows in the gerund: pidiendo, durmiendo, sintiendo.
  const change = Object.keys(VERBS.stemChanges).find((k) => VERBS.stemChanges[k].includes(infinitive));
  if (inf.endsWith("ir") && change) {
    if (change === "o>ue") stem = stem.replace(/o([^o]*)$/, "u$1");
    else stem = stem.replace(/e([^e]*)$/, "i$1");
  }
  // A vowel before the ending makes the i a y: leyendo, creyendo, cayendo,
  // trayendo. Not the silent u of gu and qu: siguiendo, consiguiendo.
  if (/[aeiou]$/.test(stem) && !/[gq]u$/.test(stem)) return stem + "yendo";
  return stem + "iendo";
}
function plainParticiple(infinitive) {
  const inf = infinitive.replace("ír", "ir");
  return inf.slice(0, -2) + (inf.endsWith("ar") ? "ado" : "ido");
}
function participle(infinitive) {
  if (PARTICIPLE_IRREGULAR[infinitive]) return PARTICIPLE_IRREGULAR[infinitive];
  const inf = infinitive.replace("ír", "ir");
  if (inf.endsWith("ar")) return inf.slice(0, -2) + "ado";
  const stem = inf.slice(0, -2);
  // leído, creído, caído, traído, oído, reído: the i takes an accent after a vowel.
  if (/[aeo]$/.test(stem)) return stem + "ído";
  return stem + "ido";
}

/* Affirmative commands, to tú, usted and ustedes. The tú form is the él
   present (habla, come, piensa, duerme) except for eight short ones; usted
   and ustedes are the present subjunctive, which for the listed irregulars
   is written out here, since the tables only vouch for it on the rest. */
const IMPERATIVE_TU = { ser: "sé", ir: "ve", hacer: "haz", tener: "ten", venir: "ven", poner: "pon",
  salir: "sal", decir: "di" };
const IMPERATIVE_USTED = {
  ser: ["sea", "sean"], estar: ["esté", "estén"], ir: ["vaya", "vayan"], tener: ["tenga", "tengan"],
  hacer: ["haga", "hagan"], venir: ["venga", "vengan"], decir: ["diga", "digan"], dar: ["dé", "den"],
  poner: ["ponga", "pongan"], salir: ["salga", "salgan"], traer: ["traiga", "traigan"],
  dormir: ["duerma", "duerman"], pedir: ["pida", "pidan"], encontrar: ["encuentre", "encuentren"],
  conseguir: ["consiga", "consigan"], ver: ["vea", "vean"],
};
function imperative(infinitive, personId) {
  if (personId === "tu") {
    if (IMPERATIVE_TU[infinitive]) return IMPERATIVE_TU[infinitive];
    if (infinitive === "estar") return "está";
    return conjugate(infinitive, "present", "el");
  }
  if (personId === "el" || personId === "ellos") {
    const listed = IMPERATIVE_USTED[infinitive];
    if (listed) return listed[personId === "el" ? 0 : 1];
    if (VERBS.irregulars.some((v) => v.infinitive === infinitive) && !VERBS.irregulars.find((v) => v.infinitive === infinitive).forms.subjunctive) return null;
    return conjugate(infinitive, "subjunctive", personId);
  }
  // Vosotros: the infinitive with d for r, with no exceptions at all: hablad, tened, id, oíd.
  if (personId === "vosotros") return infinitive.slice(0, -1) + "d";
  return null;                                   // no command to yo, and nosotros is "let's", left out
}
function plainImperative(infinitive, personId) {
  const inf = infinitive.replace("ír", "ir");
  const stem = inf.slice(0, -2), ar = inf.endsWith("ar");
  if (personId === "tu") return stem + (ar ? "a" : "e");
  if (personId === "el") return stem + (ar ? "e" : "a");
  if (personId === "ellos") return stem + (ar ? "en" : "an");
  if (personId === "vosotros") return infinitive.slice(0, -1) + "d";
  return null;
}
// Whether a form of one of the three is not what the plain rule makes, and if so what to call it.
function extraIrregularity(infinitive, tenseId, personId) {
  if (tenseId === "progressive" && gerund(infinitive) !== plainGerund(infinitive)) return `gerund ${gerund(infinitive)}`;
  if (tenseId === "perfect" && participle(infinitive) !== plainParticiple(infinitive)) return `participle ${participle(infinitive)}`;
  if (tenseId === "imperative") {
    const form = imperative(infinitive, personId);
    if (form && form !== plainImperative(infinitive, personId)) return `command ${form}`;
  }
  return null;
}

/* English past tenses, for the preterite card. Every verb the drills use is
   either here or regular (talked, lived, wanted, ordered); the list carries a
   few more common ones so a verb added later is likely covered too. To be is
   the one that changes with the person. */
const ENGLISH_PAST = {
  be: { I: "was", you: "were", he: "was", we: "were", "you all": "were", they: "were" },
  bring: "brought", buy: "bought", come: "came", do: "did", drink: "drank", eat: "ate",
  find: "found", get: "got", give: "gave", go: "went", have: "had", know: "knew",
  leave: "left", make: "made", meet: "met", pay: "paid", put: "put", read: "read",
  run: "ran", say: "said", see: "saw", sit: "sat", sleep: "slept", speak: "spoke",
  take: "took", tell: "told", think: "thought", understand: "understood", write: "wrote",
  sell: "sold", learn: "learnt", travel: "travelled",
  begin: "began", break: "broke", catch: "caught", choose: "chose", cut: "cut", drive: "drove",
  fall: "fell", feel: "felt", fight: "fought", fly: "flew", forget: "forgot", forgive: "forgave",
  grow: "grew", hear: "heard", lend: "lent", lose: "lost", prefer: "preferred", send: "sent",
  sing: "sang", spend: "spent", swim: "swam", win: "won", lie: "lied", teach: "taught",
};

function pastTense(verb, subject) {
  const irregular = ENGLISH_PAST[verb];
  if (irregular) return typeof irregular === "string" ? irregular : irregular[subject];
  if (/e$/.test(verb)) return verb + "d";                          // lived
  if (/[^aeiou]y$/.test(verb)) return verb.slice(0, -1) + "ied";   // studied
  // stop, plan, chat: one short syllable ending vowel then consonant.
  if (/^[^aeiou]*[aeiou][^aeiouwxy]$/.test(verb) && verb.length <= 4) return verb + verb.slice(-1) + "ed";
  return verb + "ed";                                              // talked, wanted
}

/* English past participles where they differ from the past tense. */
const ENGLISH_PARTICIPLE = {
  be: "been", begin: "begun", break: "broken", choose: "chosen", do: "done", drink: "drunk", drive: "driven",
  eat: "eaten", fall: "fallen", fly: "flown", forget: "forgotten", forgive: "forgiven", give: "given",
  go: "gone", grow: "grown", know: "known", run: "run", see: "seen", sing: "sung", speak: "spoken",
  swim: "swum", take: "taken", write: "written", come: "come", show: "shown",
};
const ING_SPECIAL = { be: "being", lie: "lying", die: "dying", begin: "beginning", forget: "forgetting",
  travel: "travelling", prefer: "preferring", see: "seeing", agree: "agreeing" };
function ingForm(verb) {
  if (ING_SPECIAL[verb]) return ING_SPECIAL[verb];
  if (/[^aeiou]e$/.test(verb)) return verb.slice(0, -1) + "ing";               // living, having
  if (/^[^aeiou]*[aeiou][^aeiouwxy]$/.test(verb) && verb.length <= 4) return verb + verb.slice(-1) + "ing"; // running
  return verb + "ing";
}
const BE_NOW = { I: "am", you: "are", he: "is", we: "are", "you all": "are", they: "are" };

function englishPhrase(gloss, personId, tenseId) {
  const person = VERBS.persons.find((p) => p.id === personId);
  if (!person || !gloss) return null;

  // One gloss, not three: "to do, to make" asks for one English sentence.
  const first = String(gloss).split(",")[0].trim().replace(/^to\s+/, "");
  if (!first) return null;
  const [head, ...rest] = first.split(/\s+/);
  const tail = rest.length ? " " + rest.join(" ") : "";
  const subject = person.subject;

  if (tenseId === "future") return `${subject} will ${first}`;
  if (tenseId === "conditional") return `${subject} would ${first}`;
  if (tenseId === "imperfect") return `${subject} used to ${first}`;
  if (tenseId === "preterite") return `${subject} ${pastTense(head, subject)}${tail}`;
  if (tenseId === "progressive") return `${subject} ${BE_NOW[subject]} ${ingForm(head)}${tail}`;
  if (tenseId === "perfect") {
    const done = ENGLISH_PARTICIPLE[head] || pastTense(head, "I");
    return `${subject} ${subject === "he" ? "has" : "have"} ${head === "be" ? "been" : done}${tail}`;
  }
  if (tenseId === "imperative") {
    if (personId === "tu") return `${first}! (to tú)`;
    if (personId === "el") return `${first}! (to usted)`;
    if (personId === "ellos") return `${first}! (to ustedes)`;
    if (personId === "vosotros") return `${first}! (to vosotros)`;
    return null;
  }
  if (tenseId !== "present") return null;

  const irregular = ENGLISH_IRREGULAR[head];
  if (irregular && irregular[subject]) return `${subject} ${irregular[subject]}${tail}`;
  if (subject === "he") return `he ${thirdPerson(head)}${tail}`;
  return `${subject} ${first}`;
}

/* Whether the tables can vouch for a form, as against merely produce one.

   A verb with an irregular entry is irregular somewhere, and the entry only
   lists the tenses somebody checked. For the tenses it does not list, the
   regular rule is a guess: right for tener in the imperfect, wrong for hacer
   in the preterite. The Lessons screen only ever shows what is listed, so it
   never sees the difference; anything generating forms in bulk does, and
   should ask this first. */
function isVouchedFor(infinitive, tenseId) {
  // The three extra forms are built from rules and the tables below, read
  // verb by verb for every drill verb; a verb that does not take one (no
  // "estoy pudiendo", no "¡quiere!") is simply not offered it.
  if (tenseId === "progressive") return !NO_PROGRESSIVE.includes(infinitive);
  if (tenseId === "perfect") return true;
  if (tenseId === "imperative") return !NO_IMPERATIVE.includes(infinitive) && !!imperative(infinitive, "tu");
  const irregular = VERBS.irregulars.find((v) => v.infinitive === infinitive);
  if (!irregular) return true;                       // regular: the rule is the truth
  if (irregular.forms[tenseId]) return true;         // checked by hand
  /* Only three verbs in Spanish have an irregular imperfect, ser, ir and ver,
     and all three are written out. For every other verb the rule is right:
     estaba, tenía, hacía. */
  if (tenseId === "imperfect") return true;
  const tense = VERBS.tenses.find((t) => t.id === tenseId);
  // The future and the conditional are covered for everyone by the stem table.
  return !!(tense && tense.base === "infinitive");
}

/* Every verb the Verb endings drill uses: the bank's verbs, each read form
   by form in every tense before going in, with one English meaning each, the
   one the English on the card is built from. Left out: verbs used the gustar
   way (me gusta, me encanta, me duele), impersonal ones (llover, ocurrir),
   reflexives, whose pronoun the tables do not add, and a few that make no
   sense as "I ..." (significar, nacer, funcionar).

   Whether a verb is regular is not written down here; `drillKind` works it
   out by building every form both ways, so the label can never disagree with
   the forms the drill actually asks for. */
const DRILL_VERBS = [
  // Regular
  ["hablar", "to talk"], ["trabajar", "to work"], ["estudiar", "to study"], ["tomar", "to take"],
  ["caminar", "to walk"], ["comprar", "to buy"], ["necesitar", "to need"], ["escuchar", "to listen"],
  ["bailar", "to dance"], ["cocinar", "to cook"], ["viajar", "to travel"], ["llamar", "to call"],
  ["ayudar", "to help"], ["comer", "to eat"], ["beber", "to drink"], ["aprender", "to learn"],
  ["vender", "to sell"], ["correr", "to run"], ["comprender", "to understand"], ["vivir", "to live"],
  ["escribir", "to write"], ["abrir", "to open"], ["recibir", "to receive"], ["subir", "to go up"],
  ["decidir", "to decide"], ["alquilar", "to rent"], ["usar", "to use"], ["esperar", "to wait"],
  ["deber", "to have to"], ["prestar", "to lend"], ["terminar", "to finish"], ["llevar", "to carry"],
  ["dejar", "to leave"], ["pasar", "to pass"], ["quedar", "to stay"], ["mirar", "to look at"],
  ["olvidar", "to forget"], ["cambiar", "to change"], ["mandar", "to send"], ["preguntar", "to ask"],
  ["contestar", "to answer"], ["intentar", "to try"], ["ganar", "to win"], ["entrar", "to go in"],
  ["bajar", "to go down"], ["cuidar", "to look after"], ["limpiar", "to clean"], ["lavar", "to wash"],
  ["cantar", "to sing"], ["nadar", "to swim"], ["descansar", "to rest"], ["preparar", "to prepare"],
  ["cortar", "to cut"], ["gastar", "to spend"], ["ahorrar", "to save"], ["parar", "to stop"],
  ["romper", "to break"], ["arreglar", "to fix"], ["llorar", "to cry"], ["decidir", "to decide"],
  ["permitir", "to allow"], ["prometer", "to promise"], ["perdonar", "to forgive"], ["amar", "to love"],
  ["conducir", "to drive"], ["reservar", "to book"], ["llenar", "to fill"], ["encender", "to turn on"],
  ["lograr", "to manage"], ["quitar", "to take off"], ["regresar", "to come back"], ["depender", "to depend"],
  ["saludar", "to greet"], ["visitar", "to visit"], ["invitar", "to invite"], ["compartir", "to share"],
  ["fumar", "to smoke"], ["mejorar", "to improve"], ["doblar", "to turn"], ["celebrar", "to celebrate"],
  ["pelear", "to fight"], ["desayunar", "to have breakfast"], ["cenar", "to have dinner"],
  ["cobrar", "to charge"], ["escalar", "to climb"], ["aguardar", "to wait"], ["enseñar", "to teach"],
  // Irregular, in one way or another
  ["ser", "to be"], ["estar", "to be"], ["ir", "to go"], ["tener", "to have"], ["hacer", "to do"],
  ["poder", "to be able to"], ["querer", "to want"], ["venir", "to come"], ["decir", "to say"],
  ["dar", "to give"], ["saber", "to know"], ["poner", "to put"], ["salir", "to go out"],
  ["traer", "to bring"], ["dormir", "to sleep"], ["pedir", "to order"], ["encontrar", "to find"],
  ["conseguir", "to get"], ["ver", "to see"], ["pensar", "to think"], ["creer", "to believe"],
  ["empezar", "to start"], ["seguir", "to follow"], ["volver", "to return"], ["parecer", "to seem"],
  ["sentir", "to feel"], ["entender", "to understand"], ["leer", "to read"], ["cerrar", "to close"],
  ["pagar", "to pay"], ["llegar", "to arrive"], ["buscar", "to look for"], ["tocar", "to touch"],
  ["coger", "to catch"], ["jugar", "to play"], ["reír", "to laugh"], ["recordar", "to remember"],
  ["perder", "to lose"], ["conocer", "to know"], ["mostrar", "to show"], ["explicar", "to explain"],
  ["morir", "to die"], ["crecer", "to grow"], ["caer", "to fall"], ["suponer", "to suppose"],
  ["elegir", "to choose"], ["confiar", "to trust"], ["mentir", "to lie"], ["agradecer", "to thank"],
  ["abrazar", "to hug"], ["apagar", "to turn off"], ["cargar", "to charge"], ["contar", "to count"],
  ["mover", "to move"], ["probar", "to try"], ["sacar", "to take out"], ["devolver", "to give back"],
  ["oír", "to hear"], ["preferir", "to prefer"], ["volar", "to fly"], ["cruzar", "to cross"],
  ["servir", "to serve"], ["almorzar", "to have lunch"], ["extender", "to extend"],
].filter(([inf], i, all) => all.findIndex(([x]) => x === inf) === i)
  .map(([infinitive, gloss]) => ({ infinitive, gloss }));

/* Regular or not, and if not, how. Regular means every form in every tense
   is the plain stem plus ending; anything else is irregular, described by
   what the tables do to it: a whole verb of its own (ser, ir, tener), a stem
   change (o to ue), a yo form of its own (conozco), a future on a short stem
   (tendré), or only a spelling change to keep the sound (llegué, empecé,
   creyó). */
function plainForm(infinitive, tense, person) {
  const inf = infinitive.replace("ír", "ir");
  const base = tense.base === "infinitive" ? inf : inf.slice(0, -2);
  return base + tense.endings[inf.slice(-2)][person];
}
const kindCache = new Map();
function drillKind(infinitive) {
  if (kindCache.has(infinitive)) return kindCache.get(infinitive);
  const plain = VERBS.tenses.every((t) => VERBS.persons.every((p) => {
    if (!isVouchedFor(infinitive, t.id)) return false;
    return conjugate(infinitive, t.id, p.id) === plainForm(infinitive, t, p.id);
  }));
  let kind;
  if (plain) {
    kind = { regular: true, label: "regular" };
  } else if (VERBS.irregulars.some((x) => x.infinitive === infinitive)
      && !Object.values(VERBS.stemChanges).some((list) => list.includes(infinitive))) {
    kind = { regular: false, label: "irregular" };
  } else {
    const how = [];
    const change = Object.keys(VERBS.stemChanges).find((k) => VERBS.stemChanges[k].includes(infinitive));
    if (change) how.push(`stem change ${change.replace(">", " to ")}`);
    if (VERBS.yoForms[infinitive] && infinitive !== "ver") how.push(`yo ${VERBS.yoForms[infinitive]}`);
    if (VERBS.futureStems[infinitive]) how.push(`future ${VERBS.futureStems[infinitive]}é`);
    if (VERBS.irregulars.some((x) => x.infinitive === infinitive) && !change) how.push("its own forms");
    if (!how.length || /(car|gar|zar|eer|aer|oír|uir)$/.test(infinitive)) {
      if (/(car|gar|zar)$/.test(infinitive)) how.push("spelling change");
      else if (/(eer|aer|oír)$/.test(infinitive)) how.push("y in the past");
    }
    if (VERBS.stressedI.includes(infinitive)) how.push(`accent on the i: ${conjugate(infinitive, "present", "yo")}`);
    if (VERBS.special[infinitive] && !how.length) how.push("its own forms");
    kind = { regular: false, label: `irregular: ${[...new Set(how)].join(", ") || "its own forms"}` };
  }
  kindCache.set(infinitive, kind);
  return kind;
}

// REGULARS is kept as the regular drill verbs, for anything that asked for it.
const REGULARS = DRILL_VERBS.filter((x) => drillKind(x.infinitive).regular);
window.Verbs = { VERBS, conjugate, isVouchedFor, englishPhrase, pastTense, DRILL_VERBS, drillKind, REGULARS,
  DRILL_TENSES, EXTRA_TENSES, gerund, participle, imperative, extraIrregularity,
  plainForm: (infinitive, tenseId, person) => plainForm(infinitive, VERBS.tenses.find((t) => t.id === tenseId), person) };
