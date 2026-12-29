/* Mastery engine: levels, bands, card selection and answer checking.

   No DOM in here, so the rules can be read, reasoned about and tested on
   their own. Every number the brief called out is a named constant in
   CONFIG below; nothing numeric is buried in the logic.
*/

const CONFIG = {
  /* Levels. A word never drops to zero, and may climb past 10 internally
     so that a word which keeps being right keeps getting rarer. */
  LEVEL_MIN: 1,
  LEVEL_CEILING: 15,

  /* Band boundaries. L1 to L3 recognition, L4 to L7 production,
     L8 and up cloze. */
  BAND_RECOGNITION_TOP: 3,
  BAND_PRODUCTION_TOP: 7,
  BAND_CLOZE_TOP: 10,

  /* Crossing out of a band takes two right answers in a row, so a single
     lucky guess cannot promote a word into a harder format. */
  BOUNDARY_STREAK: 2,

  /* "I know this", answered right, sends a word to the start of the next
     band; already in the last band, this many levels on. */
  JUMP_IN_LAST_BAND: 2,

  ROUND_SIZE: 15,

  /* A word you have never met cannot be tested, only guessed at, so the
     first time it comes up it is shown rather than asked: the word, what it
     means, how to say it, and a sentence with it still in place. Testing
     starts the time after.

     The cap stops a round becoming all teaching. Five new words and ten you
     have already met is a round you can actually do; fifteen words you have
     never seen is a vocabulary list. On a fresh bank there is nothing seen
     to fill up with, so the cap gives way rather than shortening the round. */
  INTRODUCE_UNTIL_SEEN: 1,
  MAX_NEW_PER_ROUND: 5,

  /* How many words may be on the go at once. A word counts as settled once
     it is out of the recognition band, which is to say you can produce it
     and not merely recognise it. While more than LEARNING_CAP are short of
     that, no new word is introduced at all.

     This is the whole of the progression rule: new words arrive at up to
     five a round until twenty are unsettled, and then they stop until some
     of those come good. It keeps the first session to five words rather
     than fifteen, and it keeps a bank of hundreds from ever presenting more
     than twenty unfamiliar words at once, without putting a schedule or a
     calendar anywhere near it. */
  SETTLED_LEVEL: 4,
  // The share of a round's review places kept for words not yet settled.
  LEARNING_SHARE: 0.5,
  LEARNING_CAP: 20,

  /* Learnt words leave the rounds. At RETIRE_LEVEL (the top of the sentence
     stage) a word has been got right from Spanish, into Spanish, and in a
     sentence more than once, and asking it again is time not spent on what
     still needs work. On the way there, from SPARING_LEVEL, it is drawn at
     SPARING_FACTOR of its usual weight: still asked, enough to climb, but
     not crowding out words that need the work. It stops being drawn, except
     as a check once it has gone RETIRE_CHECK_DAYS unseen, at most
     RETIRE_CHECKS_PER_ROUND to a round, so nothing is quietly forgotten. A
     check got wrong drops it a level and it is back in the rounds. A word
     still being missed never retires. The level tests are separate and ask
     whatever they ask. */
  RETIRE_LEVEL: 10,
  SPARING_LEVEL: 8,
  SPARING_FACTOR: 0.5,
  RETIRE_CHECK_DAYS: 21,
  RETIRE_CHECKS_PER_ROUND: 2,

  /* Sticking points. Some words simply will not go in, and the level on its
     own does not say which: a word at level 2 because it is new and a word at
     level 2 because it has been missed four times look identical, and only
     one of them needs the explanation again.

     So wrong answers are counted. Not for ever: the count is the current run
     of trouble, and three right answers in a row clears it, because a word
     you can now do is not a word you keep getting wrong. Past the threshold
     a word comes up about twice as often and is taught again rather than
     merely asked, which is the only sensible answer to not knowing it.

     Two numbers per word, one of them usually zero. There is no separate
     store and nothing to schedule. */
  STICKY_LAPSES: 3,
  STICKY_WEIGHT: 2,
  RELEARN_STREAK: 3,

  /* Selection weight = level part + recency part, floored.

     The level part gives a struggling word up to ten times the pull of a
     mastered one. The recency part climbs with time since the word was
     last seen, so a high-level word surfaces again eventually rather than
     disappearing for good. The floor keeps even a mastered word that was
     just seen in the draw, which is what stops the round becoming the
     same dozen words.

     The two parts are deliberately not equal. Level is worth up to 10 and
     recency up to 5, so a word you keep getting wrong stays ahead of a
     mastered word however long that one has been sitting; recency decides
     the order within a level, and pulls old words back into view, rather
     than overturning level altogether. A week is the point at which the
     recency part is fully paid, which suits a trainer picked up most days
     without punishing a few days off. */
  WEIGHT_LEVEL_BASE: 11,
  WEIGHT_RECENCY_MAX: 5,
  RECENCY_FULL_HOURS: 168,
  WEIGHT_FLOOR: 0.5,

  /* Optional typo tolerance, off by default. Distance 1 catches a single
     slip, a swapped pair of letters included, since the distance below
     counts a transposition as one edit; distance 2 starts accepting
     genuinely different words. With it
     on, a slip passes outright; with it off, the same slip lands in the
     amber band below rather than being called wrong. */
  TYPO_DISTANCE: 1,

  /* The amber band. A slip of one character is forgiven on any answer; a
     second is only forgiven once the answer is long enough that two
     characters are a smaller share of it, which keeps short answers, where
     two characters are most of a different word, honest. */
  NEAR_DISTANCE: 1,
  NEAR_DISTANCE_LONG: 2,
  NEAR_LONG_FROM: 12,

  /* Articles a Spanish answer may carry or omit without being wrong. The
     bank is not consistent about them and the article is not the form
     being tested. */
  OPTIONAL_ARTICLES: ["el", "la", "los", "las", "un", "una", "unos", "unas"],

  /* Sentence work. A sentence is offered once every bank word in it has been
     met at least once, which is a lower bar than knowing them: the point of
     the sentence is to put words you half-know into an order, and waiting for
     mastery would mean never getting there. TILE_TOP is where tapping words
     into place gives way to typing the thing out. */
  SENTENCE_TILE_TOP: 2,
  SENTENCE_ROUND_SIZE: 10,
  SENTENCE_MAX_NEW: 3,
  // Write it: whole sentences typed from English, so fewer to a round.
  WRITE_ROUND_SIZE: 10,
  WRITE_MAX_NEW: 5,
  /* A sentence got right is left alone this long before it can come back.
     Unlike a word, a sentence answered a minute ago is still in your head
     word for word, so asking it again tests memory of the last few seconds,
     not of Spanish. One got wrong may come straight back. */
  SENTENCE_REST_HOURS: 12,
  TILE_DISTRACTORS: 3,

  /* Listening: something read aloud, typed back. Ten to a round, because
     listening hard is more tiring than reading. Sentences longer than nine
     words are left out, which is about as much as a beginner can hold in
     their head between hearing it and typing it. Marking is by the word,
     and one wrong word in four still counts as almost. */
  LISTEN_ROUND_SIZE: 10,
  LISTEN_MAX_WORDS: 9,
  LISTEN_WORDS_PER_SLIP: 4,
  LISTEN_SENTENCE_SHARE: 0.7,

  /* Grammar drills: ten questions a round, which is a few minutes.

     Each question remembers how you did, and a round leans towards the ones
     you got wrong. The weights are relative chances of being picked: a
     question wrong last time is about eight times as likely as one you have
     now got right three times running, and one never seen sits in between so
     new material keeps arriving. A mixed round takes at most three from any
     one topic, so the weakest topic leads without taking over. */
  GRAMMAR_ROUND_SIZE: 10,
  GRAMMAR_WEIGHT_NEW: 1.5,
  GRAMMAR_WEIGHT_WRONG: 4,
  GRAMMAR_WEIGHT_FLOOR: 0.25,
  GRAMMAR_TOPIC_CAP: 3,

  /* Grammar no sentence can do without, and that nobody needs tested as
     vocabulary: the articles, the two contractions, and the que that joins
     two clauses. The bank has ¿qué? the question word, which is a different
     word that happens to share its letters. Tokens in this list never make a
     sentence unready. */
  FREE_TOKENS: ["el", "la", "los", "las", "un", "una", "unos", "unas",
                "del", "al", "lo", "que"],

  /* Articles on the English side are a different matter: "a glass of
     water" and "glass of water" are not the same Spanish, so they are
     flagged amber rather than waved through. Same for the infinitive
     "to", which the bank writes but a learner often does not. */
  FLAGGED_ARTICLES: ["a", "an", "the"],
  FLAGGED_PREFIXES: ["to"],
};

