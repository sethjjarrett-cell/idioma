# Idioma

A personal Spanish vocabulary trainer, built to the brief in `idioma-brief.md`.
Single user, runs locally, no accounts, no backend, no external APIs.
General Spanish, Spain first: where Spain and Latin America use different
words, Spain's is the one taught and the Latin American one is accepted and
noted.

## Running it

Double-click `index.html`. That is the whole install. There is no build step,
no package manager and no server; it is plain HTML, CSS and JavaScript loaded
with ordinary script tags, so it works straight off the disk and offline.

### On a phone, as an app

Open the GitHub Pages address in the phone's browser and add it to the home
screen: in Safari, Share then Add to Home Screen; in Chrome, the menu then Add
to Home screen (or Install app). It then opens full screen with the fox as its
icon and no browser bar, and runs with no signal.

That works because of two files. `manifest.webmanifest` says what to call it,
what colour to paint it and which icons to use. `sw.js` is a service worker
that fetches every file the app needs into one cache when it installs and
serves them from there, so the app never depends on the network except to
sync.

**Updates.** The installed app checks for a new version when it opens,
whenever it comes back into view, and when you tap Check for updates in the
menu. A new version downloads in the background and then waits: a strip under
the header says one is ready, and nothing changes until you tap Update. It
then reloads onto the new version. Your progress lives in the phone's
storage, not in the cache, so an update leaves it alone; only the round in
progress starts again.

The check works by noticing that `sw.js` has changed. The deploy workflow
stamps the commit into it on every push to main, so every deploy counts as a
change, even one that only touched `vocab.js`. Opened from `file://` none of
this runs, because browsers only allow a service worker over http(s); the app
itself behaves exactly as before.

The icons in `icons/` are cut from the fox symbol in `index.html` by
`node tools/icons/build.mjs`, so if he is ever redrawn, run that once and the
home-screen icon follows.

## Files

```
index.html      the five screens
styles.css      the theme, one token block; mobile down to a phone
seed.js         the supplied vocabulary and sentence bank, verbatim
order.js        the order words are taught in
senses.js       one line per word that shares an English meaning with another
equivalents.js  the other ways of saying the same thing, accepted but not shown
phrases.js      the sentence ladder: short things to say, earliest words first
chunks.js       the everyday phrase each common word lives in: tengo hambre
units.js        the course: units with frames, a conversation, tasks, a retelling
writing.js      Write it: 120 sentences to type from English, basic to hard
vocab.js        the generated bank: 985 more words, 1383 more sentences
topics.js       which context each word belongs to
tools/bank/     the batches vocab.js is built from, and the builder
tools/tatoeba/  importers for Tatoeba sentences and Wiktionary glosses
tools/sync/     the forty-line server, and how to deploy it once
verbs.js        the ending tables, and the one function that reads them
numbers.js      numbers spelt and read back, and the numbers drill; no DOM
pronounce.js    Spanish spelling to an English respelling; no data, all rules
speak.js        reads Spanish aloud with the device's own voice
grammar.js      fifteen grammar lessons and their drills
engine.js       levels, bands, card selection, answer checking; no DOM
store.js        localStorage, plus Export and Import
sync.js         the merge, and the two calls that move one JSON blob
gdrive.js       signing in with Google, and keeping progress in Drive
app.js          UI wiring; asks the engine for a card and draws the answer
pwa.js          registers the service worker and offers updates
sw.js           the service worker: the offline cache, one per version
manifest.webmanifest  the home-screen name, colours and icons
icons/          the fox, as a favicon and as home-screen icons
tools/icons/    cuts those icons from the fox in index.html
tests/          see below
```

`topics.js`, `verbs.js` and `pronounce.js` are each free of the DOM and of
each other, and `tests/test-data.mjs` checks all three without a browser.

`engine.js` holds every rule and touches no DOM, so the mastery logic can be
read and tested on its own. Every number the brief called out is a named
constant in `CONFIG` at the top of that file; nothing numeric is buried in the
logic, so retuning is a one-line edit.

### Why seed.js and not two .json files

A page opened from `file://` is not allowed to fetch a sibling `.json`, and
the brief asks for something that opens by double-clicking. `seed.js` is the
supplied JSON unchanged with an assignment on the front, so it stays
hand-editable and diffable exactly as JSON would be, and there is only ever
one copy of the bank.

## The look

A screen-printed film poster left in the sun: sandy paper, olive drab, burnt
orange and brick. The structure underneath is unchanged from the version
before it — fat corner radii, all-caps buttons sitting on a slab of darker
colour that the press squashes flat, a verdict block that bleeds to the card
edges and takes the colour of the answer. Only the palette and the fox moved.

Every colour is a custom property at the top of `styles.css`, and every one of
them was **checked rather than chosen by eye**, because a muted desert palette
is exactly how you ship something unreadable. Ten foreground-on-background
pairs per scheme against WCAG AA; the two that failed on the first pass, the
muted grey against the page and the label on an accent button, were solved for
rather than nudged until they looked alright. Both schemes now clear every
pair, the tightest with 5% to spare.

### Paper by default, dark by choice

Paper is the default whatever the operating system prefers. Dark is the
poster's own dark half — olive drab behind, sand in front — and is a choice
made in the menu, not a setting inherited from elsewhere. There is
deliberately no `prefers-color-scheme` rule; the tokens hang off a
`data-theme` attribute instead.

Two details that are the whole reason it feels right:

The attribute is set by a four-line script in the `<head>`, before the
stylesheet has anything to say. Doing it in `app.js`, which loads at the end
of the body, would give anyone who picked dark a white flash on every single
load.

The choice lives in its own `localStorage` key and is **not** part of the
synced state. Which theme suits a phone at night is not which theme suits a
laptop at noon, and since the sync merge lets the younger save win the
settings, putting it there would have two devices overwriting each other's
answer every time they met.

Dark is still otherwise nothing but a token swap, with one exception: the
fox's ear tips are the only dark part of him that sits outside the orange, so
on an olive background they get lifted or the ears lose their points.

The wordmark and the section headings are set in Georgia, which is on
effectively every machine. The poster's display face is a western slab nobody
has installed, and used sparingly a warm old serif reads period without
costing legibility where it matters. The paper grain is an inline SVG
turbulence filter at 5% rather than an image, so nothing is downloaded.

### The fox

Zorro, redrawn after the *Fantastic Mr Fox* poster: a broad flat head, the
dark angular brows that do as much work as anything else in saying which fox
this is, dark ear tips, green-grey eyes set wide, a large pale muzzle, and a
suit.

He is one inline `<symbol>` stamped out with `<use>`, and his three faces are
groups whose opacity reads a custom property; custom properties inherit into
the shadow tree a `<use>` builds, so an expression change is one CSS line and
no extra markup:

```css
.card.correct .verdict .fox { --fox-idle: 0; --fox-happy: 1; }
```

Two things about drawing him are worth writing down, because both were got
wrong first:

**The muzzle line decides the species.** The pale field has to start *below*
the eyes and rise only a little between them. A first attempt had it rising to
a point above the eyes, which swallowed the face and turned him into a dog.

**A bust does not fit a square frame by accident.** The head is scaled to 0.88
and lifted so the chin lands on the collar, done with a transform rather than
by rewriting every path, so the geometry that was drawn stays the geometry in
the file. Before that the coat was a tan bar he appeared to be standing
behind.

The whiskers and the suit are in a group behind `--fox-detail`, which
`.fox-sm` sets to zero: at 32px in a header a clean head reads better than
either, and a tan bar is all the suit can ever be at that size.

## The bank

Two sources, loaded together and merged by `store.js`:

| | words | sentences |
|---|---|---|
| `seed.js`, as supplied | 130 | 100 |
| `vocab.js`, generated for this app | 985 | 1383 |
| **total** | **1115** | **1483** |

### The second word list

