/* The path from A1 to B2, as steps.

   The rest of the app lets you practise anything at any time, which is
   right for practice and wrong for knowing what to learn next. This is the
   other half: each CEFR level as a short list of things to get down, each
   with a target the app can measure, and the next level locked until this
   one is passed. Nothing else in the app is locked; the path only says where
   to put the effort.

   Passing a level. A1 and A2 end in a test: fifteen questions, five each of
   writing, listening and speaking, drawn afresh every time, and `pass` of
   them right (0.7, so 11 of 15) opens the next level. The test opens once
   `opensAt` of the level's steps are done (0.75: 12 of A1's 15, 9 of A2's
   12), so it checks the level rather than replacing it. Anyone who already
   has the level can take it sooner, as testing out: the same test and the
   same pass mark, and the steps stay to come back to. What the test asks is
   taken from the level itself: Write it sentences of its write step's
   level, bank sentences built only from its words and the ones before, read
   aloud to be typed back, and the course frames of its units to be said.
   B1 and B2 have no test: the next opens when every step is done.

   What the targets are measured on, all of it already kept as you practise:
     words    the words in teaching order from `from` to `to` (or the listed
              `ids`), counting no number words, which have a step of their
              own, a `share` of
              them at `minLevel` or above (5: asked for in Spanish and got
              right at least once, after the recognition stages)
     verbs    the last 30 Verb endings answers in `tense` (or every tense,
              "all") for `verbs` (regular, irregular, or both together as one
              record), 27 of them right, so 90%; only answers on the verbs this level and
              the ones before it teach, so an A1 step never needs a B1 verb
     numbers  the last 30 answers in the numbers drill (numbers.js), 27 of
              them right, as for verbs
     grammar  the Lessons topic `lesson`: 80% of its questions right the last
              time they came up
     write    `count` Write it sentences of `level` got right at least twice
     course   the Course units listed, every step finished

   The levels follow what the Instituto Cervantes curriculum, which the DELE
   exams are set against, puts at each level, as far as this app teaches it:
   the present, the progressive and ir a at A1; the two pasts, the present
   perfect and commands at A2; the future, the conditional and the
   subjunctive at B1. Roughly 300 words for A1, 600 for A2, 1,000 for B1. Real A2 and B1 also
   mean listening and speaking with people, which no app can sign off; the
   path says so at the level where it starts to matter.

   Shape: { id, title, goal, note?, test?: { pass, opensAt },
            steps: [{ id, kind, name, about, ...target }] } */