/* How fast to go.

   Every number here already existed; what is new is that they move together
   and have a name. A learner who has done this before is held up by five new
   words a round and a teaching card in front of every one of them, and a
   learner who has not is buried by twenty.

   "steady" is exactly the numbers above, so the default changes nothing. The
   other two are a single decision each way rather than six sliders, because
   six sliders is a way of asking the learner to do the tuning.

   Applied by writing into CONFIG rather than threading an options object
   through every call. CONFIG is already the one place these live, the app is
   one page with one engine, and a copy passed around would be a second place
   for them to disagree. */
const PACES = {
  gentle: {
    label: "Gentle",
    blurb: "Three new words a round, twelve on the go at once, every new word shown before it is asked, and sentences stay on tiles longer.",
    MAX_NEW_PER_ROUND: 3,
    LEARNING_CAP: 12,
    INTRODUCE_UNTIL_SEEN: 1,
    SENTENCE_TILE_TOP: 3,
    SENTENCE_MAX_NEW: 2,
    STICKY_LAPSES: 2,
  },
  steady: {
    label: "Steady",
    blurb: "Five new words a round, twenty on the go, a new word shown once before it is asked. The default.",
    MAX_NEW_PER_ROUND: 5,
    LEARNING_CAP: 20,
    INTRODUCE_UNTIL_SEEN: 1,
    SENTENCE_TILE_TOP: 2,
    SENTENCE_MAX_NEW: 3,
    STICKY_LAPSES: 3,
  },
  brisk: {
    label: "Brisk",
    blurb: "Ten new words a round, forty on the go, nothing shown before it is asked, and sentences go to typing after one correct answer. For people who have done this before.",
    MAX_NEW_PER_ROUND: 10,
    LEARNING_CAP: 40,
    INTRODUCE_UNTIL_SEEN: 0,
    SENTENCE_TILE_TOP: 1,
    SENTENCE_MAX_NEW: 5,
    STICKY_LAPSES: 4,
  },
};

const PACE_KEYS = ["MAX_NEW_PER_ROUND", "LEARNING_CAP", "INTRODUCE_UNTIL_SEEN",
                   "SENTENCE_TILE_TOP", "SENTENCE_MAX_NEW", "STICKY_LAPSES"];

function applyPace(name) {
  const pace = PACES[name] || PACES.steady;
  for (const key of PACE_KEYS) CONFIG[key] = pace[key];
  return pace;
}

const BANDS = {
  intro: { key: "intro", label: "New word", blurb: "Shown, not asked" },
  relearn: { key: "relearn", label: "Worth another look", blurb: "Missed too often, so shown again" },
  recognition: { key: "recognition", label: "Recognition", blurb: "Spanish shown, type the English" },
  production: { key: "production", label: "Production", blurb: "English shown, type the Spanish" },
  cloze: { key: "cloze", label: "Cloze", blurb: "Sentence shown, type the missing word" },
  build: { key: "build", label: "Build it", blurb: "English shown, tap the words into order" },
  translate: { key: "translate", label: "Translate", blurb: "English shown, type the Spanish" },
  listen: { key: "listen", label: "Listening", blurb: "Spanish read aloud, type what you heard" },
};

function bandForLevel(level) {
  if (level <= CONFIG.BAND_RECOGNITION_TOP) return BANDS.recognition;
  if (level <= CONFIG.BAND_PRODUCTION_TOP) return BANDS.production;
  return BANDS.cloze;
}

/* True when moving up from this level would change band, which is the
   case that needs a streak behind it. */
function isBoundaryLevel(level) {
  return level === CONFIG.BAND_RECOGNITION_TOP || level === CONFIG.BAND_PRODUCTION_TOP;
}

function freshProgress() {
  return {
    level: CONFIG.LEVEL_MIN,
    correctStreak: 0,
    totalCorrect: 0,
    totalWrong: 0,
    totalAlmost: 0,
    lastSeen: null,
    timesSeen: 0,
    lapses: 0,
    enabled: true,
  };
}

/* A word the learner keeps missing, as against one they simply have not met
   yet. The count is the current run of trouble, not a lifetime tally, so this
   goes false again as soon as the word comes good. */
/* Where a word lands when it is answered right after "I know this": the
   start of the next band, so a word you already know skips the drilling of
   the stage it was in. In the last band there is no next one, so it moves on
   JUMP_IN_LAST_BAND levels instead. */