The first 534 words were the commonest a learner needs, by judgement. The
second list was checked against a count: the 2,000 commonest word forms in
Spanish film and television subtitles, from the OpenSubtitles frequency list.
Against the bank's own form index, about 820 of those 2,000 were covered.
The rest were read one by one and reduced to the words behind them: the plural
and the participle go back to a word the bank already teaches, the names and
the swearing and the police-drama vocabulary are left out, and what remained,
plus the everyday words a subtitle count under-represents (the fridge, the
bus stop, the chemist's), became batches 11 to 20 in `tools/bank/`:

| batch | what | words |
|---|---|---|
| 11 | small words: connectors, adverbs, pronouns, where things are | 55 |
| 12 | everyday verbs, including the daily routine ones that take se | 94 |
| 13 | people, the body, and being ill | 48 |
| 14 | food, drink and eating out | 46 |
| 15 | home, town and getting around | 61 |
| 16 | the rest of the numbers, months, seasons, time | 46 |
| 17 | phones, work and money | 29 |
| 18 | describing people and things, and feelings | 54 |
| 19 | weather, outdoors, sport, clothes | 45 |
| 20 | everyday expressions, as phrases | 93 |

Where Spain and Latin America differ, the bank teaches Spain's word and
accepts the other as a right answer: coche (carro), móvil (celular), ordenador
(computadora), zumo (jugo), camarero (mesero), farmacia (droguería), alquiler
(arriendo), conducir (manejar), ¿me pone…? (¿me regala…?). Each such word says
so in its note. The bank started out Colombian, so the swap was made in place:
a word keeps its id, and with it its progress, and only the Spanish shown
changes. seed.js stays as it was given; its corrections are rows in
`tools/bank/21-seed-fixes.jsonl`, which the build applies as vocab.js loads.

Words that only make sense in Latin America, mostly Colombian (plata for
money, chévere, parce, ¿qué más?, ahorita, ¡pilas!), stay in the bank,
labelled as regional, and sit at the very end of the teaching order, after
everything a level asks for.

The commonest of them are not at the end of the teaching order. tomar,
llamar, conocer, nombre and vida are in the top two hundred of any count, so
they sit just after the first verbs; the greetings sit with the first
greetings; the numbers to a million sit with the first numbers. The rest come
after everything that was already there, topic by topic.

Three words could not be added, because with the accents folded away they are
words the bank already has: papa (potato) is papá, té (tea) is te, and sí
(yes) is si. A card cannot tell them apart from the typed answer, so they are
covered in notes and phrases instead.

The ladder in `phrases.js` grew from 98 items to 160 with the same list: an
ordinary day, from getting up through ordering, getting about and being ill to
small talk.

`seed.js` is untouched and stays that way. `vocab.js` holds the rest: the
common words the seed did not reach, each with an example sentence, plus
sentences for the 30 seeded words that arrived without one. **Every word in
the bank now has at least one sentence**, so nothing falls back out of cloze
for want of one, and the "Cloze, no sentence" filter is empty.

Every generated word carries its own `topic`, so `topics.js` only has to file
the seed. A word added through the Manage screen carries one too.

### Where the later words and sentences came from

The first 261 generated words were written by hand. The rest came through
`tools/tatoeba/`, which pulls example sentences from
[Tatoeba](https://tatoeba.org) (CC-BY 2.0 FR) and word meanings and genders
from [Wiktionary](https://en.wiktionary.org) (CC-BY-SA, via kaikki.org).
Attribution is in the app under the menu as well as here, because both
licences ask for it.

The importers propose; a person decides. That is not a formality. Ranking
Tatoeba tokens by frequency and looking each up in Wiktionary first produced
`es` glossed "plural of e", `tenia` as "tapeworm" and `la` as a musical note.
And no filter can settle a noun-verb homograph: *vino* is wine and he came,
*suelo* is the floor and I usually. Of 143 curated words, 16 came back with an
example using the wrong sense and were rewritten by hand. Expect about one in
ten, and read every line.

Tatoeba's Spanish also leans towards Spain — *coche* outnumbers *carro* six to
one, vosotros forms outnumber *ustedes* two to one — so the importer drops
vosotros and a list of peninsular words rather than importing them. That
filter dates from when the bank was Colombian and is now the wrong way round;
the importer has not been run since. Its English is mildly American; the handful of instances are normalised to British
spelling on the way in. `tools/tatoeba/README.md` has the counts.

### What the checks can and cannot tell you

`tools/bank/build.mjs` refuses to write a bank that is structurally wrong: an
id or a word used twice, a missing field, an unknown topic, a sentence with no
braced form or no English. One check is worth calling out — a generated word
is rejected if it *folds* to the same string as a seeded one, because accents
and punctuation are stripped before an answer is compared, which makes `¿qué?`
and `que` the same card and only one of them answerable. Three words were
caught by that and turned into extra sentences on the words that already
existed, which is where the difference between them actually shows.

None of that can tell you whether a translation is right. The Spanish has been
written with care, teaches Spain's Spanish first, and has **not** been read by a native
speaker. Treat a surprising word or a stilted sentence as a bug worth fixing
rather than as gospel; `vocab.js` is as hand-editable as `seed.js`.

Adding more is a `.jsonl` batch and a rebuild: see `tools/bank/README.md`.
That build step is for authoring the data, not for running the app, which
still has none.

## Topics

Every word is filed under a context: food and drink, out and about, where
things are, at home, paying and shopping, small talk, asking questions, days
and time, describing things, everyday verbs, little words, people and family,
body and health, numbers and amounts, travel and transport, work and study,
weather and nature, feelings. Eighteen of them, each with between five and
sixty-odd words.
They live at the foot of the Course tab, folded, under **Words by topic**:
one line each with how many of its words you have met and a button that runs
a round drawn from that topic alone. Nothing else changes: same levels, same
bands, same selection weighting, smaller pool. Topics used to be a tab of its
own, 4,800 pixels of bars and word tables, and it overlapped with the Course,
which also groups words by situation and does more with them. A topic round
is a warm-up before a unit or a trip, not somewhere to go.

The filing is kept out of `seed.js` deliberately. That file is the supplied
bank, verbatim, and a word's topic is a judgement rather than a fact about the
word, so it lives where it can be argued with separately. `tests/test-data.mjs`
fails if a word is filed twice or not at all, which is what stops a word added
to the bank from quietly vanishing off this screen.

There is still no Sport topic, and no clothes, animals or technology, because
the first tranche of generated words went to the commonest vocabulary rather
than to filling categories. Topics are built from what is in the bank rather
than from a list of subjects that ought to exist; the next tranche adds the
words and the topics together.

## Verb endings

The Lessons screen carries the ending tables: three families, six tenses
(present, preterite, imperfect, future, conditional, present subjunctive),
six persons, vosotros among them: Spain's you-plural for friends (habláis,
coméis, vivís), beside ustedes, which is polite in Spain and the only
you-plural in Latin America. Vosotros is unstressed like nosotros, so a stem
does not change in the present (pensáis, volvéis) and an -ir verb narrows in
the subjunctive (sintáis); its commands are the infinitive with d for r
(hablad, id, oíd). There is a note on vos. In the pattern sentences "you
all" takes either: Vais a la playa, or Van a la playa. Each tense opens to a table built against real
verbs rather than shown as bare endings, with the stem greyed and the ending
in colour, because `-o -as -a` is hard to hold on to and `hablo hablas habla`
is not. Eighteen irregular verbs are written out in full underneath.

Those tables are also the drill. "Practise this table" turns a tense into
cards: the verb and the person are the prompt, the answer is read straight out
of `verbs.js`. A drill can only ask what the lesson already teaches, so a form
cannot be right in one place and wrong in the other, and a wrong form is wrong
in exactly one editable spot.

Every other verb in the bank is conjugated by rule, and the rules know the
patterns that make a verb look irregular without being so: stem changes
(pienso, vuelvo, juego, and sintió, durmamos in -ir verbs), an odd yo form
and the subjunctive built on it (conozco, conozca; sigo, siga), the spelling
that keeps a sound (busqué, llegué, empecé, cojo), the y between vowels
(leyó, cayeron), the stressed í of confío, and a handful of forms listed
outright (vi, oyes, río). Reflexive verbs conjugate without their se. These
forms feed tap a word and decide when a sentence is within reach; the drills
still only ask the verbs written out in full. `tests/test-verbs.mjs` checks a
table of forms by hand and sweeps every verb in the bank.

**A drill does not move any word's level.** A word's level means how well that
word is known; diluting it with endings drilled off a table would make it mean
nothing, so drills report a score and touch no progress at all.

## Pronunciation

Spanish spelling is near enough deterministic, so `pronounce.js` works the
sound out rather than storing it: there is no pronunciation data to keep in
step with the bank, and a word typed in this morning gets the same treatment
as a seeded one. It syllabifies, finds the stress, and returns a plain English
respelling with the stressed syllable in capitals — `habitación` to
`ah-bee-tah-SYOHN`, `jueves` to `HWEH-behs`. IPA would be more precise and
less use.

It only shows up where the spelling would mislead an English reader. `MEH-sah`
under mesa is noise; `HWEH-behs` under jueves is the point. The Lessons screen
has the rules behind it, each with examples from the bank.

It is a respeller, not a phonetician: the rr is written `rr` and left to the
note, the soft Spanish d between vowels is not marked, and regional habits
(the coastal aspirated s, the Southern Cone ll) are out of scope. Spain's
sounds throughout: c before e or i, and z, are a th, and the lesson says that
Latin America, the Canaries and much of Andalusia say an s there instead.

## What you meet, and when

A bank of 534 words is not something to be handed all at once, and it is not
much use in alphabetical order either. Two rules decide what comes next, and
between them they are the whole of the progression:

**Commonest first.** `order.js` is a single array listing every word in the
order it is taught, grouped so it reads as a curriculum rather than a ranking:
the first words, getting through a conversation, asking, the verbs you will
reach for hourly, and so on down to the set phrases. New words are taken
strictly in that order, so the first five you ever meet are *ser, estar,
tener, hacer, ir* rather than five drawn out of a hat. It is judgement, not a
corpus count, and re-ordering it is a cut and paste. A test fails if the bank
holds a word the list does not place.

**Only as many as you can carry.** A word counts as *settling* until it is out
of the recognition band, which is to say until you can produce it rather than
merely recognise it. While twenty words are still settling, no new one is
introduced at all. Below that, a round takes on up to five.

That is enough to give a sensible shape without a schedule or a calendar
anywhere near it:

| round | cards | new |
|---|---|---|
| 1 | 5 | 5 |
| 2 | 10 | 5 |
| 3 onwards | 15 | 5, then fewer as the load builds |
| once twenty are settling | 15 | 0, until some come good |

The first round is five words, not fifteen you have never seen. Nothing tops a
short round back up out of the unseen pile, which is the point.

It also paces itself to how you are actually doing, because settling is what
frees a slot. Simulated over sixty rounds:

| getting right | new words met | per round |
|---|---|---|
| 90% | 107 | 1.8 |
| 70% | 68 | 1.1 |
| 50% | 39 | 0.7 |

Struggling slows the intake without ever stopping it for good; doing well
speeds it up. Both numbers are checked in `tests/test-order.mjs` rather than
asserted here and hoped for.

Two constants in `engine.js` tune it: `MAX_NEW_PER_ROUND` (5) and
`LEARNING_CAP` (20). Raise the cap for a faster, more crowded ride.

**A pick counts its own.** With nothing picked, settling is counted across
the whole bank. A topic or a Levels step is counted on its own words: the
same cap and the same five a round, but against what is settling inside the
pick. Counted across the bank, a learner with eighteen words settling
elsewhere got two new verbs a round from Twenty everyday verbs and the same
eight verbs every time; now the step brings in five until all twenty are met.

**Learnt words leave the rounds.** At level 10, the top of the sentence
stage, a word has been got right from Spanish, into Spanish and in a
sentence more than once, and asking it again is time not spent on what
still needs work. From level 8 on the way there it comes up half as often,
enough to climb without crowding out words that need the work. At 10 it
stops being drawn, except as a check
once it has gone three weeks unseen, at most two checks a round, the longest
unseen first. A check got wrong drops it a level and it is back in the
rounds. A word still being missed never retires. A Levels words step puts
the words still short of its target (level 5) first, and fills the rest of
the round with its words already there, drawn the ordinary way (seen least
lately and lowest first, retiring at 10 with the usual checks). So the
effort goes where the step needs it, and a step you have finished, or a
level you have passed, still runs as a refresher to keep it from fading.
Only when every word in it is fully learnt and seen lately is there nothing
to do. A passed level's Practise buttons stay open for exactly this. The
level tests are separate and still ask whatever they ask. The Practice
screen says how many words are out. The numbers are `RETIRE_LEVEL` (10), `SPARING_LEVEL` (8), `SPARING_FACTOR` (0.5),
`RETIRE_CHECK_DAYS` (21) and `RETIRE_CHECKS_PER_ROUND` (2) in `engine.js`;
nothing about it is stored, so there is nothing to migrate.

**Numbers are not new words.** The number words (cero to millón) are never
brought in as new words in an ordinary round, a Levels words step or Today,
because teaching order put them early and they arrived fourteen in a row.
They are learnt in the numbers drill instead (below, under Levels). Picking
the Numbers topic, or Numbers and days under the kind of word, still brings
them in, and a number word already met comes back like any other.

The Practice screen says where you are and what is about to happen — how many
words are met, how many are settling, and how many new ones this round will
bring, or why it will bring none.

## Meeting a word before being tested on it

A word you have never seen cannot be tested, only guessed at, so the first
time it comes up it is **shown** rather than asked: the word, what it means,
how to say it where that is not obvious, its note, and an example sentence
with the word still in place rather than blanked out. One button, Got it.
Testing starts the next time it comes round.

An introduction is not an answer. It marks the word met, so it is not
introduced twice, and touches nothing else: no level, no streak, no right or
wrong count, and it stays out of the round's accuracy. A round made entirely
of introductions reports how many words were met and says plainly that
nothing was tested.

How many new words a round may take on is the progression rule above; whether
they are shown first or tested straight away is this toggle in the menu.
Turning it off does not change the pacing, only what the card looks like.

### Chunks

Nobody says *hambre* on its own; they say *tengo hambre*. A word learnt alone
has to be assembled into speech on the spot, which is slow and is where it
goes missing, so the commonest words (every one of the first three hundred
taught, set phrases aside) carry the short phrase they usually live in, in
`chunks.js`. The teaching card leads with it, under the meaning, and every
verdict on that word shows it again with its sound. Each chunk braces the
form of its word, and `tests/test-chunks.mjs` checks the braced form really
is one and that every other word in the phrase is in the bank, so all of it
can be tapped.

### Memory hooks

When a word is missed, the verdict offers to write a memory hook: a
sound-alike in English and a daft picture joining it to the meaning
(*cobija*, blanket: a cob of corn wrapped in a blanket). The keyword method
is one of the better-evidenced tricks there is for stubborn vocabulary, and
your own picture works better than a supplied one. Once written, the hook
shows on every verdict and teaching card for that word until you clear it.
Hooks are kept in the saved state under `hooks`, sync like everything else,
and an emptied hook keeps its row so the deletion reaches the other device.

## Levels

The Levels tab is the path from A1 to B2 as steps, so it is clear what to
learn next and nothing gets ahead of itself. Each level is a short list of
steps, each with a target the app measures on what it already keeps, a bar,
and a **Practise** button that starts exactly the round the step is measured
on. A1 and A2 end in a test, and passing it opens the next level; B1 opens
B2 when every step is done. A locked level is still shown, so you can see
what is coming. Only the path is locked: everything else in the app stays
open, as extra practice.

The levels are in `levels.js`. What a step can ask for:

- **words**: a slice of the bank in teaching order (A1 the first 300, A2 to
  600, B1 to 1,000, B2 the rest), or a listed set (A1's twenty everyday
  verbs: trabajar, estudiar, escribir, leer and the rest, which sit just past
  300; the months, the date and the weekend come straight after the days of
  the week, inside A1, where they used to sit around word 850 in B1), most
  of it at level 5 or above, which means asked for in Spanish and
  got right after the recognition stages. Practise runs a words round on just
  those words.
- **numbers**: 27 of your last 30 answers right in the numbers drill
  (`numbers.js`), A1's step after the words. Each round is fifteen different
  random numbers, mostly up to a hundred, with some hundreds, years and
  thousands, asked three ways round: 47 shown, to be written *cuarenta y
  siete*; *cuarenta y siete* shown, to be written 47; and, where the device
  can speak, *cuarenta y siete* read aloud, to be typed as 47. Only numbers
  up to 999 are asked in words: at A1 a price or an age has to come out, but
  a year or a thousand only has to be understood, so those are always read
  or heard and typed as digits. In words,
  accents do not count, a letter out of the right number is almost, and a
  different number spelt correctly (*cuarenta y seis*) is wrong. The feminine
  forms (*doscientas*, *veintiuna*) are right too. No word's level moves; the
  record is `state.drills.numbers`, which syncs like the verb records, so a
  save from before it needs nothing done to it. The words steps leave the
  number words out of their slices, so "Your first 150 words" is the first
  150 that are not numbers.
- **verbs**: 27 of your last 30 Verb endings answers right in a tense, for
  regular verbs, irregular ones, or both, **on that level's own verbs**. A
  verb belongs to the first level whose words include it: 58 verbs at A1, 81
  by A2, 149 by B1. Practise sets the tense and the kind and narrows the drill
  to those verbs (shown as "A1 verbs", cleared with Whole bank), so an A1 step
  never asks a B1 verb. Answers are kept in `state.drills` as the last thirty
  outcomes, once per tense and kind and once per level the verb counts
  towards (an A1 verb for A1 and every level above; a B1 verb only for B1 and
  B2), so a hard verb missed in free practice does not hold an A1 step back.
  First tries only, not second looks, not grammar questions. They sync, the
  later answer winning per key, and a save from before them loads with none.
- **grammar**: 80% of a Lessons topic's questions right the last time they
  came up. Practise runs that topic.
- **write**: a number of Write it sentences at a level got right at least
  twice. Practise runs Write it at that level, into Spanish.
- **course**: Course units with every step finished. Practise opens the
  first one not done.

What sits where follows the Instituto Cervantes curriculum that the DELE
exams are set against, as far as the app teaches it. **A1**: the present
(regular and irregular), the present progressive (estoy hablando), ir a,
ser and estar, gender, tener, hay and está, al and del. **A2**: the preterite
and the imperfect and when to use which, the present perfect (he hablado,
used constantly in Spain), affirmative commands, reflexive verbs, gustar, por
and para. **B1**: the future, the conditional and the present subjunctive.

The top of the tab says which level you are on, how many steps are done, and
fills its bar with progress inside steps as well, so 79 of 135 words counts
for something before the step is finished. B1 and B2 carry a note that past
B1 the app is the smaller part: those are conversation levels, and speaking
with people is what gets you there. `tests/test-levels.mjs` checks the
locking, each kind of Practise, the verb record, its merge and an old save.
`tests/test-numbers.mjs` checks the spelling and grading of numbers, the
drill and its step, that number words stay out of ordinary rounds, that a
step gets its own allowance, and an old save.

### The level tests

The last line of A1 and of A2 is its test: fifteen questions, five each of
writing, listening and speaking, drawn afresh each time, so taking it again
is a different test. 70% passes, which is 11 of 15, and opens the next level.

- **Writing**: a Write it sentence of the level's own write step (Basic for
  A1, Medium for A2), from English into Spanish, marked as Write it marks it:
  a subject left in is fine, and so are the listed alternatives.
- **Listening**: a bank sentence of three to nine words made only of words
  this level and the ones before teach, with at least one of this level's
  own, read aloud, with Listen and Slower to hear it again. Type what you
  hear, as in the Listening mode.
- **Speaking**: an example from the course frames of the level's units (u1
  and u2 for A1, u3 to u6 for A2), given in English. Press Speak and say it;
  the box shows what the microphone heard and only the microphone fills it,
  so it is speaking and not typing. Say it again as often as you need. One
  letter out is let through, because the recogniser did the spelling, and
  digits are read as the number words they stand for (a las 8 is a las ocho).