window.LEVELS = [
  {
    id: "A1",
    title: "Survival basics",
    goal: "Introduce yourself, order food and drink, ask the way and the price, and talk about today in the present tense.",
    test: { pass: 0.7, opensAt: 0.75 },
    steps: [
      { id: "a1-words-1", kind: "words", from: 0, to: 150, minLevel: 5, share: 0.9,
        name: "Your first 150 words", about: "The commonest words in Spanish: the ones every sentence is built from." },
      { id: "a1-words-2", kind: "words", from: 150, to: 300, minLevel: 5, share: 0.9,
        name: "Words 151 to 300", about: "Enough to get through a day: food, places, times, people." },
      { id: "a1-everyday-verbs", kind: "words", minLevel: 5, share: 0.9,
        ids: ["trabajar", "estudiar", "escribir", "leer", "abrir", "cerrar", "aprender", "empezar", "entender",
          "volver", "dormir", "jugar", "ayudar", "mirar", "escuchar", "buscar", "encontrar", "usar", "preguntar", "traer"],
        name: "Twenty everyday verbs", about: "trabajar, estudiar, escribir, leer, abrir, volver: the ones every day needs." },
      { id: "a1-numbers", kind: "numbers",
        name: "Numbers", about: "47 written as cuarenta y siete, and cuarenta y siete heard or read as 47: prices, times, ages, years." },
      { id: "a1-present-reg", kind: "verbs", tense: "present", verbs: "regular",
        name: "Present tense: regular verbs", about: "hablo, comes, vivimos: the endings every other tense is learnt against." },
      { id: "a1-present-irr", kind: "verbs", tense: "present", verbs: "irregular",
        name: "Present tense: irregular verbs", about: "soy, estoy, tengo, voy, puedo, quiero: the ones you say most." },
      { id: "a1-progressive", kind: "verbs", tense: "progressive", verbs: "both",
        name: "Happening now: estoy hablando", about: "estar plus the -ando or -iendo form: what is going on right now." },
      { id: "a1-ir-a", kind: "grammar", lesson: "ir-a",
        name: "Going to: ir a", about: "voy a comer: how plans are talked about, everywhere Spanish is spoken." },
      { id: "a1-ser-estar", kind: "grammar", lesson: "ser-estar",
        name: "Ser and estar", about: "The two verbs for to be, and when each one is right." },
      { id: "a1-gender", kind: "grammar", lesson: "gender",
        name: "Gender and agreement", about: "el and la, un and una, and making the words around a noun match it." },
      { id: "a1-tener", kind: "grammar", lesson: "tener",
        name: "Tener, not to be", about: "tengo hambre, tengo veinte años: what Spanish has rather than is." },
      { id: "a1-hay", kind: "grammar", lesson: "hay-esta",
        name: "Hay or está", about: "Whether something exists, or where a particular one is." },
      { id: "a1-little", kind: "grammar", lesson: "little-words",
        name: "Al, del, muy and mucho", about: "The small words that make a sentence sound right." },
      { id: "a1-write", kind: "write", level: "basic", count: 20,
        name: "20 Basic sentences", about: "Whole present-tense sentences typed from English, each right at least twice." },
      { id: "a1-course", kind: "course", units: ["u1", "u2"],
        name: "Course units 1 and 2", about: "Meeting people, and food and drink, every step of each." },
    ],
  },
  {
    id: "A2",
    title: "Everyday life",
    goal: "Handle shops, transport and bookings, describe your routine, and say what you did and what you are going to do.",
    test: { pass: 0.7, opensAt: 0.75 },
    steps: [
      { id: "a2-words", kind: "words", from: 300, to: 600, minLevel: 5, share: 0.85,
        name: "Words 301 to 600", about: "Everyday life in more detail: home, work, travel, health, feelings." },
      { id: "a2-pret-reg", kind: "verbs", tense: "preterite", verbs: "regular",
        name: "The past: regular verbs", about: "hablé, comiste, vivió: what happened, once and finished." },
      { id: "a2-pret-irr", kind: "verbs", tense: "preterite", verbs: "irregular",
        name: "The past: irregular verbs", about: "fui, hice, tuve, estuve, dije, pude: the ones every story needs." },
      { id: "a2-imperfect", kind: "verbs", tense: "imperfect", verbs: "both",
        name: "The other past: imperfect", about: "era, tenía, iba: what used to happen, and what was going on." },
      { id: "a2-past-tenses", kind: "grammar", lesson: "past-tenses",
        name: "Which past to use", about: "Preterite against imperfect: the defining step from A1 to A2." },
      { id: "a2-perfect", kind: "verbs", tense: "perfect", verbs: "both",
        name: "Has happened: he hablado", about: "haber plus the -ado or -ido form: hoy he comido, nunca he estado. Used constantly in Spain." },
      { id: "a2-commands", kind: "verbs", tense: "imperative", verbs: "both",
        name: "Commands", about: "habla, hable, hablen: instructions and requests, to tú, usted and ustedes." },
      { id: "a2-reflexive", kind: "grammar", lesson: "reflexive",
        name: "Me, te, se: verbs about yourself", about: "me levanto, me ducho, se llama: your daily routine." },
      { id: "a2-gustar", kind: "grammar", lesson: "gustar",
        name: "Gustar and verbs like it", about: "me gusta, me encanta, me duele: the thing you like is the subject." },
      { id: "a2-por-para", kind: "grammar", lesson: "por-para",
        name: "Por and para", about: "Both mean for, and they are not interchangeable." },
      { id: "a2-write", kind: "write", level: "medium", count: 25,
        name: "25 Medium sentences", about: "Plans, the past, have to, comparisons: typed from English, each right twice." },
      { id: "a2-course", kind: "course", units: ["u3", "u4", "u5", "u6"],
        name: "Course units 3 to 6", about: "Getting around, shopping, your day, your weekend." },
    ],
  },
  {
    id: "B1",
    title: "Holding a conversation",
    goal: "Get by in most situations, tell a story, give an opinion and a reason, and keep a conversation going.",
    note: "From here, speaking with people every week matters as much as anything below: B1 is a conversation level.",
    steps: [
      { id: "b1-words", kind: "words", from: 600, to: 1000, minLevel: 5, share: 0.8,
        name: "Words 601 to 1,000", about: "The words that let you say what you mean rather than something near it." },
      { id: "b1-future", kind: "verbs", tense: "future", verbs: "both",
        name: "The future", about: "hablaré, tendré, podré: and how it guesses as well as predicts." },
      { id: "b1-conditional", kind: "verbs", tense: "conditional", verbs: "both",
        name: "Would: the conditional", about: "me gustaría, podría, sería: polite requests and what you would do." },
      { id: "b1-subj-verbs", kind: "verbs", tense: "subjunctive", verbs: "both",
        name: "Present subjunctive: the forms", about: "hable, coma, tenga, vaya: the endings, before the uses." },
      { id: "b1-subjunctive", kind: "grammar", lesson: "subjunctive",
        name: "When the subjunctive is used", about: "quiero que vengas, para que sepas, cuando llegues." },
      { id: "b1-pronouns", kind: "grammar", lesson: "pronouns",
        name: "Lo, la, le and se", about: "Object pronouns, and where they go." },
      { id: "b1-personal-a", kind: "grammar", lesson: "personal-a",
        name: "The personal a", about: "veo a María: an a before a person English has no word for." },
      { id: "b1-adjectives", kind: "grammar", lesson: "adjectives",
        name: "Where adjectives go", about: "After the noun, mostly, and what changes when they come first." },
      { id: "b1-write", kind: "write", level: "hard", count: 20,
        name: "20 Hard sentences", about: "Past stories, would and could, if, the subjunctive: each right twice." },
      { id: "b1-course", kind: "course", units: ["u7", "u8", "u9", "u10"],
        name: "Course units 7 to 10", about: "Somewhere to stay, between cities, feeling unwell, likes and family." },
    ],
  },
  {
    id: "B2",
    title: "Working in Spanish",
    goal: "Talk fluently with native speakers without strain, follow films and the news, and argue a point.",
    note: "B2 is mostly built outside an app: work, friends, films and books in Spanish. These steps make sure the foundations are solid underneath it.",
    steps: [
      { id: "b2-words", kind: "words", from: 1000, to: 100000, minLevel: 5, share: 0.8,
        name: "Every word in the bank", about: "The rest of what the app knows, at level 5 or above." },
      { id: "b2-all-tenses", kind: "verbs", tense: "all", verbs: "irregular",
        name: "Every tense, irregular verbs", about: "Every tense and form on the irregular verbs, without hesitating." },
      { id: "b2-false-friends", kind: "grammar", lesson: "false-friends",
        name: "False friends", about: "embarazada is not embarrassed, and the rest of the traps." },
      { id: "b2-write", kind: "write", level: "hard", count: 40,
        name: "40 Hard sentences", about: "Twice as many as B1, each right at least twice." },
      { id: "b2-your-words", kind: "write", level: "mine", count: 150,
        name: "150 sentences from your words", about: "Write it, Your words: the bank's own sentences, typed out." },
    ],
  },
];