function jumpAhead(level) {
  if (level <= CONFIG.BAND_RECOGNITION_TOP) return CONFIG.BAND_RECOGNITION_TOP + 1;
  if (level <= CONFIG.BAND_PRODUCTION_TOP) return CONFIG.BAND_PRODUCTION_TOP + 1;
  return Math.min(CONFIG.LEVEL_CEILING, level + CONFIG.JUMP_IN_LAST_BAND);
}

function isSticking(progress) {
  return (progress.lapses || 0) >= CONFIG.STICKY_LAPSES;
}

/* Apply one result and return the updated progress plus what changed, so
   the round summary can report levelled up and dropped without having to
   diff two snapshots itself.

   The outcome is "correct", "almost" or "wrong". true and false are still
   accepted and mean the first and the last, because that is what every
   caller said before the amber band existed. */
function applyResult(progress, outcome, now) {
  const result = outcome === true ? "correct"
    : outcome === false ? "wrong"
    : String(outcome);
  const p = { ...progress };
  const before = p.level;
  p.timesSeen += 1;
  p.lastSeen = now;

  if (result === "correct") {
    p.correctStreak += 1;
    p.totalCorrect += 1;
    // A boundary only opens once the streak is long enough; below that the
    // word stays put and keeps its streak, so the next right answer moves it.
    const heldAtBoundary = isBoundaryLevel(p.level) && p.correctStreak < CONFIG.BOUNDARY_STREAK;
    if (!heldAtBoundary) p.level = Math.min(CONFIG.LEVEL_CEILING, p.level + 1);
    // Got right enough times running to call the trouble over. The count goes
    // back to zero rather than down by one: the run has ended, and a word
    // three-for-three is not still a sticking point.
    if (p.correctStreak >= CONFIG.RELEARN_STREAK) p.lapses = 0;
  } else if (result === "seen") {
    // An introduction is not an answer. It marks the word met, so it is not
    // introduced again, and clears the standing request to teach it, which
    // this was the answer to.
    p.needsTeaching = false;
  } else if (result === "almost") {
    // An answer one slip from the mark should not cost a level, and should
    // not buy one either: the word holds exactly where it was. The streak
    // stands rather than breaking, so a near miss the learner then fixes
    // can still carry a word across a band boundary.
    p.totalAlmost = (p.totalAlmost || 0) + 1;
  } else {
    p.correctStreak = 0;
    p.totalWrong += 1;
    p.level = Math.max(CONFIG.LEVEL_MIN, p.level - 1);
    p.lapses = (p.lapses || 0) + 1;
    // Past the threshold, asking again is not the answer; the word gets
    // shown again first. Set on every miss while it is sticking, so a word
    // that keeps going wrong keeps being explained.
    if (isSticking(p)) p.needsTeaching = true;
  }

  return {
    progress: p,
    sticking: isSticking(p),
    result,
    held: result === "almost",
    levelBefore: before,
    levelAfter: p.level,
    movedUp: p.level > before,
    movedDown: p.level < before,
    bandChanged: bandForLevel(before).key !== bandForLevel(p.level).key,
  };
}

/* ---------------------------------------------------------------
   Selection
   --------------------------------------------------------------- */

function hoursSince(iso, now) {
  if (!iso) return Infinity;            // never seen, treat as maximally overdue
  const ms = new Date(now) - new Date(iso);
  return ms <= 0 ? 0 : ms / 3600000;
}

function selectionWeight(progress, now) {
  const level = Math.min(progress.level, CONFIG.BAND_CLOZE_TOP);
  const levelPart = CONFIG.WEIGHT_LEVEL_BASE - level;
  const hrs = hoursSince(progress.lastSeen, now);
  const recencyPart = CONFIG.WEIGHT_RECENCY_MAX
    * Math.min(1, hrs / CONFIG.RECENCY_FULL_HOURS);
  // A word you keep missing is pulled forward on top of whatever its level
  // says, because the level alone cannot tell "new" from "not going in".
  const sticky = isSticking(progress) ? CONFIG.STICKY_WEIGHT : 1;
  const sparing = progress.level >= CONFIG.SPARING_LEVEL && !isSticking(progress) ? CONFIG.SPARING_FACTOR : 1;
  return Math.max(CONFIG.WEIGHT_FLOOR, (levelPart + recencyPart) * sticky * sparing);
}

/* Draw `count` distinct words by weight, without replacement so that one
   heavily weighted word cannot fill the round on its own. */
function drawFrom(pool, count) {
  const picked = [];
  const remaining = pool.slice();
  const n = Math.min(count, remaining.length);
  for (let i = 0; i < n; i++) {
    const total = remaining.reduce((a, c) => a + c.weight, 0);
    if (total <= 0) break;
    let r = Math.random() * total;
    let idx = remaining.length - 1;
    for (let j = 0; j < remaining.length; j++) {
      r -= remaining[j].weight;
      if (r <= 0) { idx = j; break; }
    }
    picked.push(remaining[idx].word);
    remaining.splice(idx, 1);
  }
  return picked;
}

/* Learnt and out of the rounds: met, at or past the line, and not being
   missed. */
function isRetiredAt(progress, level = CONFIG.RETIRE_LEVEL) {
  return !!progress.timesSeen && progress.level >= level && !isSticking(progress);
}

/* How many words are part-learned: met, but not yet out of recognition. */
function stillSettling(words, progressFor) {
  return words.filter((w) => {
    const p = progressFor(w.id);
    return p.enabled !== false && p.timesSeen && p.level < CONFIG.SETTLED_LEVEL;
  }).length;
}

/* How many new words this round may introduce. Falls to zero while the
   learner already has a capful on the go, and climbs back as they settle. */
function newWordAllowance(words, progressFor) {
  return Math.max(0, Math.min(CONFIG.MAX_NEW_PER_ROUND,
    CONFIG.LEARNING_CAP - stillSettling(words, progressFor)));
}

/* A round: the new words the allowance permits, then the ones already met.

   The new words are taken in teaching order rather than by weight, because
   among words you have never seen there is nothing to weigh; what matters is
   which is worth knowing first. `options.rankOf` supplies that order, and
   without it they come in bank order.

   Nothing tops the round back up to full length from the new pile. That is
   the point: on a fresh bank the first round is five words, not fifteen
   words nobody has met, and it grows as there is something to grow with.

   `options.canIntroduce` keeps some words from being new at all while still
   letting them come back once met: the app uses it for the number words,
   which have a drill of their own.

   Retired words (see RETIRE_LEVEL) are left out, bar a couple of checks on
   ones long unseen. `options.retireAt` moves the line, and
   `options.checks` sets how many checks a round may have: a Levels step
   passes `retireAt` at its own target and no checks, because a word at the
   target has done its job for that step. */