Accents and capitals never count, as everywhere else. I don't know moves on
and counts as wrong. Stop asks twice, and a stopped test records nothing.
Answers in a test move nothing, no word's level and no Write it level; the
result is all that is kept.

The test opens at 75% of the level's steps, 12 of A1's 15 and 9 of A2's 12,
so it checks the level rather than standing in for it. Before that it is
there as **Test out**, for someone who already has the level: the same test
and the same pass mark, with a note saying what it is for. Passing early
opens the next level and leaves the steps where they were, to come back to;
the level shows as passed rather than done until they are finished.

Where the browser cannot read aloud, the listening is left out and the test
is ten questions, seven to pass. Where it cannot hear, or the microphone is
blocked, speaking becomes say it out loud and type what you said, and the
test says so.

Results are kept in `state.levelTests`, per level: tries, the best score,
whether it is passed, when it was first passed, and whether that was early.
A pass stays a pass: a worse go later changes the count of tries and nothing
else. Between devices, a pass on either is a pass, the first pass and the best
score are kept, and a save from before the tests loads with none.
`tests/test-level-test.mjs` sits whole tests, passing, failing, testing out,
stopping, and without a microphone or a voice.

## Today's session

The first button on the start screen runs the day's work in one go: a
words round (what is due and a few new words), six grammar questions
leaning on your weak spots, then a sentences round, or listening if no
sentences are in reach yet. Each step is an ordinary round of its kind and
moves exactly what that round would; the session only chooses and orders
them, ignoring whatever topic or filter is picked for free practice. A second
look at your mistakes between steps keeps your place. Finishing the last step
marks the day done and counts towards a streak of days running; going again
the same day is extra practice and does not count twice. Start a round is
still there underneath for anything else.

## Write it

Write it now holds what was the Sentences mode too. **Type it out** is Write
it as below; **Tap the words** is the old Sentences round, the words given as
tiles to put in order, then typed once you have it. Typing is the default,
the choice is remembered, and the two keep their own progress books as
before. A save that had Sentences picked opens on Write it, Tap the words.

A practice mode for typing whole sentences from English, at a level you
pick: Basic (present tense, short questions and answers), Medium (plans, the
past, have to, comparisons, two clauses) or Hard (past stories, the
subjunctive, would and could, if), or all three mixed. Forty sentences each,
in `writing.js`, every one with a context line saying where you are and who
you are talking to, which settles tú or usted.