function pickRound(words, progressFor, now, count = CONFIG.ROUND_SIZE, options = {}) {
  const maxNew = options.maxNew === undefined
    ? newWordAllowance(words, progressFor)
    : options.maxNew;
  const rankOf = options.rankOf || (() => 0);
  const entry = (w) => ({ word: w, weight: selectionWeight(progressFor(w.id), now) });
  const enabled = words.filter((w) => progressFor(w.id).enabled !== false);
  const isNew = (w) => !progressFor(w.id).timesSeen;
  const canIntroduce = options.canIntroduce || (() => true);

  const fresh = enabled.filter((w) => isNew(w) && canIntroduce(w))
    .sort((a, b) => rankOf(a.id) - rankOf(b.id))
    .slice(0, Math.max(0, Math.min(maxNew, count)));
  const retireAt = options.retireAt === undefined ? CONFIG.RETIRE_LEVEL : options.retireAt;
  const checks = options.checks === undefined ? CONFIG.RETIRE_CHECKS_PER_ROUND : options.checks;
  const isRetired = (w) => isRetiredAt(progressFor(w.id), retireAt);
  const metAll = enabled.filter((w) => !isNew(w));
  // The longest unseen first, so a check goes where forgetting is likeliest.
  const due = metAll.filter((w) => isRetired(w)
      && hoursSince(progressFor(w.id).lastSeen, now) >= CONFIG.RETIRE_CHECK_DAYS * 24)
    .sort((a, b) => String(progressFor(a.id).lastSeen || "").localeCompare(String(progressFor(b.id).lastSeen || "")))
    .slice(0, Math.max(0, checks));
  const met = metAll.filter((w) => !isRetired(w)).concat(due).map(entry);

  /* Words still being learnt get first call on half of what is left.

     Drawn purely by weight, a round a month in was nine or ten words already
     settled and four or five still on the way up, simply because there are
     more of the former. The ones on the way up are what hold the allowance
     shut, so they crept, the allowance stayed at nought, and a learner on
     two rounds a day met about 130 words in sixty days. Giving them half the
     places roughly doubles that without starving what is already known: the
     other half is still drawn by weight from everything, which is where
     overdue words come from. */
  const room = Math.max(0, count - fresh.length);
  const learning = met.filter((x) => progressFor(x.word.id).level < CONFIG.SETTLED_LEVEL);
  const first = drawFrom(learning, Math.min(learning.length, Math.ceil(room * CONFIG.LEARNING_SHARE)));
  const taken = new Set(first.map((w) => w.id));
  const rest = drawFrom(met.filter((x) => !taken.has(x.word.id)), room - first.length);

  return fresh.concat(first, rest);
}

/* A round of whole sentences, for Write it and for Tap the words.

   pickRound is right for words and wrong for sentences, in two ways that
   showed up as "too repetitive". It brings back a sentence answered right a
   minute ago, which by then is remembered rather than produced. And it takes
   new ones strictly easiest first, which in a bank of sentences means a run
   of near-copies built on the same few verbs: Tengo que ir, Tenemos que ir,
   ¿Puedo ir?, No voy a ir.

   So: anything got right in the last SENTENCE_REST_HOURS rests. Within a
   round no two sentences share a content word (`keysOf`: the nouns, verbs,
   adjectives and adverbs in it), so each one is about something different.
   Among new ones, a sentence using a word you are learning right now comes
   first (`boostOf`), then the easiest. The round is filled to full length
   from new sentences when there are not enough to review, and only if both
   run out does it allow a repeated content word, then a resting sentence. */
function pickSentenceRound(pool, progressFor, now, count, options = {}) {
  const maxNew = options.maxNew === undefined ? Math.ceil(count / 2) : options.maxNew;
  const keysOf = options.keysOf || (() => []);
  const rankOf = options.rankOf || (() => 0);
  const boostOf = options.boostOf || (() => 0);
  const t = Date.parse(now);
  const rest = CONFIG.SENTENCE_REST_HOURS * 3600e3;
  const enabled = pool.filter((x) => progressFor(x.id).enabled !== false);
  const isNew = (x) => !progressFor(x.id).timesSeen;
  const resting = (x) => {
    const p = progressFor(x.id);
    return !!p.lastSeen && p.correctStreak > 0 && t - Date.parse(p.lastSeen) < rest;
  };

  const fresh = enabled.filter(isNew)
    .sort((a, b) => boostOf(b) - boostOf(a) || rankOf(a) - rankOf(b));
  // Reviews weakest and stalest first, with a little shuffle so two equal
  // ones do not always come in the same order.
  const review = shuffle(enabled.filter((x) => !isNew(x) && !resting(x)))
    .map((x) => ({ x, w: selectionWeight(progressFor(x.id), now) }))
    .sort((a, b) => b.w - a.w).map((r) => r.x);
  const resters = enabled.filter((x) => !isNew(x) && resting(x));

  // The same words under two ids (the bank has a few) never share a round,
  // however short of sentences it is.
  const textOf = (x) => normalise(String((x.item ? x.item.es : x.es) || x.id));
  const out = [], ids = new Set(), used = new Set(), texts = new Set();
  const fits = (x) => keysOf(x).every((k) => !used.has(k));
  const take = (x) => { out.push(x); ids.add(x.id); texts.add(textOf(x)); keysOf(x).forEach((k) => used.add(k)); };
  const fill = (list, limit, strict) => {
    for (const x of list) {
      if (out.length >= count || limit <= 0) break;
      if (ids.has(x.id) || texts.has(textOf(x)) || (strict && !fits(x))) continue;
      take(x); limit--;
    }
  };
  fill(fresh, Math.min(maxNew, count), true);
  fill(review, count, true);
  fill(fresh, count, true);       // not enough to review: more new, not repeats
  fill(fresh, count, false);
  fill(review, count, false);
  fill(resters, count, false);    // the very last resort
  return shuffle(out);
}

/* Every way of writing `text` with one of its whole questions swapped for an
   interchangeable one (equivalents.js). "Hola, ¿qué tal?" gives "Hola,
   ¿cómo estás?", "Hola, ¿qué más?" and the rest. A question only counts as
   whole between ¿ and ?, so "¿Qué tal el viaje?" gives nothing. */
function swapVariants(text, groups) {
  const s = String(text == null ? "" : text);
  const out = [s];
  const re = /¿[^¿?]*\?/g;
  let m;
  while ((m = re.exec(s))) {
    const seg = m[0];
    const key = normalise(seg);
    const group = (groups || []).find((g) => g.some((x) => normalise(x) === key));
    if (!group) continue;
    const capital = /^¿\p{Lu}/u.test(seg);
    for (const alt of group) {
      if (normalise(alt) === key) continue;
      const rep = capital ? "¿" + alt.charAt(1).toUpperCase() + alt.slice(2) : alt;
      out.push(s.slice(0, m.index) + rep + s.slice(m.index + seg.length));
    }
  }
  return out;
}

/* ---------------------------------------------------------------
   Building a card
   --------------------------------------------------------------- */

/* Decide what to ask for a word at its current level. A cloze word with
   no sentence falls back to production and says so, which is what the
   Manage screen flags. */
function buildCard(word, progress, sentencesForWord, options = {}) {
  // A word not yet met is shown rather than asked, whatever level it is at,
  // and so is one that has been missed often enough to have earned the
  // explanation a second time.
  const unmet = progress.timesSeen < CONFIG.INTRODUCE_UNTIL_SEEN;
  if (options.introduce !== false && (unmet || progress.needsTeaching)) {
    return introCard(word, sentencesForWord, { relearn: !unmet });
  }
  const band = bandForLevel(progress.level);

  /* Which way round, when the learner has said. "en" is always Spanish shown,
     English typed; "es" is always the Spanish to produce, so a word that would
     have been a recognition card is asked the other way instead. Left alone,
     the level decides, as it always has. */
  if (options.direction === "en") return recognitionCard(word);
  if (options.direction === "es" && band.key === BANDS.recognition.key) return productionCard(word);

  if (band.key === BANDS.cloze.key) {
    const pool = sentencesForWord(word.id);
    if (pool.length) {
      const s = pool[Math.floor(Math.random() * pool.length)];
      return {
        word, band: BANDS.cloze, fellBack: false, sentence: s,
        prompt: s.es.replace(/\{[^}]*\}/, "_____"),
        promptHint: s.en,
        accepted: [s.answer],
        reveal: s.answer,
        revealContext: s.es.replace(/\{([^}]*)\}/, "$1"),
      };
    }
    return {
      ...productionCard(word), fellBack: true,
    };
  }

  if (band.key === BANDS.production.key) return productionCard(word);
  return recognitionCard(word);
}

/* `en_alt` is accepted but never shown. The prompt on a production card is
   the gloss list, so putting every synonym in `en` would turn "pretty" into
   "pretty, nice, lovely, beautiful, good-looking" and give the answer away
   from the other direction. Accepted and quiet is what is wanted. */
function recognitionCard(word) {
  return {
    word, band: BANDS.recognition, fellBack: false, sentence: null,
    prompt: word.es,
    promptHint: word.pos,
    accepted: word.en.concat(word.en_alt || []),
    reveal: word.en.join(", "),
    revealContext: word.es,
  };
}

/* The teaching card: everything about the word at once, and nothing to type.
   The sentence keeps the word in place rather than blanking it, because the
   point here is to show the word working, not to test whether it is known. */
function introCard(word, sentencesForWord, options = {}) {
  const pool = sentencesForWord(word.id);
  const s = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
  return {
    word, band: options.relearn ? BANDS.relearn : BANDS.intro,
    intro: true, relearn: !!options.relearn, fellBack: false, sentence: s,
    prompt: word.es,
    promptHint: word.pos,
    accepted: [],                       // there is nothing to answer
    reveal: word.en.join(", "),
    revealContext: "",
    example: s ? { es: s.es.replace(/\{([^}]*)\}/, "$1"), en: s.en, target: s.answer } : null,
  };
}

function productionCard(word) {
  return {
    word, band: BANDS.production, fellBack: false, sentence: null,
    prompt: word.en.join(", "),
    /* The hint slot earns its keep here. Several Spanish words can answer
       one English prompt, and "to be" with nothing else said is not a
       question anyone can answer; the sense tag says which of them is
       wanted without giving away a letter of it. */
    promptHint: word.sense ? `${word.pos} · ${word.sense}` : word.pos,
    accepted: [word.es, ...(word.es_alt || [])],
    reveal: word.es,
    revealContext: "",
  };
}

/* ---------------------------------------------------------------
   Answer checking
   --------------------------------------------------------------- */

/* Fold a typed answer down to something comparable: no case, no accents,
   no punctuation. Typing on a phone keyboard without accents still
   passes; the accented form is always what gets shown back on reveal. */
function normalise(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")     // strip the combining accents NFD exposed
    .toLowerCase()
    .replace(/[¿¡?!.,;:"'()]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/* The same string with a leading article removed, or null when it has
   none. Lets "la mesa" and "mesa" match each other in both directions. */
function withoutArticle(normalised) {
  const m = normalised.match(/^(\S+)\s+(.+)$/);
  if (m && CONFIG.OPTIONAL_ARTICLES.includes(m[1])) return m[2];
  return null;
}

function variants(normalised) {
  const out = [normalised];
  const bare = withoutArticle(normalised);
  if (bare) out.push(bare);
  return out;
}

/* Levenshtein, kept because it is the plain definition and the one the
   distance thresholds were set against. */
function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        prev[j] + 1,
        row[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = row;
  }
  return prev[b.length];
}

/* The same, but a swapped pair of letters costs one edit rather than two.
   Typing "hunegr" for "hunger" is one slip of the fingers and should be
   judged as one; plain Levenshtein calls it two and sends it to the wrong
   side of the amber threshold. This is the optimal string alignment form,
   which does not allow a substring to be edited twice; that restriction
   does not matter at the distances used here. */
function damerau(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let twoBack = null;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], twoBack[j - 2] + 1);
      }
    }
    twoBack = prev;
    prev = row;
  }
  return prev[b.length];
}

/* Case and accents folded away, but nothing added or removed, so an index
   into the folded string still points at the same character of the
   original. normalise() makes no such promise, because it also drops
   punctuation and collapses runs of space; the char-level highlight below
   needs the promise. */