It is always typed, never tiles: pulling every word out of memory and
putting it in order is what turns a word you recognise into one you can use.
Nothing is locked; instead, any word in the answer you have not met yet is
shown before you start, as its dictionary form so the sentence still has to
be built, along with a gloss for anything beyond the bank.

Marking is fair to a whole sentence. Every alternative the item lists is
right, the subject pronoun may come or go (Hablo inglés, Yo hablo inglés),
accents, capitals and punctuation do not count, a near miss is amber with
another go, and a miss shows the answer word by word against what you typed.
Also right remembers what you typed as right for that sentence. Each
sentence has its own row in `state.writing` with the same levels as
everything else, so the ones you get wrong come back sooner.

`tests/test-writing.mjs` checks every item and that every word of every
answer is in the bank or glossed, the marking, a round and its levels, and a
save from before Write it loading with its progress intact.

**Patterned sentences.** `variations.js` adds 380 more to Write it: 25
everyday and travel patterns (go to the beach, wait for the bus, ask for the
bill, look for a cheap hotel), each asked with every person and with the
times that suit it. Present is Basic; the past, going to and have to are
Medium; used to is Hard. Who it is and when is what changes the ending, so
these drill verb endings inside a sentence you would say. The Spanish verb
comes off the tables in `verbs.js`, only where they vouch for the form; the
English verb is given with the pattern (go, goes, went). "You" accepts the
usted form too, and a time phrase may come first or last.

**Mixed is the default**, second in the row after Your words, and it no
longer means forty Basic sentences first: Basic and Medium take turns, Hard
joins a little behind, and hand-written and patterned take turns within each
level. A save that already had a level picked keeps it. Five rounds of Mixed
clicked through gave 48 different sentences in 50.

**Rounds of sentences are varied.** Write it and Tap the words pick with
`pickSentenceRound`, not the word picker. A sentence got right rests for
twelve hours (`SENTENCE_REST_HOURS`), since asked again straight away it is
remembered word for word rather than produced; one got wrong can come
straight back. No two sentences in a round share a content word (a noun,
verb, adjective or adverb), the same words under two ids never share a
round, and new sentences using a word you are learning right now come first.
Rounds are full from the start: ten for Write it. Simulated over six rounds
in one sitting, repeats went from 20 cards in 44 to 4 in 60, and the old
run of "Tengo que ir", "Tenemos que ir", "¿Puedo ir?" is gone.

**Your words** is the first level, and the one that does not run out. It
offers every sentence in the bank, 1,643 of them, once you have met the words
for it, or all but one, which Might help then shows: about 250 after fifty
words, 450 after a hundred, 720 after two hundred. They are the same
sentences as Sentences mode, but always typed from the start and kept in the
Write it book. The hand-written levels are better sentences, each with a
situation; there are a hundred and twenty of them.

**Hide hints** on the card turns Might help off on every Write it card, and
**Show hints** brings it back (`settings.writeHints`). Might help only offers
a phrase when the whole phrase is in the sentence: it used to suggest
*¿me regala?* for "Me llamo Sam" because of the *me*.

## The course

The Course tab holds ten units built round real situations. The first five
are the basics: meeting people, food and drink, getting around, shopping and
paying, your day and plans. Six to ten lean towards everyday conversation and
travel: your weekend (the Monday-morning chat, and the first use of the past
tense), somewhere to stay, between cities by coach, feeling unwell at the
chemist's, and likes and family. They are set in Spain: a hostel in Madrid, a
hotel in Seville, the coach to Barcelona. Every conversation is at least 95%
words the bank already has, names aside.
Each runs the four kinds of practice the research on language learning keeps
coming back to:

1. **Learn.** The unit's words, five sentence frames (*¿Me pone ___?*,
   *¿Dónde está ___?*) with examples, and one grammar lesson. Practise the
   words runs ordinary rounds of just that unit's words, so levels move as
   they always do, and the round ends with a button back to the unit.
2. **Read and listen.** A short conversation, at least 95% words the bank
   knows, with every line playable at normal or half speed, Play it all, and
   the English hidden until asked for.
3. **Make it yours.** Four prompts to write true sentences about your own
   life with the frames. Check says whether the frame was used, and shows
   model answers either way. What you write is kept.
4. **Say it.** Shadow the conversation, record yourself if the browser
   allows it, then talk about the topic three times against a clock of 60,
   45 and 30 seconds. Stopping early does not count; letting the clock run
   out does.

### Having the conversation

At the foot of each unit's Read and listen step, **Have the conversation**
runs the unit's dialogue with you as Sam. The other person's lines are
spoken and, on **Read and hear**, shown; on **Hear only** they stay hidden
until you tap Show it or answer. For each of Sam's lines you get its English
and answer in Spanish, typed or with the microphone, marked like Write it.
It is practice, like a drill: nothing levels up or down, misses can be gone
over, and Also right remembers your way of saying it for next time.

Nothing is locked. The list suggests the first unit not finished, and so
does the end of Today's session. Per unit, the saved state keeps when the
conversation was read, when the retelling was done, and each written answer
with its time, under `units`; the merge keeps the later of each date and each
answer by its own time.

## How the mastery engine works

Levels run 1 upwards. Correct moves a word up one, wrong moves it down one,
floored at 1, so a word never drops to zero. Levels may climb past 10
internally, which is what makes a well-known word keep getting rarer.

| Band | Levels | What you see | What you type |
|---|---|---|---|
| Recognition | 1 to 3 | the Spanish word | the English |
| Production | 4 to 7 | the English | the Spanish |
| Cloze | 8 and up | a sentence with the target blanked | the missing word |

Leaving a band takes two right answers in a row, at L3 into L4 and at L7 into
L8, so one lucky guess cannot promote a word into a harder format. The card
says when you are one away.

A word at cloze level with no sentence falls back to production and says so on
the card. The Manage screen has a "Cloze, no sentence" filter listing exactly
those words, and the Add-a-sentence picker puts them at the top. Every word in
the bank now has a sentence, so that filter comes up empty and the fallback
should never fire; it stays because a word you add yourself will need one.

### Selection

Each word gets a weight, and a round is drawn from those weights without
replacement:

```
weight = (11 - min(level, 10)) + 5 * min(1, hoursSinceLastSeen / 168)
floored at 0.5
```

The two parts are deliberately unequal. Level is worth up to 10 and recency up
to 5, so a word you keep getting wrong stays ahead of a mastered word however
long that one has been sitting; recency orders words within a level and pulls
old ones back into view, rather than overturning level altogether. A week is
the point at which the recency part is fully paid, which suits a trainer
picked up most days without punishing a few days off. The floor keeps even a
mastered word seen five minutes ago in the draw, so rounds do not collapse
onto the same dozen words. A word never seen counts as maximally overdue.

Words still being learnt, below level 4, get first call on half of a round's
review places (`LEARNING_SHARE`); the other half is drawn by weight from
everything. By weight alone a round a month in was mostly settled words, the
ones on the way up crept, and since they are what holds the new-word
allowance shut, new words all but stopped. Simulated at two rounds a day and
75% right, sixty days went from about 110 words you can produce to about 190.
The cost is that settled words climb to the cloze band more slowly, which
matters less now that Sentences, Write it and Listen do that job.

There are no fixed due dates in v1, as the brief asks.

### Answer checking

Case-insensitive and accent-insensitive, so `habitacion` passes for
`habitación` and `bano` for `baño`; `¿` and `¡` are ignored. The correctly
accented form is always what gets shown back on reveal, so the accents are
still being learned. Whitespace is trimmed, any listed answer is accepted, and
a leading `el/la/un/una` is optional in either direction.

Typo tolerance (Levenshtein distance 1) is **off** by default, behind the
toggle in the menu. When it is on and it is what let an answer through, the
card says so rather than quietly accepting a misspelling.

#### Almost

Three verdicts, not two. Typing `a glass of water` when the answer is
`glass of water` is not right, but calling it wrong is a lie about how close
it was, so it comes back amber:

| What was typed | Verdict | Why |
|---|---|---|
| `glass of water` | Correct | |
| `mesa` for `la mesa` | Correct | Spanish article, free in either direction |
| `a glass of water` | Almost | an article the answer does not have |
| `walk` for `to walk` | Almost | the infinitive apart |
| `huger` for `hunger` | Almost | a letter out |
| `hunegr` for `hunger` | Almost | two letters swapped counts as one slip |
| `kitchen` for `bathroom` | Wrong | a different word |

The card shows the answer's own words with the correction over the top: what
was added struck through, what was left out underlined, and a misspelt word
carrying a mark on the letters to look at. Marked three ways rather than by
colour alone, because colour alone tells a colour-blind reader nothing.

An amber answer **holds** the word: no level up, no level down, and the
streak stands rather than breaking. "Type it again" reopens the box for
another go, and a second go can only improve the card — get it right and it
counts as a correct answer for that card, get it wrong again and it is still
amber. So a near miss costs nothing but the retype, which is the point: the
learner sees what was off and types the right thing before moving on.

The English articles are flagged rather than waved through because they are
not nothing: `a glass of water` is `un vaso de agua` and `glass of water` is
not. The Spanish ones stay free, because the bank is not consistent about
them and the article is not the form being tested.

Amber is where a single-letter slip lands when typo tolerance is off, which
is what makes that toggle worth having: off no longer means harsh, it means
make me retype it.

Distance is Damerau rather than plain Levenshtein, so a swapped pair of
letters costs one edit instead of two. Typing `hunegr` is one slip of the
fingers and is judged as one; plain Levenshtein calls it two and drops it over
the threshold into Wrong.

#### The accent keys

A row of á é í ó ú ü ñ ¿ ¡ sits over the answer box on any card that wants
Spanish back: production, cloze, translate and the verb drills. Recognition
wants English, so it does not get them. They type wherever the cursor is, and
pressing one does not take the focus off the box, so a phone keyboard stays
open between letters.

They are there for the habit, not the mark: grading folds accents away, so
"manana" still passes for "mañana", and the answer is always shown back with
its accents.

#### Overrides, and re-grading a card