function fold(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/* The string with its first word removed, when that word is in the list.
   Used in both directions, so it does not matter which side carried the
   article. */
function stripLeading(normalised, words) {
  const m = normalised.match(/^(\S+)\s+(.+)$/);
  return m && words.includes(m[1]) ? m[2] : normalised;
}

/* Why a typed answer misses, or null when it is too far off to be worth
   flagging rather than failing. Both arguments are already normalised. */
function nearMiss(given, want) {
  const ga = stripLeading(given, CONFIG.FLAGGED_ARTICLES);
  const wa = stripLeading(want, CONFIG.FLAGGED_ARTICLES);
  if (ga === wa) return "article";
  if (stripLeading(ga, CONFIG.FLAGGED_PREFIXES) === stripLeading(wa, CONFIG.FLAGGED_PREFIXES)) {
    return "infinitive";
  }
  const allowance = want.length >= CONFIG.NEAR_LONG_FROM
    ? CONFIG.NEAR_DISTANCE_LONG
    : CONFIG.NEAR_DISTANCE;
  if (damerau(given, want) <= allowance) return "spelling";
  return null;
}

/* Where one word went wrong, as the answer's own letters: the part that
   was right, the part to look at, and the rest. Falls back to marking the
   whole word when folding changed its length, which would put the slice
   indices out by one and highlight the wrong letters. */
function charParts(typedWord, expectedWord) {
  const t = fold(typedWord);
  const e = fold(expectedWord);
  if (e.length !== expectedWord.length) return { head: "", fix: expectedWord, tail: "" };
  let head = 0;
  while (head < t.length && head < e.length && t[head] === e[head]) head++;
  let tail = 0;
  while (tail < e.length - head && tail < t.length - head
         && t[t.length - 1 - tail] === e[e.length - 1 - tail]) tail++;
  return {
    head: expectedWord.slice(0, head),
    fix: expectedWord.slice(head, expectedWord.length - tail),
    tail: expectedWord.slice(expectedWord.length - tail),
  };
}

/* A word-level diff of what was typed against the answer, returned as data
   rather than markup so that app.js keeps sole charge of what the card
   looks like. Words are matched folded, but every op carries the original
   spelling, so the card can show the accents back.

   Ops are "same", "extra" (typed but not in the answer), "missing" (in the
   answer but not typed) and "changed" (one word for another close enough
   to be the same word misspelled, which carries the letter-level parts). */
function diffAnswer(typed, expected) {
  const a = String(typed).trim().split(/\s+/).filter(Boolean);
  const b = String(expected).trim().split(/\s+/).filter(Boolean);
  const same = (x, y) => normalise(x) === normalise(y);

  // Longest common subsequence of the two word lists, from the back, so
  // the walk forwards below can always take the branch that keeps more.
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      L[i][j] = same(a[i], b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    }
  }

  const ops = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (same(a[i], b[j])) { ops.push({ op: "same", text: b[j] }); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) { ops.push({ op: "extra", text: a[i] }); i++; }
    else { ops.push({ op: "missing", text: b[j] }); j++; }
  }
  while (i < a.length) ops.push({ op: "extra", text: a[i++] });
  while (j < b.length) ops.push({ op: "missing", text: b[j++] });

  // An extra next to a missing is usually not two edits but one word typed
  // wrong, and reads far better said that way.
  const out = [];
  for (let k = 0; k < ops.length; k++) {
    const x = ops[k], y = ops[k + 1];
    const pair = y && ((x.op === "extra" && y.op === "missing") || (x.op === "missing" && y.op === "extra"));
    if (pair) {
      const typedWord = x.op === "extra" ? x.text : y.text;
      const wantWord = x.op === "missing" ? x.text : y.text;
      if (damerau(normalise(typedWord), normalise(wantWord)) <= CONFIG.NEAR_DISTANCE_LONG) {
        out.push({ op: "changed", text: wantWord, typed: typedWord, ...charParts(typedWord, wantWord) });
        k++;
        continue;
      }
    }
    out.push(x);
  }
  return out;
}

/* Returns { correct, almost, matched, near, reason, diff }.

   `correct` is a clean pass, with `near` marking one that only happened
   because typo tolerance was on, so the UI can say so rather than quietly
   letting a misspelling through. `almost` is the amber band: close enough
   that calling it wrong would be a lie, far enough that waving it through
   would be a different one. `reason` says which rule caught it and `diff`
   says where, for the card to draw. */
function checkAnswer(typed, accepted, options = {}) {
  const typoOn = !!options.typoTolerance;
  const given = variants(normalise(typed));
  const miss = { correct: false, almost: false, matched: null, near: false,
                 reason: null, diff: null, sibling: null, equivalent: false };
  if (!given[0]) return miss;

  /* The first accepted string is the one the card is teaching; anything after
     it is another way of saying the same thing. Both are right, and the card
     wants to know which so it can say "also right, and this one is X" rather
     than nothing at all. */
  for (let i = 0; i < accepted.length; i++) {
    const candidate = accepted[i];
    const want = variants(normalise(candidate));
    for (const g of given) {
      for (const w of want) {
        if (g === w) {
          return { ...miss, correct: true, matched: candidate, equivalent: i > 0 };
        }
      }
    }
  }
  if (typoOn) {
    for (const candidate of accepted) {
      const want = variants(normalise(candidate));
      for (const g of given) {
        for (const w of want) {
          if (damerau(g, w) <= CONFIG.TYPO_DISTANCE) {
            return { ...miss, correct: true, matched: candidate, near: true,
                     equivalent: accepted.indexOf(candidate) > 0 };
          }
        }
      }
    }
  }

  /* Before spelling: another Spanish word that also means what the prompt
     said. ser and estar are both "to be", and typing the other one is not a
     typo and not ignorance of the word; it is the one thing about the pair
     nobody gets right first time. Amber, and named for what it is, so the
     card can say which sense this one wanted instead of "a letter out".

     Checked ahead of the spelling rules on purpose: tu and su are one edit
     apart, and calling that a misspelling is the wrong answer to it. */
  for (const sib of options.siblings || []) {
    const want = variants(normalise(sib.es));
    for (const g of given) {
      for (const w of want) {
        if (g === w) {
          return { ...miss, almost: true, reason: "sense", sibling: sib };
        }
      }
    }
  }

  // Nothing passed, so find the closest answer worth flagging. Closest by
  // edit distance rather than first listed, so a word with several English
  // glosses is judged against the one actually being reached for.
  let best = null;
  for (const candidate of accepted) {
    const w = normalise(candidate);
    for (const g of given) {
      const reason = nearMiss(g, w);
      if (!reason) continue;
      const distance = damerau(g, w);
      if (!best || distance < best.distance) best = { candidate, reason, distance };
    }
  }
  if (!best) return miss;
  return {
    ...miss,
    almost: true,
    matched: best.candidate,
    reason: best.reason,
    diff: diffAnswer(typed, best.candidate),
  };
}

/* Marking what was heard. The answer is whatever was read aloud, typed back
   in Spanish; accents, capitals and punctuation do not count, as everywhere
   else in the app.

   Marked by the word, because that is how listening goes wrong: a word
   missed, a word heard as a different one, or one run into the next.
   `heard` is how many words came through and `of` how many there were, so
   the card can say "5 of 6" rather than just "wrong". The word diff comes
   back on every miss, wrong ones included: which words did not come through
   is the useful part of getting a dictation wrong. */
function checkHeard(typed, said, options = {}) {
  const miss = { correct: false, almost: false, matched: null, near: false,
                 reason: null, diff: null, sibling: null, equivalent: false,
                 heard: 0, of: 0 };
  const g = normalise(typed);
  const w = normalise(said);
  const of = w ? w.split(" ").length : 0;
  if (!g) return { ...miss, of };
  if (g === w) return { ...miss, correct: true, matched: said, heard: of, of };
  if (options.typoTolerance && damerau(g, w) <= CONFIG.TYPO_DISTANCE) {
    return { ...miss, correct: true, near: true, matched: said, heard: of, of };
  }
  const diff = diffAnswer(typed, said);
  const heard = diff.filter((o) => o.op === "same").length;
  // A misspelt word is one slip, not an extra and a missing.
  const slips = diff.filter((o) => o.op !== "same").length;
  const close = slips <= Math.max(1, Math.floor(of / CONFIG.LISTEN_WORDS_PER_SLIP));
  return { ...miss, almost: close, reason: close ? "heard" : null,
           matched: said, diff, heard, of };
}

/* ---------------------------------------------------------------
   Grammar: what each question remembers, and how much it is wanted
   --------------------------------------------------------------- */

/* One answer to a grammar question, folded into its record. The record is
   small on purpose: how many times answered, how many right, how the last
   one went, the current run of right answers and when. */
/* A Verb endings answer, kept per tense and per regular or irregular, as
   the last thirty outcomes in order ("1" right, "0" not). The Levels tab asks
   for 27 of the last 30, which a record of every answer ever would bury
   under the early wrong ones. */
const DRILL_RECENT = 30;
function recordDrill(rec, right, at) {
  const r = rec || { n: 0, r: 0, recent: "", at: null };
  return {
    n: (r.n || 0) + 1,
    r: (r.r || 0) + (right ? 1 : 0),
    recent: (String(r.recent || "") + (right ? "1" : "0")).slice(-DRILL_RECENT),
    at,
  };
}

function recordGrammar(rec, right, at) {
  const r = rec || { n: 0, r: 0, last: null, streak: 0, at: null };
  return {
    n: (r.n || 0) + 1,
    r: (r.r || 0) + (right ? 1 : 0),
    last: right ? "r" : "w",
    streak: right ? (r.streak || 0) + 1 : 0,
    at,
  };
}

/* How much a question is wanted in the next round. Wrong last time is the
   strongest pull; each right answer in a row halves it and then some, down
   to a floor, so nothing is ever retired completely. */
function grammarWeight(rec) {
  if (!rec || !rec.n) return CONFIG.GRAMMAR_WEIGHT_NEW;
  if (rec.last === "w") return CONFIG.GRAMMAR_WEIGHT_WRONG;
  return Math.max(CONFIG.GRAMMAR_WEIGHT_FLOOR, 1 / (1 + (rec.streak || 0)));
}

/* Draw `size` entries at random, each in proportion to its weight and none
   twice, with at most `cap` from any one group when a cap is given. */
function weightedDraw(entries, size, weightOf, groupOf, cap) {
  const pool = entries.slice();
  const out = [];
  const per = new Map();
  while (out.length < size && pool.length) {
    const open = pool.filter((e) => !cap || (per.get(groupOf(e)) || 0) < cap);
    if (!open.length) break;
    const total = open.reduce((n, e) => n + weightOf(e), 0);
    let roll = Math.random() * total;
    let chosen = open[open.length - 1];
    for (const e of open) { roll -= weightOf(e); if (roll <= 0) { chosen = e; break; } }
    pool.splice(pool.indexOf(chosen), 1);
    out.push(chosen);
    per.set(groupOf(chosen), (per.get(groupOf(chosen)) || 0) + 1);
  }
  return out;
}

/* ---------------------------------------------------------------
   Sentences: what a sentence needs, and what to do with it
   --------------------------------------------------------------- */

/* Marks a token as grammar rather than vocabulary. Not a word id, and cannot
   collide with one, because no bank id has a space in it. */
const FREE_TOKEN = "free token";

/* One Spanish word, folded down to something comparable. Punctuation goes,
   which matters more than it sounds: without it "cuesta?" and "cuesta" are
   different tokens, and a sentence made entirely of words in the bank reads
   as one full of words that are not. */