A wrong answer offers two different claims, kept apart on purpose.
**Just a slip** is for knowing it and typing it wrong: it counts as an
almost, so the level holds rather than dropping, nothing is remembered, and
Type it again is offered to fix it in. It earns no level either, so a slip
neither costs a word nor carries it up. **Also right** is for an answer that
is genuinely correct: it counts as right and is accepted for that word from
then on. Because that changes what passes for good, it is the small
underlined link by Next, not a button that is easy to tap out of habit.
Also right appears on anything short of a clean pass, Just a slip only on a
wrong one (an almost already holds the level). Grading always works
from a snapshot of the word's progress taken when the card was drawn, so
overriding, or fixing a near miss, lands on exactly the progress that answer
would have produced first time — no doubled counts, and a streak the card
broke comes back intact rather than restarting.

## Signing in with Google

Progress lives in the browser on each device, and on an iPhone a home-screen
app's storage goes with the app: delete the icon and the progress is gone.
That happened once. Signing in with Google is the fix: a copy of the progress
is kept in the learner's own Google Drive, in the hidden app folder that only
this app can see, and any device that signs in gets it back.

`gdrive.js` does it with no server. Signing in visits Google and comes back
with a token that lasts an hour; after that the app renews it with a quick
trip through Google that asks nothing, only on launch or on coming back to the
app, and never in the middle of a round. If Google ever wants a tap, the menu
says Sign in again rather than trying in a loop.

What stops progress being lost again:

- **The merge only adds.** A fresh install signing in pulls everything down;
  it never pushes its empty state over the top. If a result were ever smaller
  than what is in Drive, the sync stops instead of writing it.
- **Yesterday's copy.** The first write of each day keeps the previous copy as
  `idioma-progress-previous.json` in the same hidden folder.
- **The state before a sync** is kept on the device under
  `idioma.state.v1.before-sync`.
- **Reset** writes the reset over Drive, since a merge would bring it all
  back. Done offline or with the sign-in run out, it is owed and written at the
  next sync.
- **A weekly nudge** when there are ten or more words learned and nothing
  backing them up: not signed in, not synced, and no export that week.
- **Persistent storage** is requested from the browser, so the progress is
  not the first thing cleared when space runs short. Chrome mostly agrees;
  Safari promises nothing.

### Setting it up, once