function wordToken(text) {
  return fold(text).replace(/[^\p{L}\p{N}']/gu, "");
}

function tokenise(es) {
  return String(es == null ? "" : es).replace(/[{}]/g, "").split(/\s+/)
    .map(wordToken).filter(Boolean);
}

/* The surface forms of one word: everything a learner who knows the word
   could reasonably be expected to recognise in a sentence.

   The headword and its alternatives, each word of a multi-word entry on its
   own (the entry for how much does it cost teaches "cuesta"), every inflected
   form the bank itself puts in a sentence for it, and for a verb every form
   the tables can build. `conjugate` is handed in rather than reached for,
   because the engine is not allowed to know that Spanish has verbs. */
function formsOfWord(word, sentencesForWord, conjugate) {
  const out = new Set();
  const add = (v) => { const t = wordToken(v); if (t) out.add(t); };
  add(word.es);
  for (const alt of word.es_alt || []) add(alt);
  for (const part of String(word.es).split(/\s+/)) add(part);
  for (const s of sentencesForWord(word.id) || []) add(s.answer);
  if (conjugate && word.pos === "verb") for (const form of conjugate(word.es)) add(form);
  return [...out];
}

/* An index from surface form to word id, built once over the whole bank.
   A form two words share goes to whichever is taught first, so "es" counts as
   ser rather than as some later homograph.

   A noun's plural joins the contest like any other form, so casas is houses,
   not you marry, when casa is taught before casarse. Without it the verb
   would win by default, being the only word that spells it outright. */
function buildFormIndex(words, sentencesForWord, options = {}) {
  const conjugate = options.conjugate || null;
  const rankOf = options.rankOf || (() => 0);
  const index = new Map();
  const put = (form, id) => {
    const held = index.get(form);
    if (held === undefined || rankOf(id) < rankOf(held)) index.set(form, id);
  };
  for (const w of words) {
    for (const form of formsOfWord(w, sentencesForWord, conjugate)) put(form, w.id);
    if (w.pos === "noun" && !/\s/.test(w.es)) {
      const t = wordToken(w.es);
      if (t) put(/[aeiouáéó]$/.test(t) ? t + "s" : /z$/.test(t) ? t.slice(0, -1) + "ces" : t + "es", w.id);
    }
  }
  return index;
}

/* Which word a token belongs to, or null.

   Beyond a straight hit, a token counts as the word it is plainly a form of:
   a plural, or the other gender of an adjective. Deliberately no cleverer
   than that. Anything more starts claiming the learner knows forms nobody has
   put in front of them, and a sentence offered on that basis is a sentence
   they cannot do. */
function wordForToken(token, index) {
  if (!token) return null;
  if (CONFIG.FREE_TOKENS.includes(token)) return FREE_TOKEN;
  if (index.has(token)) return index.get(token);
  const tries = [];
  if (token.endsWith("es")) tries.push(token.slice(0, -2), token.slice(0, -2) + "z");
  if (token.endsWith("s")) tries.push(token.slice(0, -1));
  if (/[ao]$/.test(token)) tries.push(token.slice(0, -1) + (token.endsWith("a") ? "o" : "a"));
  if (/[ao]s$/.test(token)) tries.push(token.slice(0, -2) + "o", token.slice(0, -2) + "a");
  for (const t of tries) if (index.has(t)) return index.get(t);
  return null;
}

/* What a sentence asks of the learner: the bank words it uses, and the tokens
   the bank cannot account for at all. A sentence with loose tokens is never
   offered, because there is no honest moment at which it becomes fair. */
function sentenceNeeds(es, index) {
  const needs = new Set();
  const loose = [];
  for (const t of tokenise(es)) {
    const id = wordForToken(t, index);
    if (id === FREE_TOKEN) continue;
    if (id) needs.add(id);
    else loose.push(t);
  }
  return { needs: [...needs], loose };
}

/* Ready when every word in it has been met. Not mastered: met. The sentence
   is the exercise that turns half-known words into something you can say, so
   requiring mastery of each one first would put it permanently out of reach. */
function sentenceReady(needs, progressFor) {
  return needs.every((id) => {
    const p = progressFor(id);
    return p.enabled !== false && p.timesSeen > 0;
  });
}

/* The hardest word in a sentence decides where the sentence sits, so a round
   of sentences can be drawn commonest-first the way a round of words is. */
function sentenceRank(needs, rankOf) {
  return needs.reduce((worst, id) => Math.max(worst, rankOf(id)), 0);
}

function shuffle(list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const held = out[i]; out[i] = out[j]; out[j] = held;
  }
  return out;
}

/* A sentence card. At or below TILE_TOP the words are given and the job is
   the order; above it, the whole thing is typed. A wrong answer drops the
   level like any other card, so failing a typed sentence hands the tiles back
   rather than leaving the learner at a wall.

   Distractor tiles come from `options.distractors`, filled by the caller,
   because a plausible wrong word is a fact about Spanish and the engine holds
   no Spanish. */
function sentenceCard(item, progress, options = {}) {
  const level = progress.level || CONFIG.LEVEL_MIN;
  const answer = String(item.es).replace(/[{}]/g, "");
  /* A stand-in word, the same trick the conjugation drill uses: the practice
     screen then draws a sentence card without knowing it is one, and only the
     places that must care (which progress book to write to) ask. */
  const base = {
    isSentence: true, item, sentence: null,
    word: { id: item.id, es: answer, note: item.note || "" },
    prompt: item.en,
    promptHint: "",
    accepted: [answer],
    reveal: answer,
    revealContext: "",
    note: item.note || "",
    fellBack: false,
  };
  if (level > CONFIG.SENTENCE_TILE_TOP) {
    return { ...base, band: BANDS.translate, tiles: null, tileAnswer: null };
  }
  /* Tiles carry bare words. The punctuation belongs to the sentence, not to
     any one word in it, and a tile reading "ir." or the opening upside-down
     question mark is a tile that looks like a mistake. The reveal still shows
     the sentence written properly. */
  const parts = answer.split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean);
  const extra = (options.distractors || []).slice(0, CONFIG.TILE_DISTRACTORS);
  /* Tiles are lower case, all of them. Spanish capitalises almost nothing, so
     the one capital in the tray is the first word of the answer and a free
     guess; the reveal still shows the sentence written properly. */
  const lower = (t) => String(t).toLocaleLowerCase("es");
  const tiles = shuffle(parts.map((text, i) => ({ text: lower(text), key: "w" + i }))
    .concat(extra.map((text, i) => ({ text: lower(text), key: "x" + i, decoy: true }))));
  return { ...base, band: BANDS.build, tiles, tileAnswer: parts.map(lower) };
}

/* Grading a built sentence. The tiles carry the words, so spelling cannot be
   wrong and the only question is the order; comparing folded tokens keeps
   capitals and punctuation out of it.

   Two words swapped is amber rather than wrong, for the same reason one
   letter is: it is a slip in something otherwise right. Wrong words, or the
   wrong number of them, is not a slip. `wrongAt` is the first position that
   does not match, which is where the card draws the eye. */
function checkSequence(picked, want) {
  const got = picked.map(wordToken).filter(Boolean);
  const target = (want || []).map(wordToken).filter(Boolean);
  const miss = { correct: false, almost: false, matched: null, near: false,
                 reason: null, diff: null, sibling: null, equivalent: false, wrongAt: -1 };
  if (!got.length) return miss;
  if (got.length === target.length && got.every((t, i) => t === target[i])) {
    return { ...miss, correct: true, matched: want.join(" ") };
  }
  const sameWords = got.length === target.length
    && got.slice().sort().join("|") === target.slice().sort().join("|");
  const outOfPlace = got.filter((t, i) => t !== target[i]).length;
  const swapped = sameWords && outOfPlace === 2;
  const wrongAt = got.findIndex((t, i) => t !== target[i]);
  return {
    ...miss,
    almost: swapped,
    matched: swapped ? want.join(" ") : null,
    reason: swapped ? "order" : sameWords ? "order" : got.length === target.length ? "words" : "length",
    wrongAt: wrongAt < 0 ? Math.min(got.length, target.length) : wrongAt,
  };
}

/* Exported for the browser through the global scope; there is no build
   step and no module loader, which is the point. */
window.Engine = {
  CONFIG, BANDS, PACES, applyPace, bandForLevel, isBoundaryLevel, freshProgress, applyResult, isSticking, jumpAhead,
  selectionWeight, pickRound, stillSettling, isRetiredAt, newWordAllowance, buildCard, introCard, normalise, fold, checkAnswer,
  levenshtein, damerau, nearMiss, diffAnswer,
  wordToken, tokenise, formsOfWord, buildFormIndex, wordForToken, sentenceNeeds, sentenceReady,
  sentenceRank, sentenceCard, checkSequence, pickSentenceRound, swapVariants, checkHeard, shuffle, FREE_TOKEN,
  recordGrammar, recordDrill, DRILL_RECENT, grammarWeight, weightedDraw,
};