The feature stays hidden until `GOOGLE_CLIENT_ID` near the top of `gdrive.js`
is filled in. Getting one, in [Google Cloud Console](https://console.cloud.google.com/):

1. Create a project, called Idioma or anything else.
2. **APIs and services, Library**: find **Google Drive API** and enable it.
3. **Google Auth Platform** (the OAuth consent screen): app name Idioma, your
   email as the support address, audience **External**. Leave it in
   **Testing** and add your own Gmail address as a test user. Under data
   access, add the scope `.../auth/drive.appdata`.
4. **Clients, Create client**, type **Web application**:
   - Authorised JavaScript origins: `https://sethjjarrett-cell.github.io`
   - Authorised redirect URIs: `https://sethjjarrett-cell.github.io/idioma/`
     exactly, with the slash at the end.
5. Copy the client ID, which ends in `.apps.googleusercontent.com`, into
   `GOOGLE_CLIENT_ID`. It is not a secret; it is in every page that uses it.

Because the app stays in Testing, Google shows a "Google hasn't verified this
app" screen at the first sign-in. That is expected for an app only you use:
choose Continue.

## Syncing a phone and a laptop

Optional, off until you set it up, and the app is unchanged if you never do.
There is no account: one JSON blob under one secret code.

It costs so little because the shape was already there. The whole of a
learner's progress is a single serialisable object with a timestamp, because
Export needed that anyway, so syncing is *put the blob somewhere both devices
can reach, and merge on the way in*. No schema, no migration, no login. The
server is forty lines and two routes.

Set-up is one command; see `tools/sync/README.md`. Then paste the URL and the
code into the `⋯` menu on both devices. Syncing happens on load, at the end of
every round, and on the button.

### How two devices agree

localStorage stays the primary store. Sync is something that happens to it
afterwards, and the merge lives in `sync.js`:

| | |
|---|---|
| A word's progress | whichever device **touched it last** wins |
| Words you added | union; on the same id, the younger save wins |
| Settings | the younger save wins |
| Rounds done | the higher of the two, never the sum |

"Touched last" rather than "further along" is the important one. Taking the
higher level would quietly undo every wrong answer, because a level that went
down went down for a reason. And a disable counts as a touch, which is why a
progress row carries `changedAt` as well as `lastSeen`: without it, disabling
a word on the laptop would be switched back on by a phone that had merely
practised it more recently.

Merging is safe to repeat. Merging the same pair twice, or a state with
itself, changes nothing, which is what lets it run on every page load without
keeping any history.

The merge is the only part of this that can lose someone's work, so it is a
pure function of two states and `tests/test-sync.mjs` puts 28 assertions
through it. `tests/test-ui6.mjs` then runs two browsers against a real server
and checks the paths that matter more than the happy one: a level that went
down staying down, a word added on one device arriving on the other, two
devices writing at the same moment, the server unreachable, the server
returning 500, and turning it off again.

### What can go wrong, and what happens

Nothing here is allowed to block a card. Offline, endpoint down, wrong code,
private browsing with no storage: each one leaves the app working exactly as
it does with no sync at all, and says what happened in the menu. A clash with
another device returns the newer version so the client can merge it and retry,
once.

The code is 110 bits from `crypto.getRandomValues` and it *is* the
authorisation: it names an unguessable box rather than unlocking a named
account. So **anyone you give the code to has your progress**, and the app
says so where you set it up. Nothing personal is in the blob: no name, no
email, just which Spanish words you know.

### Getting it onto the second device

Typing twenty-two characters of base32 into a phone keyboard is the step where
setting this up stops being worth the trouble, so the configured device makes
a link instead. **Copy pairing link** puts the endpoint and the code in the
fragment of a URL, after the `#`; you send it to yourself and open it on the
other device, which fills both boxes in, clears the fragment out of the
address bar and history, and syncs.

The fragment is the right place for it. Browsers never send what follows a `#`
to the server, so the code stays out of the host's logs in a way it would not
if it rode in the path or the query. The link is refused unless the endpoint
is `https`, or a loopback address where nothing leaves the machine. A link
mangled in transit is refused outright rather than half read, because a device
pointed at half an endpoint is worse than one pointed at none.

The link is the code, so it is a password: send it to yourself, not to a group
chat, and do not put it anywhere public.

Google sign-in would not make this simpler. It needs everything here plus a
Google Cloud project, a consent screen, a client ID and an authorised origin,
and the server still has to exist; what it buys is not having to move a link
once per device.

## Progress and backups

Everything lives in `localStorage` under one key, `idioma.state.v1`, written
on a short debounce and again on unload, so a reload never loses anything.

**Export backup** writes the whole state as formatted JSON. **Import backup**
replaces it, validating first and refusing a bad file with a readable reason,
because the point of the file is that it can be hand-edited and a hand-edited
file is a file that can be wrong. If the stored state is ever unreadable it is
moved aside to `idioma.state.v1.broken` rather than thrown away, and the app
says so.

Words and sentences you add are kept separately from the seed rather than
copied over it, so a later edit to `seed.js` still shows through and the
backup stays small. Progress rows are only created for words you have actually
answered.

## Extending the bank

Adding words is a first-class action, on the Manage screen. Add a word with
its Spanish, alternates, English, part of speech and note; notes are where the
dialect warnings live and they are shown prominently on reveal, which is the
point of them. Add a sentence by wrapping the target form in curly braces,
`Nosotros {comemos} a la una.`; the answer is taken from the braces. Inflected
forms are intentional, the learner types the form shown.

You can also edit `seed.js` directly in any text editor.

## Tests

```bash
node tests/test-engine.mjs      # 121 assertions, no dependencies
```

Covers the bands, level movement, the two-in-a-row boundary rule, the floor
and ceiling, the selection weighting, every answer-checking rule, which near
misses go amber and which stay wrong, the correction diff down to the letter,
what an amber answer does and does not do to a word, card building in all
three bands including the no-sentence fallback, and round selection. It also
covers the lapse counter: that a near miss costs nothing, that three misses
make a sticking point, that a sticking point is taught again rather than
asked and comes up twice as often, that being shown it is not the same as
learning it, that three right answers in a row clear it, and that progress
saved before any of this existed still loads and starts counting.

`tests/test-bank.mjs` loads both banks the way the app does and checks that
nothing is duplicated between them, that every generated word is complete and
has a sentence whose braced form matches, that every word in the bank builds a
card in all three bands, and that the respeller has something to say about all
534 of them.

`tests/test-senses.mjs` is about the 52 English prompts in this bank that
have more than one right Spanish answer. It works the collision groups out
from the bank itself rather than reading them from `store.js`, so a bug in the
grouping shows up as a disagreement instead of being agreed with, then holds
the line: every word in a group carries a tag, no two tags in a group are the
same, no tag contains its own answer or merely repeats the prompt, and typing
the sibling word grades amber with the sense named rather than red or "a
letter out".

`tests/test-sentences.mjs` covers the part of the sentence work that decides
whether a sentence is ever offered: the tokeniser, the surface-form index
over the bank, and readiness. A bug there either hides sentences for ever or
asks for words nobody has been shown, and neither failure announces itself,
so the index is rebuilt inside the test rather than read from `store.js`.
It also holds the ladder to being reachable early, which is the only reason
the ladder exists: at least three sentences after ten words, eight after
twenty, twenty-five after fifty. If that fails, sentence practice has quietly
become unreachable again.

`tests/test-translations.mjs` guards the sentences after the fact. All 1010
pairs have been read by hand once; this is what stops a new one slipping in
wrong, and it can only catch shapes rather than meaning. No test can tell you
that "vino rojo" is not what anybody calls red wine.

What it can catch is the wrong-sense homograph, which is the fault that
matters. Spanish is full of nouns that are also a verb form of something else,
and an importer matching on spelling cannot tell them apart: "Sal ahora mismo"
was filed under `sal`, the salt, and is the imperative of `salir`. "No entre
usted" was filed under `entre`, between, and is the subjunctive of `entrar`. A
learner meeting either one learns the wrong thing and has no way of knowing.

Ten sentences are flagged by that rule and are correct, because `cocina` really
is a kitchen as well as "she cooks"; each is listed as reviewed with the sense
it uses. A new one fails the test, which is the point: it cannot be waved
through, only read and then listed. The test also holds the line on the
calques and the regionalisms that were found, so they cannot come back.

`tests/test-british.mjs` checks that the app speaks British English: the page,
every message `app.js` builds, the lesson notes, the sense tags, the ladder
and the generated bank. Spelling matters least of it. An English gloss is not
decoration, it is the answer the learner has to type, so a word offered only
as "movie" marks "film" wrong; the rule is that a word may offer the American
term as well but never instead.

`seed.js` is exempt, because it is the bank as supplied and stays that way. It
is still checked, on the one thing that would matter: that nothing in it
offers an American term without the British one beside it. Nothing does.

The awkward case is practice. British English spells the noun practice and the
verb practise, so neither spelling can be banned outright; the test checks the
forms that can only be one thing ("practicing", "to practice", "the practise")
and that both spellings appear at all, so that it is testing the distinction
rather than the absence of the word.

It scans the raw files rather than picking the strings out of them. Pulling
string literals with a regex is the obvious approach and it does not work:
an apostrophe in a comment opens a string that runs to the next apostrophe
hundreds of lines later and takes everything between with it, and anything
skipped that way is skipped silently. Scanning everything is stricter instead
of looser, which is the right direction for a check like this.

`tests/test-ui.mjs` through `test-ui10.mjs` drive the real page in
a browser and need Playwright installed, which the app itself does not.
Between them they cover a full round from `file://`, persistence across a
reload, adding a word, the Manage filters, a real cloze card, the override, an
export and import round trip, a rejected junk file, an iPhone viewport with no
horizontal overflow, and the whole amber path: the near miss, the correction
shown on the card, the second go that is also wrong not making things worse,
and the second go that is right earning the level without counting the card
twice. `test-ui4.mjs` covers the topic screens, checks that a topic round
really is drawn from that topic alone, opens the lesson tables, runs a
conjugation drill and confirms it leaves every word's progress untouched.
`test-ui5.mjs` covers the introduction: that the first card of a fresh bank is
shown rather than asked, that Got it marks the word met without moving it,
that the same word is tested the next time, that the five-new cap bites once
there are met words to draw on, and that the setting turns it off.
`test-ui6.mjs` stands up a server implementing the same two routes as the real
one and runs two browser contexts against it as a phone and a laptop.
`test-ui7.mjs` opens the page with the operating system set to dark and checks
it comes up on paper anyway, that choosing dark sticks across a reload, that
the attribute is set in the head rather than by `app.js`, and that the choice
does not reach the synced settings. `test-ui8.mjs` covers the three things
that only exist with a browser running them: a new word taught and then asked
as the very next card, a word past the lapse threshold being taught again and
appearing in the Sticking points table, and an ambiguous English prompt
carrying its sense tag with the sibling answer graded amber. `test-ui9.mjs`
covers the three modes: picking one and having it survive a reload, the tile
builder end to end including taking a tile back, two words swapped grading
amber and handing the tiles back, a sentence graduating to typing and being
sent back to tiles by enough wrong answers, and the verb mode starting with
the present tense rather than every table at once.

`test-drive.mjs` fakes Google and Drive and plays out the case that lost
progress once: forty words on one device, an empty fresh install, a sign-in,
and all forty back. It also covers the daily copy, an hour-old sign-in
renewing itself on launch but not mid-round, Google refusing a renewal
without the app looping, a forged reply being ignored, a reset reaching Drive
even when made with the sign-in run out, the weekly nudge, and every script
the page loads being in the offline cache.

`test-audio.mjs` swaps the browser's voice for one that writes down what it was
asked to say. It checks the voice choice, that a card showing Spanish reads it
as it arrives and a card asking for Spanish says nothing until the verdict,
the setting being kept per device and silencing only the automatic reading,
a speaker tap leaving the keyboard up, a whole listening round (playing,
slower, marking with and without accents, one word missed, a second go, and
nothing written to saved progress), the lesson tables reading themselves,
the Check button on screen on a phone, and a browser with no voice at all.

`test-tap.mjs` checks the lookup (forms, plurals, feminines, articles, a
place name the bank does not have) and the page: which Spanish can be tapped
and which cannot, the pop-up opening under the word and on screen, closing,
and a tap while typing leaving the keyboard up.

`test-pwa.mjs` serves the folder over http, since a service worker will not
run from a file. It installs the app, checks the manifest and every icon,
reloads it with the server down, then changes what the server says `sw.js`
is, the way a deploy does, and checks that the update is offered, is not
applied until Update is tapped, keeps your settings, and clears the old
cache. It also checks the accent keys: shown on cards that want Spanish,
hidden on cards that want English, typing at the caret, and leaving the
focus in the box so a phone keyboard stays up.

## Hearing it

### When it is silent

Listen was silent on an iPhone, and Safari has three habits that explain it,
all handled in `speak.js`. Stopping one sentence and starting the next in the
same breath loses the new one, so after a stop the next waits 120ms. iOS only
speaks once a tap has unlocked it, so the first tap anywhere says nothing at
no volume. A voice can be listed and not downloaded, which takes the sentence
and never starts it, so anything that has not started within a second and a
half is tried again on the language alone; if that does not start either,
Listen says "Nothing played" and what to check. `tests/test-speak.mjs` runs
Listen against a stand-in voice with all three habits. It cannot prove a real
iPhone speaks, and the silent switch still silences it.

Everything Spanish can be heard, read by the voice the phone or laptop already
has. `speak.js` uses the browser's speech synthesis: free, no network, works
offline. It picks a voice from Spain if there is one, then a Latin American
one, then any Spanish at all. An iPhone usually has Mónica (Spain) and
Paulina (Mexico); more can be added under Settings, Accessibility,
Spoken Content, Voices, and the menu says so if no Spanish voice is found.

The rule for when: Spanish is read once, when it first appears. A card that
shows Spanish (a new word, a recognition card, a drill's infinitive) reads it
as the card arrives. A card that asks for Spanish (production, cloze,
sentences) reads nothing until the verdict, because reading it first would be
giving it away; a cloze card then reads the whole sentence rather than the
one word. A speaker button sits beside the Spanish wherever it appears, and on
the Lessons screen every form in a verb table and every pronunciation example
reads itself when tapped.

The speaker in the header turns the automatic reading off and on in one tap,
from any screen; Read Spanish aloud in the menu is the same setting. The
buttons work either way. The choice is saved the moment it is made, so it is
the same after a reload, a closed app or an update. It is kept on the device
rather than synced, like dark mode. Nothing can tell a page that a phone is on silent, so if nothing is
heard, the silent switch and the volume are the first things to check.

## Grammar

Fifteen short lessons in `grammar.js`, each with a drill, on the Lessons
screen and as the Grammar mode on Practice. The list is the one that comes up
again and again in teachers' and learners' accounts of what English speakers
get wrong, ordered roughly as the Instituto Cervantes curriculum orders A1 and
A2: ser and estar; tener for age, hunger and cold; gender and agreement;
where adjectives go; gustar and the verbs like it; por and para; the personal
a; hay or está; al, del, muy and mucho; ir a for the future; the two past
tenses; lo, la, le and se; reflexive verbs; the subjunctive after wishes and
doubts; and false friends.

Each lesson is a few paragraphs of rule, examples that can be heard and
tapped for meaning, and the classic mistake beside its correction. Each drill
question is a sentence with a gap and two to four choices, with the English as
the hint and the reason shown at the verdict, wrong or right. Choices are
tapped rather than typed, because the question is which word, not how to spell
it. Mixed spreads a round of ten across every topic; a pill or the lesson's
Practise this narrows it to one. Grammar moves no word's level.

### Weak spots

What it does keep is how each question went. `state.grammar` holds one small
record per question, keyed by topic and sentence: times answered, times right,
whether the last answer was right, the current run of right answers, and when.
Nothing else, and nothing about words.

A round draws its questions at random, each in proportion to a weight set by
that record (`grammarWeight` in `engine.js`): wrong last time weighs 4, never
answered 1.5, right last time 1 divided by one more than the run of right
answers, down to a floor of 0.25. So a question you got wrong is about eight
times as likely to come back as one you have now got right three times
running, and nothing is ever retired completely. Mixed takes at most three
questions from any one topic, so the weakest topic leads without taking over.

The same record drives what is shown. Each topic on the Lessons screen says
not started, its score (right last time out of tried) or needs work, which is
two or more questions wrong last time, or under sixty per cent across four or
more. The Grammar start screen names the two weakest topics, the end of a
round says how each topic it touched now stands, and a Weak spots pill drills
only the questions wrong last time; getting one right takes it off the list.

It syncs question by question, the later answer winning, as the word books
do, and a save or backup from before it existed loads with an empty record
and everything else intact.

`tests/test-grammar.mjs` checks every question has exactly one gap, its
answer among its options, a reason and English, and no vosotros; then a mixed
round, a right and a wrong choice, keyboard choice, the lesson's Practise this,
an old state with no topic saved, and the choices and Next on screen on a
phone.

## Going over mistakes, and skipping what you know

**A second look.** Every round ends with Go over the N you missed, when there
were any: the items answered wrong or nearly, once each, asked again in the
same kind of round, words, sentences, verbs, listening or grammar. A second
look is practice and changes nothing: no level, no round count and no grammar
record, because the answer was on screen a minute before and getting it right
now proves little. It ends offering a second look at whatever is still wrong,
so it can be repeated until nothing is.

**Words you keep missing.** The engine already counts a word's run of
trouble: three misses without three right in a row since makes it a sticking
point, which is taught again and comes up twice as often. A button on the
Words start screen and at the end of a words round runs a round of just
those. It is a real round, so levels move.

**I know this.** A switch in the corner of a recognition, production or cloze
card. Pressed and answered right, the word jumps to the start of the next band
rather than up one level: recognition to production (L4), production to cloze
(L8), and in cloze two levels on (`jumpAhead` in `engine.js`). Answered wrong,
it costs exactly what a wrong answer always costs and nothing more. A new
word's teaching card has I know this beside Got it, which skips the lesson and
asks it at once with the switch already on. It is not offered on drills,
sentences, listening or a second look.

`tests/test-review.mjs` checks where a word jumps from each band, the switch
on a card (pressed, right, wrong, reset on the next card, the keyboard left
up), I know this on a new word, a second look that asks exactly the misses and
moves nothing, grammar's second look not clearing a weak spot, and the words
you keep missing as a real round.

`tests/test-chunks.mjs` checks every chunk against the bank and that the
teaching card and the verdict show it. `tests/test-today.mjs` runs a whole
session (each step the round it claims to be, a second look keeping your
place, done counted once a day, a missed day restarting the streak), writes,
reloads and clears a memory hook, loads a save from before either existed
with its progress intact, and merges hooks and streaks between two devices.
`tests/test-units.mjs` checks every unit against the bank (word ids,
grammar lessons, 95% known words, every model answer passing its own check),
the answer checker, the whole screen from reading to the retelling clock, a
words round from a unit and the way back, an old save loading with an empty
course, and the merge.

## Tap a word

Any word in a Spanish sentence on a card can be tapped for what it means: the
teaching card's example, the sentence around a cloze blank, and the answer
once it is shown. A small card opens under the word with the dictionary form,
the English, which form it was (tengo: I have, present) and a speaker. It
comes from the bank itself, through the same index that decides when a
sentence is ready, so it is free, works offline, and knows tengo is tener,
casas is casa and bonita is bonito. Articles and contractions get a line of
grammar instead. Where the Spanish is the question, as on a recognition card,
nothing can be tapped, because a tap would answer it.

## Four modes

A round is one of four things, picked at the top of the Practice screen and
remembered between sessions.

**Listen** reads something aloud with nothing on screen, and you type what you
heard. It draws only on what you already know: sentences you have every word
for, up to nine words long, and words you have met, about seven sentences to
three words in a round of ten. Play it and Slower replay it. Marking is by the
word, with accents, capitals and punctuation ignored as everywhere else, and
the verdict says how many words came through, marks the ones that did not,
and shows the English for the first time. One wrong word in four is still
amber. Like a verb drill, a listening round is practice rather than
assessment: it moves no level and writes nothing to saved progress, because
hearing a word and knowing it are different things and a level should only
mean the second. Without a voice the mode is not offered.

**Words** is the original: one word at a time, shown before it is tested,
levels and bands as below.

**Verb endings** runs the conjugation drill over the three regular families
and the five verbs you cannot get through a sentence without. A row of pills
picks the tense, or Mixed for all of them at once; it starts on the present,
because every tense at once is two hundred forms and not where anybody begins.
A round obeys the Cards per round setting rather than running the whole set,
so Mixed is a sample rather than a marathon. A table picked from the Lessons
screen still runs end to end, because running that table is what was asked
for. Drills never move a word's level, because a word's level means how well
that word is known and diluting it with endings drilled off a table would make
it mean nothing.

The card says what the ending is for in English: `hablar`, and under it
*say "I talk"*. "hablar, yo, present" is only a question if you already know
what `yo` does to a verb, which is the thing being drilled. The English is
built rather than stored, which works for four tenses of six: will, would and
used to just sit in front of the plain form, and the present needs nothing but
a third-person s and a two-verb table for be and have. The preterite would
need English past tenses, which are irregular in their own right, and the
subjunctive has no clean English at all, so both fall back to naming the
person instead.

### The start screen and the tabs

The start screen is in the order you would use it. Today's session is first,
because it is the thing to press most days. Under it, "Or practise one
thing": the six modes, the filter row, a line saying what the choice comes to,
and Start a round. On a phone the modes are names only, three across, and
the one picked is described above its button; six descriptions were a
screenful before anything could be started.

There are four tabs, Practice, Course, Lessons and Progress, and on a phone
they sit in a row of their own under the fox, all showing. They used to be a strip that scrolled sideways, which hid
Lessons and Progress behind a swipe nothing told you to make. Manage is no
longer a tab: adding and editing words is housekeeping, so it is **Add or
edit words** in the menu. Its table shows the first forty words with a button
for the rest; rendering all 1115 rows made the page eighty thousand pixels
tall.

The sync panel for your own server is folded until it is set up. The filter
row under the modes is one line that scrolls sideways on a phone rather than
three rows of pills, so the whole start screen fits without scrolling.

### The progressive, the perfect and commands

Verb endings drills three forms that are not tables of endings, in
`verbs.js`: the **present progressive** (estar plus the gerund: estoy
hablando, está leyendo, están pidiendo), the **present perfect** (haber plus
the participle: he hablado, ha hecho, hemos vuelto) and **affirmative
commands** to tú, usted and ustedes (habla, hable, hablen; ten, tenga, tengan).
Gerunds and participles follow the rules with their exceptions listed (yendo,
diciendo, pudiendo; hecho, dicho, visto, escrito, puesto, vuelto, abierto,
roto, muerto), the -ir stem changers narrow (pidiendo, durmiendo) and a vowel
makes the i a y (leyendo, but siguiendo). Commands to usted and ustedes are
the present subjunctive, written out for the irregulars whose subjunctive the
tables do not list. Verbs that do not take the progressive (ser, estar,
poder, saber, querer and other states) or make no sense as a command
(poder, querer, saber, deber) are not offered them. Each card says whether
the form is regular, and names an odd one: "irregular: participle escrito".
The tense pills run in the order the levels teach: present, progressive,
preterite, imperfect, perfect, commands, then the B1 ones.

### Against the clock

A menu setting, Off, 15 s or 8 s, off by default. When it is on, a word or
verb card has a bar that drains, and when it is empty whatever is in the box
is checked as it stands; an empty box is a miss. Knowing a word given time to
think is not the same as having it while somebody waits for an answer, and
the second is the one conversation needs. It is only on single words and
verb endings: not teaching cards, which are for reading, and not sentences,
Write it or Listen, where eight seconds would be a typing test. The setting
is `settings.clock`, and a save from before it loads with it off.
`tests/test-clock.mjs` checks it.

### Sounds wrong?

Under every verdict, **Sounds wrong?** puts the card's Spanish and English on
a list in the menu, **Flagged to check**, with a button that copies it to
paste into a message. The Spanish here was written with care but not by a
native speaker, and this is the cheap way to get it checked by one. Flags
sync: per sentence the later change wins, and taking one off is a change, so
it comes off every device (`state.flags`). `tests/test-talk.mjs` checks it,
along with the conversation and the Type or Tap choice.

### Saying it

On a card that wants Spanish, a microphone key sits at the end of the accent
keys, where the browser can listen (Chrome and Safari; not Firefox). What it
hears goes into the box and is not submitted, because recognisers mishear:
read it, fix it, press Check. It asks for Spain's Spanish and falls back to
the nearest the browser has. The audio goes to whoever makes the browser, not
to this app, and the menu says so. `tests/test-mic.mjs` checks all of that
against a stand-in recogniser; no test can say how well a phone hears you.

### One screen on a phone

The pickers cost about three hundred pixels: three mode buttons at 191, a row
of pills at 99 to 213, and the round bar. On a 390 by 660 phone, which is an
iPhone with the browser's own chrome on screen, that put the card at 336px and
in sentence mode the Check button at 690px, off the bottom. Every card needed
a scroll before it could be answered.

So once a round is running the pickers fold into one line saying what you
picked, and tapping **change** brings them back without ending the round.
Hiding them outright would be simpler and wrong: not being able to switch mode
without finishing the round is what made them a fixture of the screen in the
first place.

The other hundred pixels came from the answer box. Once an answer is graded
the box and its Check button are disabled controls sitting between the
question and the Next button, so they now get out of the way like the tile
tray already did; what you typed is in the verdict line anyway, and Type it
again puts the box back.

Together that takes the page from 956, 729 and 961 pixels in the three modes
down to exactly 660: no scrolling at all, in any of them, before or after
answering. `tests/test-ui10.mjs` holds it there, and measures the page height
rather than the card's rectangle, because a rectangle is measured after the
browser has already scrolled to bring it into view and so reads as fitting on
a page that had to be scrolled first.

### The other ways of saying the same thing

A card holds one Spanish word, and "how are you" is `¿qué tal?` and
`¿cómo estás?` and `¿qué más?`. A learner typing the second one has answered
correctly and been told Not quite, which is the app being wrong rather than
them, and the fastest way to stop trusting it.

So both sides carry alternatives. `equivalents.js` lists them per word, `es`
for the Spanish a production or cloze card accepts and `en` for the English a
recognition card accepts. Neither is shown: the reveal still gives the word
the card is teaching, because a prompt reading "pretty, nice, lovely,
beautiful, good looking" hands the answer over from the other direction. An
alternative that matches grades **Correct**, with the card saying *also right,
this one is ¿qué tal?* so there is still something to learn from it.

Three sources: what the bank's own notes already said and never told the
grader ("Comenzar is the same thing", "In everyday speech, mamá"), the other
countries' words, which are correct Spanish wherever they are said, and the
obvious English synonyms for glosses that picked one of several.

A word with its own bank entry is listed only when the two do not share a
gloss. `mamá` is its own word and is still a right answer to "mother", so it
is listed; `autobús` shares the gloss "bus" with `bus`, so the sense rule
already tells those apart and a plain Correct would undo the distinction the
tags exist to teach. `tests/test-equivalents.mjs` holds that line, along with
the ones about not giving the prompt away and not waving a misspelling
through.

### Greetings that stand in for each other

¿Qué tal?, ¿cómo estás?, ¿cómo está?, ¿qué más?, ¿cómo vas?, ¿cómo te va?
and ¿cómo va todo? are one group (`INTERCHANGEABLE`, in `equivalents.js`).
Any of them is right where another is asked: as a word, with the English
glosses shared too, and as a whole question inside a sentence, so
"Hola, ¿cómo estás?" is right for "Hola, ¿qué tal?". Only a whole question
between ¿ and ? is swapped, so "¿Qué tal el viaje?" is left alone. They are
the one exception to the rule that two bank words sharing a gloss are told
apart by sense: as a greeting there is no sense to tell apart.

### When the list is wrong

It will be. No list of synonyms is ever complete, so **Also right** does not
just fix the card in front of you: what you typed is remembered as an accepted
answer for that word, kept in its own map rather than in the Manage screen's
edits, and merged across devices per word and per side, so two phones each
teaching it a different synonym end up with both. Being marked wrong twice for
the same answer is what makes an app feel broken, and this is the part that
converges.

Not for a conjugation drill, which has no word behind it, and not for a
sentence, where remembering one answer would accept a whole sentence for ever
on the strength of one keystroke.

### Several at once

Tense, in Verb endings, and Kind of word, in Words, take several picks: tap
Present and then Preterite and a round asks both and nothing else; Nouns and
Verbs together likewise. Tap one again to take it away; Mixed or All is
everything, and taking away the last pick leaves everything rather than
nothing. It is the same setting as before holding a comma-separated list, so
a save with one tense, or with Mixed, opens exactly as it did.

### Which way round

A **Translate** row in Words and in Write it (typed). Words: **Both**, the
default, where the level decides as it always has (shown in Spanish while a
word is new, asked for in Spanish once it is known); **Into Spanish**, always
producing it; **Into English**, always shown the Spanish. Write it: **Into
Spanish** (the default) or **Into English**, where the Spanish sentence is
shown and the English typed, with Might help glossing the Spanish words not
met yet.

Into English keeps its own Write it progress (ids marked `|en`): reading a
sentence and writing it are different skills. An English answer is the same
with or without contractions (I'm, I am; don't, do not), and a patterned
sentence about he or she takes either, since "Fue a la playa" does not say
which. Today's session ignores the row, as it ignores every filter.

### Regular, irregular or both, on 150 verbs

Verb endings drills 150 verbs (`Verbs.DRILL_VERBS`): the bank's verbs, each
read form by form in every tense before it went in, with one English meaning
apiece. Left out are verbs used the gustar way (me gusta, me duele),
impersonal ones (llover), reflexives, whose pronoun the tables do not add,
and a few that make no sense as "I ..." (significar, nacer). It used to be
eight verbs, which after a week meant the same forty forms over and over.

A row above the tenses picks **Regular** (86 of them), **Irregular** (64) or
**Both**, the default. Whether a verb is regular is not written down but
worked out (`drillKind`): every form in every tense is built both ways, and
only a verb that matches the plain stem-plus-ending everywhere is regular, so
the label cannot disagree with what the drill asks. An irregular says how:
a whole verb of its own (ser, tener), a stem change (o to ue), a yo form of
its own (conozco), a short future stem (podré), a spelling change (llegué,
empecé) or a y in the past (creyó). A round takes no verb more than twice,
and leans towards verbs you have met in Words.

Every verb card carries a third chip, **Verb**: regular, or irregular and
how, in red so it is noticed before answering. On a form that follows the
plain rule anyway, an irregular verb says so: "irregular: yo crezco · this
form is regular" on crecerían. A table picked from Lessons is its own verb
and does not show the row.

### What a verb card asks, in English

Every verb card says what to say in English, in bold, with the tense:
Say "he / she lived" (preterite), the dictionary meaning small beside it. The
preterite used to fall back to "to live", because English past tenses are
their own irregulars; `verbs.js` now has them (`pastTense`: went, was and
were, did, said, slept and the rest, and the rules for lived, talked and
studied), and every verb in the tables has one. The subjunctive still shows
the meaning only: it has no English of its own outside a sentence, and an
invented one would teach the wrong thing.

### The filter row

One row of pills sits under the modes and means something different in each:
what kind of word for Words, which tense for Verb endings, what the sentence
is about for Sentences. Three separate settings rather than one, because
coming back to Words should not have silently rearranged what Sentences was
going to ask.

The word groups are the distinctions a learner would actually make: nouns,
verbs, describing (adjectives and adverbs together), phrases, little words,
numbers and days. The bank has twelve parts of speech and twelve pills is not
a choice, it is a menu. A topic picked on the Topics screen and a kind of word
compose, because there is no reason Food and Nouns should be either-or.

A sentence's subject is the topic of the least common word in it. "Quiero ir a
la playa" needs querer, ir and playa; what it is about is the beach, not the
wanting, and the rarest word is reliably the one carrying the subject.
Counting topics and taking the winner sounds more careful and is worse: every
sentence has two or three glue words in it, so glue would win nearly all of
them.

Only subjects that have sentences in them are offered, and each pill carries
its count, because a pill that starts an empty round is worse than no pill.
Past eight the row hides the rest behind a **More**, with whatever is
currently chosen always among those shown: a pill that is switched on and not
on screen looks broken.

An empty round has three quite different causes and gets three different
messages. The one that catches people out is asking for a kind of word you
have never met while the new-word allowance is spent on words you are already
working on; saying "nothing is enabled" there would be simply untrue.

### Pace

One setting, three positions, six numbers moving together: how many new words
a round may take on, how many may be unsettled at once, whether a new word is
shown before it is asked, how long a sentence stays on tiles, how many new
sentences a round, and how many misses make a sticking point.

Gentle is three new words and twelve on the go. Steady is five and twenty, and
is exactly the numbers that were hard-coded before the setting existed, so the
default changes nothing. Brisk is ten and forty, shows nothing before asking
it, and sends a sentence to typing after one correct answer.

There used to be a "Show new words first" checkbox as well, which did one of
Pace's six jobs by another route and could contradict it. It is gone; Brisk
is the way to skip the teaching card. The old setting stays in saved state,
unread, so nothing that loads it breaks.

Three positions rather than six sliders, because six sliders is a way of
asking the learner to do the tuning. It is applied by writing into `CONFIG`
rather than threading an options object through every call: `CONFIG` is
already the one place those numbers live, and a copy passed around would be a
second place for them to disagree.

**Sentences** shows the English and asks for the Spanish. Below level 3 the
words are given as tiles and the job is the order; above it the whole thing is
typed. Getting a typed one wrong drops its level, which hands the tiles back
rather than leaving you at a wall. Sentences keep their own progress book:
a sentence's level says how well you can say that sentence, and mixing it in
with the words would make both mean less.

### When a sentence is offered

A sentence is offered once every bank word in it has been met at least once.
Met, not mastered: the sentence is the exercise that turns half-known words
into something you can say, so waiting for mastery would put it permanently
out of reach.

Which words a sentence needs is worked out from the Spanish itself rather than
declared alongside it. Every word in the bank contributes its surface forms to
an index: the headword, each word of a multi-word entry on its own, every
inflected form the bank's own sentences use, and every conjugation the tables
in `verbs.js` can vouch for. A token is then looked up in that index, with
plurals and the other gender tried before giving up. The articles and the
`que` that joins two clauses are free, because you cannot write Spanish
without them and nobody needs them tested as vocabulary.

Two things follow from doing it this way rather than by hand. A typo in a
ladder item shows up as a test failure rather than as a sentence that silently
never appears. And a sentence using a word the bank does not have is never
offered at all, because there is no honest moment at which it becomes fair;
191 of the bank's 912 sentences are in that position and stay cloze-only.

That number is a little higher than it needs to be, on purpose. The tables in
`verbs.js` cannot tell a tense left out because the verb is regular there from
one left out because nobody filled it in, so the index only takes the forms
they can vouch for: what a hand-written irregular entry lists, the future and
conditional stems, and everything for a verb with no irregular entry at all.
That loses `tenía`, which is correct, rather than gaining `tenería`, which is
not a word. Seven sentences fall out of reach for it and no wrong Spanish gets
in, which is the right way round.

### What the sentences have been through

The 1010 pairs were read end to end after the bank was built, and the
generated half needed it. The seed's hundred were all correct. The ladder's
ninety-eight were correct. Sixty-two of the imported ones were not:

Fifteen taught a different word from the one they were filed under, which is
the worst of it because nothing about the card gives it away. Seven were bad
Spanish, mostly calques: "No hay punto en intentar" is word-for-word from
"there's no point in trying" and is not something anybody says; "vino rojo" is
not red wine. Seven were Spain or Mexico rather than Colombia. The rest said
something different in English from what the Spanish said: "Ya lo sé" is "I
already know", not "I know how it is"; a `maleta` is a suitcase, not a
briefcase.

Eighty-four more had contractions in the English, which is not an error but
made the bank read in two voices, since everything written for it is written
out in full.

### Why the ladder exists

The bank's 912 sentences were each written to show off one word, so they use
whatever other vocabulary was to hand. Measured against the teaching order,
ten of them are within reach after fifty words and twenty-eight after a
hundred. Sentence practice that starts there is sentence practice you cannot
start.

`phrases.js` is written the other way round: from the earliest words outwards,
short first, each one a pattern rather than a curiosity. Ninety-eight items,
every one of them made only of words the bank has. Together they give four
sentences after ten words, eleven after twenty and forty-three after fifty,
and the bank's own sentences take over from there.

The notes on a ladder item are about the pattern, not the words: `tener que`
and then the infinitive, `ir a` for the everyday future, `hay` that never
changes, `me gusta` being backwards. Those are the things a word-by-word
trainer cannot teach and the reason for having sentences at all.

### Tiles

The tiles are the sentence's own words plus three decoys. They are all lower
case: Spanish capitalises almost nothing, so one capital in the tray is the
first word of the answer and a free guess.

The decoys are chosen rather than random. A near-miss form of a verb already
in the sentence goes first, because offering `tengo`, `tienes` and `tiene` is a
question about the ending, which is the thing being learned. The rest are
words you have already met, so they are recognisable wrong answers rather than
noise. Nothing you have not met is ever offered.

Two words swapped is amber, for the same reason one letter out is: it is a slip
in something otherwise right. Wrong words, or the wrong number of them, is not
a slip.

## Not built, by request

Full interval scheduler with due dates, audio and text to speech, multiple
languages, cloud sync. Conjugation drills were on this list and are now built,
at the asking; they are deliberately kept out of the word mastery model. The seams are left clean: scheduling
lives entirely in `selectionWeight` and `pickRound`, so a due-date scheduler
replaces those two functions and nothing else.
