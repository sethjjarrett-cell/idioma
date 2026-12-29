/* UI wiring: three screens over the engine and the store.

   Nothing here decides anything about mastery; it asks Engine for a card,
   hands the result back, and draws what comes out. Keeping the rules out
   of the view is what makes the rules easy to change later.
*/

(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const loaded = Store.load();
  let state = loaded.state;

  /* Round state lives in memory only; an interrupted round is not worth
     persisting, and the per-word progress behind it already is. */
  let round = null;
  let card = null;
  let lastResult = null;
  // The course screen: which unit is open, and the retelling clock and the
  // recorder, which have to be stopped whenever the screen changes.
  let openUnit = null;
  let retell = null;
  let recorder = null;

  /* The word's progress as it stood when the card was drawn. Every grade
     is applied to this rather than to whatever the last grade left, so
     answering again, fixing a near miss and overriding a wrong answer all
     land on exactly the progress that answer would have produced first
     time. Re-grading used to unpick its own arithmetic by hand, which
     could not restore a streak it had already zeroed. */
  let cardBefore = null;
  let retypes = 0;

  /* Which cards want Spanish typed back, and so get the accent keys. It is a
     property of the band: recognition asks for English, and every other
     band with an answer box asks for Spanish. */
  const SPANISH_BACK = new Set(["production", "cloze", "translate", "drill", "listen"]);

  /* What the next round will be drawn from. null is the whole bank; a topic
     narrows the pool; a drill replaces the pool with conjugations and is not
     word practice at all. */
  let pick = null;

  /* ------------------------------------------------------------------
     Small helpers
     ------------------------------------------------------------------ */

  let toastTimer = null;
  function toast(message, bad) {
    const el = $("toast");
    el.textContent = message;
    el.classList.toggle("bad", !!bad);
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
  }

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const words = () => Store.allWords(state);
  const sentences = () => Store.allSentences(state);
  // Reads go through peek so that merely drawing a screen never creates a
  // progress row; only answering a card or toggling a word writes one.
  const prog = (id) => Store.peekProgress(state, id);
  const progWrite = (id) => Store.progressFor(state, id);

  /* Sentences keep a separate book, so which one a card writes to is a
     property of the card rather than of the id. Everything that touches
     progress goes through these two, and nothing else needs to know. */
  /* Which language the answer is in. Recognition shows the Spanish and wants
     the English; everything else wants the Spanish. */
  const askedFor = (c) => (c && (c.band.key === "recognition" || c.toEnglish) ? "en" : "es");

  const bookPeek = (c) => (c && c.isSentence ? Store.peekPhrase
    : c && c.isWrite ? Store.peekWriting : Store.peekProgress);
  const bookWrite = (c) => (c && c.isSentence ? Store.phraseProgressFor
    : c && c.isWrite ? Store.writingProgressFor : Store.progressFor);
  const cardProgress = (c) => bookPeek(c)(state, c.word.id);

  /* What a round is made of. Kept in settings so the choice survives a
     reload: picking Sentences and then coming back to Words every time would
     be its own small annoyance. */
  // Listening needs a voice. Without one the mode is not offered at all, and
  // a saved choice of it falls back to words like any unknown mode does.
  const MODES = ["words", "verbs", "sentences", "write", "grammar"].concat(Speech.supported ? ["listen"] : []);
  const mode = () => (MODES.includes(state.settings.mode) ? state.settings.mode : "words");
  const sentencesFor = (wordId) => sentences().filter((s) => s.wordId === wordId);
  const commit = () => Store.save(state);

  function accuracy(p) {
    const n = p.totalCorrect + p.totalWrong;
    return n ? Math.round((p.totalCorrect / n) * 100) : null;
  }

  /* An id that stays readable in the JSON, since the file is meant to be
     hand-edited. Falls back to a counter if the slug is taken. */
  function makeWordId(es) {
    const base = Engine.normalise(es).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "word";
    const taken = new Set(words().map((w) => w.id));
    if (!taken.has(base)) return base;
    let n = 2;
    while (taken.has(`${base}_${n}`)) n++;
    return `${base}_${n}`;
  }
  function makeSentenceId() {
    const taken = new Set(sentences().map((s) => s.id));
    let n = sentences().length + 1;
    let id = `c${String(n).padStart(3, "0")}`;
    while (taken.has(id)) { n++; id = `c${String(n).padStart(3, "0")}`; }
    return id;
  }

  /* ------------------------------------------------------------------
     Screens
     ------------------------------------------------------------------ */

  function showScreen(name) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("on"));
    $("screen-" + name).classList.add("on");
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.dataset.screen === name));
    if (name === "manage") renderBank();
    if (name === "progress") renderProgress();
    if (name === "levels") renderLevels();
    if (name === "lessons") renderLessons();
    if (name === "course") renderCourse(); else stopRetell();
  }

  $("tabs").addEventListener("click", (e) => {
    const tab = e.target.closest(".tab");
    if (tab) showScreen(tab.dataset.screen);
  });

  // The word bank's own screen has no tab; it is opened from the menu.
  $("btn-manage").addEventListener("click", () => {
    $("menu").hidden = true;
    showScreen("manage");
    window.scrollTo(0, 0);
  });

  /* ------------------------------------------------------------------
     Theme

     Paper by default, whatever the operating system prefers; dark is a
     choice made here. Kept in its own localStorage key rather than in the
     synced settings, because which theme suits a phone at night is not which
     theme suits a laptop at noon, and the sync merge would have two devices
     overwriting each other's answer every time they met.

     The attribute is also set by a four-line script in the head, which is
     what stops a dark-mode user seeing a white flash on every load; this is
     only what happens when the toggle moves.
     ------------------------------------------------------------------ */

  const THEME_KEY = "idioma.theme.v1";
  const PAPER = "#efe3c8";
  const OLIVE = "#24241a";

  function loadTheme() {
    try { return window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "paper"; }
    catch (e) { return "paper"; }
  }

  function applyTheme(theme) {
    const dark = theme === "dark";
    const root = document.documentElement;
    if (dark) root.setAttribute("data-theme", "dark");
    else root.removeAttribute("data-theme");
    // So the browser chrome on a phone matches the page rather than fighting it.
    const meta = $("theme-colour");
    if (meta) meta.setAttribute("content", dark ? OLIVE : PAPER);
    try { window.localStorage.setItem(THEME_KEY, dark ? "dark" : "paper"); } catch (e) { /* private mode */ }
  }

  /* ------------------------------------------------------------------
     Reading aloud

     The phone's own Spanish voice, through speak.js. Whether it reads things
     out unasked is a per-device choice, kept out of the synced settings for
     the same reason the theme is: the laptop at a desk and the phone on a bus
     want different answers.

     One rule for when: Spanish is read once, when it first appears. A card
     that shows Spanish reads it as the card arrives; a card that asks for
     Spanish reads the answer at the verdict, never before, because reading it
     out first would be giving it away.
     ------------------------------------------------------------------ */

  const AUDIO_KEY = "idioma.audio.v1";
  function loadAudio() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(AUDIO_KEY) || "{}");
      return { auto: saved.auto !== false };
    } catch (e) {
      return { auto: true };
    }
  }
  let audio = loadAudio();
  const saveAudio = () => {
    try { window.localStorage.setItem(AUDIO_KEY, JSON.stringify(audio)); } catch (e) { /* private mode */ }
  };

  const say = (text, slow, onSilent) => Speech.say(text, { slow: !!slow, onSilent });

  /* When Listen hands the phone a sentence and nothing starts, say so and say
     what to try. Once every couple of minutes at most: the same toast on
     every card would be nagging, not help. */
  let silentToldAt = 0;
  const heardNothing = () => {
    if (Date.now() - silentToldAt < 120000) return;
    silentToldAt = Date.now();
    toast("Nothing played. Check the volume and that the phone is not on silent. On an iPhone, "
      + "Settings, Accessibility, Spoken Content, Voices adds a Spanish voice.", true);
  };
  const sayListen = (text, slow) => say(text, slow, heardNothing);
  const autoSay = (text) => { if (audio.auto) say(text); };

  const SPEAKER = '<svg aria-hidden="true" focusable="false"><use href="#speaker-sym"/></svg>';
  const sayButton = (text, label) => (Speech.supported && text
    ? `<button class="say-btn" type="button" data-say="${esc(text)}" aria-label="${esc(label || "Hear it")}">${SPEAKER}</button>`
    : "");
  // Only where tapping will do something; a pointer over a table cell that
  // stays silent is a thing that looks broken.
  const sayAttr = (text) => (Speech.supported && text ? ` data-say="${esc(text)}"` : "");

  /* The Spanish a card is about, whichever side of it the Spanish is on. A
     cloze card reads the whole sentence rather than the one word, because the
     sentence is what a learner needs to hear the word inside. */
  function spanishOf(c) {
    if (!c) return "";
    if (c.band.key === "cloze") return c.revealContext;
    if (c.intro || c.band.key === "recognition") return c.word.es;
    if (c.toEnglish) return c.prompt;
    return c.reveal;
  }

  /* The Spanish showing on the card before it is answered, if any: the word on
     a recognition or teaching card, the infinitive on a drill. Never the
     prompt of a card that asks for Spanish, which would answer it. */
  function spanishPrompt(c) {
    if (c.listen || c.grammar) return "";
    // 47 read aloud would be the answer to the card asking for it in words.
    if (c.numbers) return c.dir === "read" ? c.prompt : "";
    if (c.intro || c.band.key === "recognition") return c.word.es;
    if (c.drill || c.toEnglish) return c.prompt;
    return "";
  }

  /* Anything marked data-say reads itself when tapped: the buttons on the
     card, the lesson tables, the pronunciation examples. One listener for all
     of them, so a new place to hear something is one attribute. */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-say]");
    if (el) say(el.dataset.say, el.dataset.slow === "1");
  });
  /* A speaker tapped while typing must not take the focus off the box, or on a
     phone the keyboard folds away every time. Same trick as the accent keys:
     cancel the press, keep the click. */
  for (const type of ["pointerdown", "mousedown"]) {
    document.addEventListener(type, (e) => {
      if (e.target.closest(".say-btn, #listen .btn")) e.preventDefault();
    });
  }

  /* ------------------------------------------------------------------
     Tap a word

     Any word in a Spanish sentence on a card can be tapped for what it means.
     The answer comes from the bank itself, through the same index that
     decides when a sentence is ready, so it costs nothing and works offline:
     tengo is found as tener, casas as casa, bonita as bonito.

     Not on a card that is asking for the meaning: tapping the word on a
     recognition card would answer it. So the taps go where the Spanish is
     context rather than the question: the teaching card's example, a cloze
     sentence around its blank, and the answer once it is shown.
     ------------------------------------------------------------------ */

  /* The grammar words the bank treats as free. Not vocabulary to be tested,
     but a learner tapping one still wants to know what it is doing there. */
  const GRAMMAR_WORDS = {
    el: "the", la: "the", los: "the", las: "the",
    un: "a, an", una: "a, an", unos: "some", unas: "some",
    del: "of the: de and el run together", al: "to the: a and el run together",
    lo: "it, or the before an adjective: lo bueno, the good thing",
    que: "that, which, who; and than after más",
  };

  /* Which form of a verb this is, as English: tengo is "I have, present".
     Only forms the tables actually produce, and a verb ending in se is looked
     up without it, since the tables conjugate llamar, not llamarse. */
  function verbFormOf(word, token) {
    const base = /se$/.test(word.es) && word.es.length > 4 ? word.es.slice(0, -2) : word.es;
    const gloss = (word.en && word.en[0]) || "";
    for (const t of Verbs.VERBS.tenses) {
      for (const p of Verbs.VERBS.persons) {
        let form = null;
        try { form = Verbs.conjugate(base, t.id, p.id); } catch (e) { form = null; }
        if (form && Engine.wordToken(form) === token) {
          let english = null;
          try { english = Verbs.englishPhrase(gloss, p.id, t.id); } catch (e) { english = null; }
          // The tables translate the él form as he; it is just as much she.
          if (english && p.id === "el") english = english.replace(/^he /, "he / she ");
          return { tense: t.name.toLowerCase(), person: p.label, english };
        }
      }
    }
    return null;
  }

  /* What a tapped word means, or null when the bank has never heard of it,
     which is mostly names of places and people. */
  function glossFor(token) {
    const forms = Store.sentenceIndex(state).forms;
    const id = Engine.wordForToken(token, forms);
    if (!id) return null;
    if (id === Engine.FREE_TOKEN) {
      return GRAMMAR_WORDS[token] ? { es: token, en: GRAMMAR_WORDS[token], form: "", id: null } : null;
    }
    const word = words().find((w) => w.id === id);
    if (!word) return null;
    let form = "";
    let verb = null;
    if (Engine.wordToken(word.es) !== token && !word.es.includes(" ")) {
      verb = word.pos === "verb" ? verbFormOf(word, token) : null;
      form = verb ? "" : `a form of ${word.es}`;
    }
    // A word met inside a set phrase: say which phrase, so "cuesta" is not
    // explained as "how much does it cost?" with no warning.
    if (word.es.includes(" ")) form = `part of ${word.es}`;
    return { es: word.es, en: word.en.join(", "), form, verb, id: word.id };
  }

  /* A Spanish string as markup with every word tappable. Punctuation and the
     cloze blank stay plain. `mark` is the part to pick out in bold, as the
     teaching card does with the word it is teaching. */
  function tappable(es, mark) {
    const marked = new Set(mark ? Engine.tokenise(mark) : []);
    return String(es == null ? "" : es).split(/(\s+)/).map((chunk) => {
      if (!chunk.trim()) return chunk;
      const m = chunk.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}'][\p{L}\p{N}'\-]*)([^\p{L}\p{N}]*)$/u);
      // No word in it: punctuation, or the cloze blank, which may have a full
      // stop or a question mark stuck to it.
      if (!m) return esc(chunk).replace(/_{3,}/, (b) => `<span class="blank">${b}</span>`);
      const [, before, word, after] = m;
      const token = Engine.wordToken(word);
      const inner = `<span class="tap" data-tok="${esc(token)}">${esc(word)}</span>`;
      return esc(before) + (marked.has(token) ? `<b>${inner}</b>` : inner) + esc(after);
    }).join("");
  }

  function closeGloss() {
    $("gloss").hidden = true;
    document.querySelectorAll(".tap.on").forEach((t) => t.classList.remove("on"));
  }

  /* Open under the word, not at the foot of the screen: on a phone with the
     keyboard up the foot of the screen is the keyboard. Clamped to the page
     width so it never runs off the side. */
  function openGloss(el) {
    const token = el.dataset.tok;
    const g = glossFor(token);
    const box = $("gloss");
    document.querySelectorAll(".tap.on").forEach((t) => t.classList.remove("on"));
    el.classList.add("on");
    $("gloss-es").textContent = g ? g.es : el.textContent;
    $("gloss-en").textContent = g ? g.en : "Not in the word list yet.";
    $("gloss-en").classList.toggle("muted", !g);
    /* Labelled rows, so "he / she is" never has to be decoded: what was
       tapped, and for a verb which tense, which person and what that means in
       English. Rows with nothing to say are left out. */
    const rows = [];
    if (g && (g.verb || g.form) && Engine.wordToken(g.es) !== token) rows.push(["You tapped", el.textContent]);
    if (g && g.verb) {
      rows.push(["Tense", g.verb.tense]);
      rows.push(["Person", g.verb.person]);
      if (g.verb.english) rows.push(["In English", g.verb.english]);
    } else if (g && g.form) {
      rows.push(["Form", g.form]);
    }
    $("gloss-rows").innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("");
    $("gloss-rows").hidden = !rows.length;
    $("gloss-say").dataset.say = el.textContent;
    $("gloss-say").hidden = !Speech.supported;
    box.hidden = false;
    const r = el.getBoundingClientRect();
    const width = box.offsetWidth;
    const left = Math.max(8, Math.min(r.left + window.scrollX, window.scrollX + document.documentElement.clientWidth - width - 8));
    box.style.left = `${left}px`;
    box.style.top = `${r.bottom + window.scrollY + 6}px`;
    autoSay(el.textContent);
  }

  document.addEventListener("click", (e) => {
    const tap = e.target.closest(".tap");
    if (tap) { openGloss(tap); return; }
    if (!e.target.closest("#gloss")) closeGloss();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeGloss(); });
  // A tap on a word while typing a cloze answer must not fold the keyboard away.
  for (const type of ["pointerdown", "mousedown"]) {
    document.addEventListener(type, (e) => { if (e.target.closest(".tap, #gloss")) e.preventDefault(); });
  }

  /* ------------------------------------------------------------------
     Menu, settings, backup
     ------------------------------------------------------------------ */

  $("btn-menu").addEventListener("click", () => {
    const m = $("menu");
    m.hidden = !m.hidden;
    if (!m.hidden) refreshMenu();
  });

  /* The pace is a setting, so it lives in the synced state, and it is applied
     to the engine on load and whenever it changes. One decision, six numbers:
     see PACES in engine.js for what each one moves. */
  const paceName = () => (Engine.PACES[state.settings.pace] ? state.settings.pace : "steady");

  function applyPace() {
    const pace = Engine.applyPace(paceName());
    document.querySelectorAll("#set-pace .pill").forEach((b) => {
      b.classList.toggle("on", b.dataset.pace === paceName());
    });
    $("pace-blurb").textContent = pace.blurb;
  }

  $("set-pace").addEventListener("click", (e) => {
    const pill = e.target.closest(".pill");
    if (!pill) return;
    state.settings.pace = pill.dataset.pace;
    commit();
    applyPace();
    // The round in progress was built under the old numbers.
    round = null; card = null;
    resetPracticeView();
    updateStartBlurb();
    toast(`Pace: ${Engine.PACES[paceName()].label}.`);
  });

  function refreshMenu() {
    $("set-dark").checked = loadTheme() === "dark";
    $("set-typo").checked = !!state.settings.typoTolerance;
    $("set-audio").checked = Speech.supported && audio.auto;
    $("set-audio").disabled = !Speech.supported;
    $("audio-blurb").textContent = !Speech.supported
      ? "this browser cannot read Spanish aloud"
      : Speech.voicesKnown() && !Speech.hasSpanishVoice()
      ? "no Spanish voice is installed, so it may sound English; on an iPhone, add one under Settings, Accessibility, Spoken Content, Voices"
      : `when Spanish appears on a card, and with each answer; this device only${Speech.voiceName() ? ` · ${Speech.voiceName()}` : ""}. No sound? Check the volume and the silent switch`;
    $("set-round").value = state.settings.roundSize;
    applyPace();
    drawClockSetting();
    drawFlags();
    drawSync();
    drawGoogle();
    $("saved-at").textContent = state.savedAt
      ? `Last saved ${new Date(state.savedAt).toLocaleString("en-GB")}`
      : "Nothing saved yet.";
  }

  /* Two switches for one setting: the checkbox in the menu and the speaker
     in the header. Both go through here, so they can never disagree, and the
     choice is saved at once, so it is the same after a reload, a closed app
     or an update. Off also stops anything already being read. */
  function setAudio(on) {
    audio.auto = !!on;
    saveAudio();
    drawSoundToggle();
    $("set-audio").checked = Speech.supported && audio.auto;
    if (audio.auto) say("Hola.");
    else Speech.stop();
    toast(audio.auto
      ? "Reading Spanish aloud."
      : "Reading aloud off. The speaker buttons still work.");
  }

  function drawSoundToggle() {
    const btn = $("btn-sound");
    btn.hidden = !Speech.supported;
    btn.setAttribute("aria-pressed", audio.auto ? "true" : "false");
    btn.title = audio.auto ? "Reading Spanish aloud: tap to turn off" : "Not reading aloud: tap to turn on";
  }

  $("set-audio").addEventListener("change", (e) => setAudio(e.target.checked));
  $("btn-sound").addEventListener("click", () => setAudio(!audio.auto));

  $("set-dark").addEventListener("change", (e) => {
    applyTheme(e.target.checked ? "dark" : "paper");
    toast(e.target.checked ? "Dark mode on, on this device." : "Back to paper.");
  });

  $("set-typo").addEventListener("change", (e) => {
    state.settings.typoTolerance = e.target.checked;
    commit();
    toast(e.target.checked
      ? "Typo tolerance on; a single-letter slip will now pass."
      : "Typo tolerance off.");
  });

  /* Against the clock.

     Knowing a word given time to think is not the same as having it when
     somebody is waiting for an answer, which is the only time it matters. So
     a word or verb card can be timed: a bar drains, and when it is empty
     whatever is in the box is checked as it stands, so an empty box is a
     miss. Off by default. Only for single words and verb endings: a whole
     sentence on eight seconds would be a typing test, and the teaching card
     is for reading, not racing. */
  const CLOCK_TEXT = {
    0: "Take as long as you like.",
    15: "Fifteen seconds a word or verb, then it is checked as it stands. A good place to start.",
    8: "Eight seconds: about as long as anyone waits for an answer in a conversation.",
  };
  const clockSeconds = () => ([0, 8, 15].includes(Number(state.settings.clock)) ? Number(state.settings.clock) : 0);
  function drawClockSetting() {
    document.querySelectorAll("#set-clock .pill").forEach((b) => {
      b.classList.toggle("on", Number(b.dataset.clock) === clockSeconds());
    });
    $("clock-blurb").textContent = CLOCK_TEXT[clockSeconds()];
  }
  $("set-clock").addEventListener("click", (e) => {
    const pill = e.target.closest(".pill");
    if (!pill) return;
    state.settings.clock = Number(pill.dataset.clock);
    commit();
    drawClockSetting();
  });

  let clockTimer = null, lateTimer = null;
  const TIMED_BANDS = new Set(["recognition", "production", "cloze"]);
  const isTimed = (c) => !!c && !c.intro && !c.isSentence && !c.isWrite && !c.listen && !c.grammar
    && (!!c.drill || TIMED_BANDS.has(c.band.key));

  function stopClock() {
    clearTimeout(clockTimer); clearTimeout(lateTimer);
    clockTimer = lateTimer = null;
    const el = $("clock");
    el.hidden = true;
    el.classList.remove("run", "late");
  }

  function startClock() {
    stopClock();
    const secs = clockSeconds();
    if (!secs || !isTimed(card) || $("answer-form").hidden) return;
    const el = $("clock"), fill = $("clock-fill");
    el.hidden = false;
    fill.style.transitionDuration = "0s";
    void fill.offsetWidth;                  // start from full every time
    fill.style.transitionDuration = `${secs}s`;
    el.classList.add("run");
    lateTimer = setTimeout(() => el.classList.add("late"), secs * 750);
    clockTimer = setTimeout(() => {
      clockTimer = null;
      if (!card || !$("verdict").hidden || retypes) return;
      grade($("answer").value);
    }, secs * 1000);
  }

  $("set-round").addEventListener("change", (e) => {
    const n = Math.max(1, Math.min(100, Number(e.target.value) || Engine.CONFIG.ROUND_SIZE));
    state.settings.roundSize = n;
    e.target.value = n;
    commit();
    updateStartBlurb();
  });

  $("btn-export").addEventListener("click", () => {
    Store.saveNow(state);
    Store.downloadExport(state);
    writeBackupNote({ exportedAt: new Date().toISOString() });
    toast("Backup downloaded.");
  });

  $("file-import").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const next = Store.parseImport(await file.text());
      state = next;
      Store.saveNow(state);
      round = null; card = null;
      resetPracticeView();
      refreshMenu();
      updateStartBlurb();
      toast(`Imported ${Object.keys(state.progress).length} words of progress.`);
    } catch (err) {
      toast(err.message, true);
    }
  });

  $("btn-reset").addEventListener("click", () => {
    if (!window.confirm("Reset every level, streak and count? Words and sentences you added are kept. This cannot be undone, so export a backup first if you want one. If you are signed in to Google, the copy there is reset too.")) return;
    state.progress = {};
    state.phrases = {};
    state.stats = { rounds: 0, lastRoundAt: null };
    Store.saveNow(state);
    round = null; card = null;
    resetPracticeView();
    updateStartBlurb();
    // Merged with Drive, a reset would come straight back, so it overwrites.
    // Drive keeps the day's earlier copy as the previous file regardless.
    resets += 1;
    if (gAuth.signedIn) rememberGoogle({ ...gAuth, replaceOwed: true });
    driveSync({ quiet: true });
    toast("Progress reset.");
  });

  /* ------------------------------------------------------------------
     Sync

     All of it is optional and none of it is allowed to get in the way. Every
     failure here ends in a message in the menu and an app that carries on
     working from localStorage exactly as it would with no sync at all.
     ------------------------------------------------------------------ */

  let syncCfg = Sync.loadConfig();
  let syncing = false;

  function drawSync() {
    $("sync-url").value = syncCfg.url || "";
    $("sync-code").value = syncCfg.code || "";
    const el = $("sync-state");
    el.classList.remove("on", "bad");
    if (!Sync.configured(syncCfg)) { el.textContent = "Not set up"; return; }
    // In use, so worth seeing; until then it stays folded.
    $("sync-panel").open = true;
    if (syncing) { el.textContent = "Syncing..."; return; }
    if (syncCfg.lastError) { el.textContent = syncCfg.lastError; el.classList.add("bad"); return; }
    el.textContent = syncCfg.lastSyncedAt
      ? `Synced ${new Date(syncCfg.lastSyncedAt).toLocaleString("en-GB")}`
      : "Ready, not synced yet";
    el.classList.add("on");
  }

  const rememberSync = (next) => { syncCfg = Sync.saveConfig(next); drawSync(); };

  /* `quiet` is for the automatic syncs, on load and after a round: they say
     nothing when they fail, because a toast about the network in the middle
     of practising is no help to anybody. The button is not quiet. */
  /* Returns whether it worked, which the pairing path needs: "paired" and
     "paired and your progress is here" are different things to be told. */
  async function doSync({ quiet = false } = {}) {
    if (!Sync.configured(syncCfg) || syncing) return false;
    syncing = true;
    drawSync();
    try {
      Store.saveNow(state);
      const merged = await Sync.run(syncCfg, state, { save: (c) => { syncCfg = c; } });
      if (merged && merged !== state) {
        state = merged;
        Store.saveNow(state);
        // Whatever came back may change every screen, so redraw the lot.
        round = null; card = null;
        resetPracticeView();
        refreshMenu(); refreshTopicSelect(); refreshWordSelect(); updateStartBlurb();
        if (!quiet) toast("Synced.");
      } else if (!quiet) {
        toast("Synced.");
      }
      rememberSync({ ...syncCfg, lastError: null });
      return true;
    } catch (e) {
      rememberSync({ ...syncCfg, lastError: e.message || "sync failed" });
      if (!quiet) toast(`Could not sync: ${e.message}`, true);
      return false;
    } finally {
      syncing = false;
      drawSync();
    }
  }

  const readSyncFields = () => rememberSync({
    ...syncCfg,
    url: $("sync-url").value.trim(),
    code: $("sync-code").value.trim().toLowerCase(),
    // A different box is a different history, so the revision cannot carry over.
    rev: 0,
    lastError: null,
  });
  $("sync-url").addEventListener("change", readSyncFields);
  $("sync-code").addEventListener("change", readSyncFields);

  $("btn-sync-now").addEventListener("click", () => {
    if (!Sync.configured(syncCfg)) { toast("Set a sync URL and a code first.", true); return; }
    doSync();
  });

  $("btn-sync-new").addEventListener("click", () => {
    if (syncCfg.code && !window.confirm("Replace the current sync code? Any other device using the old one will stop syncing with this one until you give it the new code.")) return;
    rememberSync({ ...syncCfg, code: Sync.newCode(), rev: 0, lastSyncedAt: null, lastError: null });
    toast("New code made. Put it on your other device.");
  });

  $("btn-sync-link").addEventListener("click", async () => {
    if (!Sync.configured(syncCfg)) { toast("Set the URL and a code first.", true); return; }
    const link = Sync.pairingLink(syncCfg, location.href);
    try {
      await navigator.clipboard.writeText(link);
      toast("Pairing link copied. Open it on the other device.");
    } catch (e) {
      // Clipboard access is refused often enough that it needs a fallback.
      $("sync-code").select();
      toast("Copy it from the box.", true);
    }
  });

  $("btn-sync-off").addEventListener("click", () => {
    if (!window.confirm("Stop syncing on this device? Your progress here is untouched, and what is already on the server stays there.")) return;
    rememberSync({ url: "", code: "", rev: 0, lastSyncedAt: null, lastError: null });
    toast("Syncing off.");
  });

  /* ------------------------------------------------------------------
     Google Drive

     The copy of progress that is not on this device. gdrive.js does the
     talking to Google; this decides when. Syncing happens on load, after a
     round, and on coming back to the app. The sign-in lasts an hour, and
     renewing it means a quick trip through Google that reloads the page, so
     that only ever happens between rounds.
     ------------------------------------------------------------------ */

  let gAuth = Drive.loadAuth();
  let gSyncing = false;
  /* Bumped by Reset. A sync that was already under way when the reset
     happened carries the old progress, so its answer is thrown away. The
     reset itself is owed to Drive until it has been written there, and that
     debt is saved with the sign-in, so a reset made offline or with an
     expired sign-in still lands rather than being merged away later. */
  let resets = 0;
  const rememberGoogle = (next) => { gAuth = Drive.saveAuth(next); drawGoogle(); };
  const midRound = () => !!(round && round.index < round.queue.length);

  function drawGoogle() {
    $("gsync").hidden = !Drive.configured();
    const el = $("g-state");
    el.classList.remove("on", "bad");
    $("btn-g-in").hidden = gAuth.signedIn && !gAuth.needsTap;
    $("btn-g-in").textContent = gAuth.needsTap ? "Sign in again" : "Sign in with Google";
    $("btn-g-sync").hidden = !gAuth.signedIn || gAuth.needsTap;
    $("btn-g-out").hidden = !gAuth.signedIn;
    if (!gAuth.signedIn) { el.textContent = "Not signed in"; return; }
    if (gSyncing) { el.textContent = "Syncing..."; return; }
    if (gAuth.lastError) { el.textContent = gAuth.lastError; el.classList.add("bad"); return; }
    const who = gAuth.email ? `${gAuth.email}, ` : "";
    el.textContent = gAuth.lastSyncedAt
      ? `${who}synced ${new Date(gAuth.lastSyncedAt).toLocaleString("en-GB")}`
      : `${who}not synced yet`;
    el.classList.add("on");
  }

  /* Swap in a state that came back from a sync. The one it replaces is kept
     under its own key first: if a merge ever does something wrong, the
     progress from just before it is still on the device. */
  function adopt(next) {
    try {
      window.localStorage.setItem(Store.STORAGE_KEY + ".before-sync", JSON.stringify(state));
    } catch (e) { /* full or private: the sync itself still stands */ }
    state = next;
    Store.saveNow(state);
    round = null; card = null;
    resetPracticeView();
    refreshMenu(); refreshTopicSelect(); refreshWordSelect(); updateStartBlurb();
  }

  async function driveSync({ quiet = false, replace = false } = {}) {
    if (!Drive.configured() || !gAuth.signedIn || gSyncing) return false;
    if (gAuth.replaceOwed) replace = true;
    if (!Drive.tokenValid(gAuth)) {
      if (!quiet) renewGoogle({ asked: true });
      return false;
    }
    gSyncing = true;
    const gen = resets;
    drawGoogle();
    try {
      Store.saveNow(state);
      const before = JSON.stringify(state.progress) + JSON.stringify(state.phrases);
      const merged = await Drive.run(gAuth.token, state, { replace });
      // Only redraw when something actually came down; a round's end screen
      // is worth keeping if the sync changed nothing.
      if (gen === resets
          && JSON.stringify(merged.progress) + JSON.stringify(merged.phrases) !== before) adopt(merged);
      rememberGoogle({ ...gAuth, lastSyncedAt: new Date().toISOString(), lastError: null,
        // Paid only by a replace that started after the latest reset.
        replaceOwed: gAuth.replaceOwed && !(replace && gen === resets) });
      if (!quiet) toast("Synced with Google Drive.");
      return true;
    } catch (e) {
      if (e.expired) {
        rememberGoogle({ ...gAuth, token: null, expiresAt: 0 });
      } else {
        rememberGoogle({ ...gAuth, lastError: e.message || "sync failed" });
      }
      if (!quiet) toast(`Could not sync: ${e.message}`, true);
      return false;
    } finally {
      gSyncing = false;
      drawGoogle();
      if (gAuth.replaceOwed && Drive.tokenValid(gAuth)) driveSync({ quiet: true });
    }
  }

  /* Renew an expired sign-in by going through Google and back. Automatic
     renewals are held to once every ten minutes and never mid-round, so a
     Google that keeps saying no cannot put the app in a loop. */
  function renewGoogle({ asked = false } = {}) {
    if (!Drive.configured() || !gAuth.signedIn) return;
    if (!asked) {
      if (gAuth.needsTap || midRound() || !navigator.onLine) return;
      if (Date.now() - (gAuth.lastBounce || 0) < 10 * 60 * 1000) return;
    }
    Store.saveNow(state);
    rememberGoogle({ ...gAuth, lastBounce: Date.now() });
    Drive.begin({ silent: !asked || !gAuth.needsTap, hint: gAuth.email });
  }

  /* Back from Google, or an ordinary load. */
  function startGoogle() {
    const back = Drive.readReturn(location.hash);
    if (back) {
      history.replaceState(null, "", location.pathname + location.search);
      if (back.ignored) {
        if (Drive.tokenValid(gAuth)) driveSync({ quiet: true });
        return;
      }
      if (back.error) {
        // A silent renewal Google would not do: it needs a tap now.
        if (gAuth.signedIn) rememberGoogle({ ...gAuth, needsTap: true, token: null, expiresAt: 0 });
        if (!back.silent) toast("Google sign-in did not finish.", true);
        return;
      }
      rememberGoogle({
        ...gAuth, signedIn: true, needsTap: false, lastError: null, token: back.token,
        // A minute early, so a sync never starts on a token about to lapse.
        expiresAt: Date.now() + (back.expiresIn - 60) * 1000,
      });
      Drive.email(back.token).then((email) => rememberGoogle({ ...gAuth, email })).catch(() => {});
      driveSync({ quiet: true }).then((worked) => {
        if (back.silent) return;
        toast(worked
          ? "Signed in. Your progress is now kept in Google Drive."
          : "Signed in, but the first sync failed. Try Sync now from the menu.", !worked);
      });
      return;
    }
    if (Drive.tokenValid(gAuth)) driveSync({ quiet: true });
    else renewGoogle();
  }

  $("btn-g-in").addEventListener("click", () => {
    if (!navigator.onLine) { toast("You are offline. Sign in when you have signal.", true); return; }
    Store.saveNow(state);
    Drive.begin({ silent: false, hint: gAuth.email });
  });
  $("btn-g-sync").addEventListener("click", () => driveSync());
  $("btn-g-out").addEventListener("click", () => {
    if (!window.confirm("Sign out of Google on this device? Your progress here stays, and so does the copy in Google Drive.")) return;
    Drive.revoke(gAuth.token);
    rememberGoogle({ ...Drive.loadAuth(), signedIn: false, token: null, expiresAt: 0, email: "",
      lastSyncedAt: null, lastError: null, needsTap: false });
    toast("Signed out of Google.");
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !gAuth.signedIn) return;
    if (Drive.tokenValid(gAuth)) {
      // Coming back to the app is when another device may have moved on.
      if (!midRound() && Date.now() - new Date(gAuth.lastSyncedAt || 0) > 5 * 60 * 1000) {
        driveSync({ quiet: true });
      }
    } else {
      renewGoogle();
    }
  });

  /* ------------------------------------------------------------------
     Nothing backing it up

     Progress that exists on one device and nowhere else is one deleted icon
     from gone. Once there is enough to lose, and at most once a week, say so.
     ------------------------------------------------------------------ */

  const BACKUP_KEY = "idioma.backup.v1";
  const readBackupNote = () => {
    try { return JSON.parse(window.localStorage.getItem(BACKUP_KEY) || "{}"); } catch (e) { return {}; }
  };
  const writeBackupNote = (patch) => {
    try { window.localStorage.setItem(BACKUP_KEY, JSON.stringify({ ...readBackupNote(), ...patch })); } catch (e) { /* private */ }
  };
  const WEEK = 7 * 24 * 60 * 60 * 1000;

  function maybeNudgeBackup() {
    if (gAuth.signedIn || Sync.configured(syncCfg)) return;
    if (Drive.amount(state) < 10) return;
    const note = readBackupNote();
    const since = (t) => Date.now() - new Date(t || 0).getTime();
    if (since(note.exportedAt) < WEEK || since(note.nudgedAt) < WEEK) return;
    writeBackupNote({ nudgedAt: new Date().toISOString() });
    $("backup-bar").hidden = false;
  }

  $("btn-backup-fix").addEventListener("click", () => {
    $("backup-bar").hidden = true;
    if (Drive.configured()) {
      Store.saveNow(state);
      Drive.begin({ silent: false });
    } else {
      $("btn-export").click();
    }
  });
  $("btn-backup-later").addEventListener("click", () => { $("backup-bar").hidden = true; });

  /* ------------------------------------------------------------------
     Practice
     ------------------------------------------------------------------ */

  /* A word's topic: its own field if it was added here, otherwise whatever
     topics.js files it under. */
  const topicOf = (word) => {
    const w = typeof word === "string" ? words().find((x) => x.id === word) : word;
    if (!w) return null;
    // A word carries its own topic if it has one, which everything in
    // vocab.js and everything added here does. topics.js only has to file
    // the seed, which predates the field.
    if (w.topic) return w.topic;
    const t = TOPICS.find((x) => x.words.includes(w.id));
    return t ? t.id : null;
  };
  const wordsInTopic = (topicId) => words().filter((w) => topicOf(w) === topicId);
  /* What a pick narrows Words to: a topic, or a set of words from a Levels
     step. Either way it is named in the start line and the folded summary. */
  const isWordPick = () => !!(pick && (pick.kind === "topic" || pick.kind === "set"));
  const pickedWords = () => (!pick ? words()
    : pick.kind === "topic" ? wordsInTopic(pick.id)
    : pick.kind === "set" ? words().filter((w) => pick.ids.has(w.id))
    : words());

  /* The sentences that can be attempted right now, and where each one sits.
     Worked out from progress, so it answers itself as words are met. */
  function readySentences() {
    return Store.readyPhrases(state, (id) => prog(id));
  }

  function sentencePool() {
    const theme = subjectName();
    return readySentences()
      .filter((r) => theme === "all" || (r.theme || "other") === theme)
      .map((r) => ({ id: r.item.id, item: r.item, needs: r.needs, rank: r.rank }));
  }

  /* The words a round may draw on: the topic pick if there is one, then the
     kind-of-word filter on top of it. They compose, because there is no
     reason picking Food and picking Nouns should be an either-or. */
  /* What the learner asked for, in words, for a message about it. */
  function filterName() {
    const bits = [isWordPick() ? pick.name : null,
                  posLabel() ? posLabel().toLowerCase() : null];
    return bits.filter(Boolean).join(", ") || "the bank";
  }

  function wordPool() {
    const base = pickedWords();
    const set = posSet();
    return set ? base.filter((w) => set.some((id) => posGroup(id).has(w))) : base;
  }

  /* How many new words a round may bring in. With nothing picked it is
     counted across the whole bank: how much you have on the go is a fact
     about you. A topic or a Levels step is counted on its own words, because
     picking one is asking to learn those. Counted across the bank, a learner
     with eighteen words settling elsewhere got two new verbs a round out of
     Twenty everyday verbs, and a round of the same eight verbs every time.
     The cap still holds inside the pick, so it cannot flood. */
  const roundAllowance = () => Engine.newWordAllowance(isWordPick() ? wordPool() : words(), (id) => prog(id));

  /* The number words are not brought in as new words, because they arrived
     in a run: Words 151 to 300 was fourteen numbers in a row. The numbers
     drill (numbers.js, a step in A1) teaches them as the system they are.
     Asking for them by name, the Numbers topic or the Numbers and days kind,
     still brings them in, and once met they come back like any word. */
  const numbersAsked = () => !!(pick && pick.kind === "topic" && pick.id === "numbers")
    || (posSet() || []).includes("number");
  const canIntroduce = (w) => w.pos !== "number" || numbersAsked();

  /* A Levels step leaves out its words already at the step's target, with no
     checks: they have done their job for the step. Anything else retires
     words at Engine.CONFIG.RETIRE_LEVEL. */
  const stepRetire = () => (pick && pick.kind === "set" && pick.minLevel
    ? { retireAt: pick.minLevel, checks: 0 } : {});
  const retiredIn = (list) => {
    const at = stepRetire().retireAt || Engine.CONFIG.RETIRE_LEVEL;
    return list.filter((w) => prog(w.id).enabled !== false && Engine.isRetiredAt(prog(w.id), at)).length;
  };

  const subjectLabel = (id) => {
    const topic = (window.TOPICS || []).find((t) => t.id === id);
    return topic ? topic.name : "Other";
  };

  function updateStartBlurb() {
    drawToday();
    const sticking = mode() === "words" ? stickingWords().length : 0;
    $("btn-sticking-start").hidden = !sticking;
    $("btn-sticking-start").textContent = `Words you keep missing (${sticking})`;
    if (mode() === "grammar") {
      const lesson = grammarLesson();
      $("start-picked").hidden = true;
      const count = lesson ? lesson.items.length : GRAMMAR.lessons.reduce((n, l) => n + l.items.length, 0);
      const worst = weakestTopics(2);
      const lean = worst.length
        ? ` Your weakest: ${worst.map((x) => `${x.lesson.short} (${x.st.right} of ${x.st.tried})`).join(", ")}; rounds lean towards these.`
        : "";
      $("start-blurb").textContent = grammarName() === "weak"
        ? (weakCount()
          ? `Weak spots: the ${weakCount()} questions you got wrong last time, from every topic. Get one right and it leaves this list.`
          : `No weak spots: everything you have answered was right last time.`)
        : lesson
        ? `${lesson.title}: ${lesson.blurb} ${Math.min(count, Engine.CONFIG.GRAMMAR_ROUND_SIZE)} questions from ${count}, `
          + `each with the reason, the ones you have got wrong more often. You: ${topicStanding(lesson).label}.`
        : `A mix of all ${GRAMMAR.lessons.length} topics, ${Engine.CONFIG.GRAMMAR_ROUND_SIZE} questions a round, `
          + `each with the reason.${lean || " Pick a topic above to drill just one."}`;
      return;
    }
    if (mode() === "write") {
      const lvl = writeLevels().find((l) => l.id === writeLevelName());
      const pool = writeItems(writeLevelName());
      const en = writeAnswer() === "en";
      const started = pool.filter((x) => Store.peekWriting(state, en ? `${x.id}|en` : x.id).timesSeen > 0);
      $("start-picked").hidden = true;
      $("start-blurb").textContent = `${lvl ? `${lvl.name}: ${lvl.blurb}` : "Every level mixed together."} `
        + (writeLevelName() === "mine"
          ? `${pool.length} sentences in reach so far, and more with every word you learn. `
          : en ? `Whole sentences shown in Spanish, to type in English. `
          : `Whole sentences from English, typed out, each with where you are and who you are talking to. `)
        + `${started.length} of ${pool.length} started${en ? " this way round" : ""}.`;
      return;
    }
    if (mode() === "listen") {
      const pool = listenPool();
      const n = pool.sentences.length + pool.words.length;
      $("start-picked").hidden = true;
      const voice = Speech.voicesKnown() && !Speech.hasSpanishVoice()
        ? " No Spanish voice is installed, so it may sound English: on an iPhone, add one under Settings, Accessibility, Spoken Content, Voices."
        : "";
      $("start-blurb").textContent = n
        ? `${pool.sentences.length} sentences you have the words for and ${pool.words.length} words you have met, read aloud. `
          + `Hear it, type what you heard. Practice only: nothing here moves a word's level.${voice}`
        : `Nothing to listen to yet. Listening uses words you have met and sentences you have every word for, `
          + `so practise some words first.${voice}`;
      return;
    }
    if (mode() === "sentences") {
      const pool = sentencePool();
      const met = pool.filter((x) => Store.peekPhrase(state, x.id).timesSeen > 0);
      const typing = met.filter((x) => Store.peekPhrase(state, x.id).level > Engine.CONFIG.SENTENCE_TILE_TOP);
      const total = Store.allPhrases(state).length;
      const all = readySentences().length;
      const named = subjectName() === "all" ? "" : `${subjectLabel(subjectName())}: `;
      $("start-picked").hidden = true;
      $("start-blurb").textContent = pool.length
        ? `${named}${pool.length} sentences you have the words for`
          + (subjectName() === "all" ? `, of ${total} in the bank. ` : ` of ${all} in reach. `)
          + `${met.length} started, ${typing.length} at the point of typing them out. `
          + `A sentence unlocks once you have met every word in it.`
        : all
        ? `Nothing in ${subjectLabel(subjectName())} yet. Other subjects have ${all} between them.`
        : `No sentences yet: they unlock once you have met every word in one. `
          + `Practise words for a round or two and the first ones will appear.`;
      return;
    }
    if (mode() === "verbs") {
      const built = pick && pick.kind === "drill" ? pick : starterDrill();
      const named = !!(pick && (pick.kind === "drill" || pick.kind === "verbset"));
      $("start-picked").hidden = !named;
      if (named) $("start-picked-name").textContent = pick.name;
      const size = built.starter
        ? Math.min(state.settings.roundSize, built.items.length)
        : built.items.length;
      const of = size < built.items.length ? ` of ${built.items.length}` : "";
      $("start-blurb").textContent =
        `${built.name}. ${size}${of} forms, asked in a random order. `
        + `Drills do not move any word's level; they are practice, not assessment. `
        + `Open the Lessons screen to drill a different table.`;
      return;
    }
    if (isNumbersPick()) {
      const st = numbersStanding();
      $("start-picked").hidden = false;
      $("start-picked-name").textContent = pick.name;
      $("start-blurb").textContent = `Numbers: ${state.settings.roundSize} random numbers, mostly up to a hundred, `
        + `some hundreds and years. Written in Spanish words, read back as digits`
        + `${Speech.supported ? ", and heard and typed as digits" : ""}. `
        + (st.tried ? `${st.right} of your last ${st.tried} right.` : "Not started yet.");
      return;
    }
    const pool = wordPool();
    const enabled = pool.filter((w) => prog(w.id).enabled !== false);
    const unseen = enabled.filter((w) => !prog(w.id).lastSeen).length;

    $("start-picked").hidden = !pick;
    if (pick) $("start-picked-name").textContent = pick.name;

    const met = enabled.length - unseen;
    const settling = Engine.stillSettling(words(), (id) => prog(id));
    const allowance = roundAllowance();

    const named = [isWordPick() ? pick.name : null,
                   posLabel() ? posLabel().toLowerCase() : null]
      .filter(Boolean).join(", ");
    const where = named ? `${named}: ` : "";
    const retired = retiredIn(enabled);
    const resting = !retired ? ""
      : stepRetire().retireAt
      ? (retired === enabled.length
        ? `Every word here is at level ${stepRetire().retireAt} or above, so rounds are a refresher: the ones you have seen least lately. `
        : `${retired} already at level ${stepRetire().retireAt} come after the rest, as a refresher. `)
      : `${retired} learnt ${retired === 1 ? "word is" : "words are"} out of the rounds, back now and then as a check. `;
    $("start-blurb").textContent = where
      + (met
        ? `You have met ${met} of ${enabled.length} words, and ${settling} ${settling === 1 ? "is" : "are"} still being learnt. `
        : `${enabled.length} words, none met yet. `)
      + resting
      + (allowance
        ? `Up to ${allowance} new ${allowance === 1 ? "word" : "words"} this round, commonest first`
          + (Engine.CONFIG.INTRODUCE_UNTIL_SEEN === 0 ? ", tested straight away." : ".")
        : `No new words this round: get a few of those to the point where you can type them from memory and more will come.`);
  }

  $("modes").addEventListener("click", (e) => {
    const btn = e.target.closest(".mode");
    if (!btn) return;
    state.settings.mode = btn.dataset.mode;
    todayRun = null;
    /* A table picked from the Lessons screen is a verb pick; it has no meaning
       in the other two modes, and leaving it set would silently drill verbs
       when the learner asked for sentences. */
    if (pick && (pick.kind === "drill" || pick.kind === "verbset") && btn.dataset.mode !== "verbs") pick = null;
    if (isNumbersPick() && btn.dataset.mode !== "words") pick = null;
    // Switching mid-round abandons it. Nothing is lost: every card commits as
    // it is answered, so a round is only ever a queue.
    round = null;
    card = null;
    commit();
    drawModes();
    updateStartBlurb();
    resetPracticeView();
  });

  /* The pickers take about three hundred pixels, which is fine on the screen
     you choose from and ruinous on the one you answer questions on: on a
     phone it puts the card, and in sentence mode the Check button, below the
     fold, so every new card needs a scroll.

     So once a round is running they fold into one line saying what you picked.
     Hiding them outright would be simpler and wrong: being unable to change
     mode without finishing the round is the thing that made them a screen
     fixture in the first place. */
  let pickersOpen = false;
  const inRound = () => !!round && !$("card").hidden;

  /* Sentences is no longer a button of its own: it is Write it with the words
     given as tiles. Internally it is still its own kind of round, with its own
     progress book, so a saved "sentences" simply shows as Write it, Tap. */
  const shownMode = () => (mode() === "sentences" ? "write" : mode());
  /* Regular, irregular or both, for Verb endings. Learning the plain
     endings with an irregular every third card is learning two things at
     once; this lets them be taken one at a time. Not shown for a table
     picked from Lessons, which is its own verb already. */
  const verbKind = () => (["regular", "irregular", "both"].includes(state.settings.verbKind)
    ? state.settings.verbKind : "both");
  function drawVerbKinds() {
    const show = mode() === "verbs" && !(pick && pick.kind === "drill") && !(inRound() && !pickersOpen);
    $("verbkinds").hidden = !show;
    document.querySelectorAll("#verbkind-pills .pill").forEach((b) => b.classList.toggle("on", b.dataset.kind === verbKind()));
  }
  $("verbkind-pills").addEventListener("click", (e) => {
    const pill = e.target.closest(".pill");
    if (!pill || pill.dataset.kind === verbKind()) return;
    state.settings.verbKind = pill.dataset.kind;
    round = null; card = null;
    commit();
    drawFilters();
    updateStartBlurb();
    resetPracticeView();
  });

  /* Which way round. Words: Both (the level decides, as before), Into
     Spanish or Into English. Write it, typed: Into Spanish or Into English.
     Each mode remembers its own; Today's session always runs the ordinary
     way, like every other filter. */
  const wordsAnswer = () => (["both", "es", "en"].includes(state.settings.wordsAnswer) ? state.settings.wordsAnswer : "both");
  const writeAnswer = () => (state.settings.writeAnswer === "en" ? "en" : "es");
  function drawAnswerIn() {
    const m = mode();
    const show = (m === "words" || m === "write") && !(inRound() && !pickersOpen);
    $("answerin").hidden = !show;
    if (!show) return;
    const current = m === "words" ? wordsAnswer() : writeAnswer();
    document.querySelectorAll("#answerin-pills .pill").forEach((b) => {
      b.hidden = m === "write" && b.dataset.answer === "both";
      b.classList.toggle("on", b.dataset.answer === current);
    });
  }
  $("answerin-pills").addEventListener("click", (e) => {
    const pill = e.target.closest(".pill");
    if (!pill) return;
    state.settings[mode() === "words" ? "wordsAnswer" : "writeAnswer"] = pill.dataset.answer;
    round = null; card = null;
    commit();
    drawFilters();
    updateStartBlurb();
    resetPracticeView();
  });

  function drawHows() {
    const show = (mode() === "write" || mode() === "sentences") && !(inRound() && !pickersOpen);
    $("hows").hidden = !show;
    document.querySelectorAll("#how-pills .pill").forEach((b) => b.classList.toggle("on", b.dataset.how === mode()));
  }
  $("how-pills").addEventListener("click", (e) => {
    const pill = e.target.closest(".pill");
    if (!pill || pill.dataset.how === mode()) return;
    state.settings.mode = pill.dataset.how;
    todayRun = null;
    round = null; card = null;
    commit();
    drawModes();
    updateStartBlurb();
    resetPracticeView();
  });

  function drawModes() {
    document.querySelectorAll("#modes .mode").forEach((b) => {
      b.classList.toggle("on", b.dataset.mode === shownMode());
      // On a phone the buttons are names only, so the one that is picked is
      // described once, above its Start button.
      if (b.dataset.mode === shownMode()) {
        $("mode-about").textContent = `${b.querySelector("b").textContent}: ${b.querySelector("span").textContent.toLowerCase()}.`;
      }
    });
    // A long filter row expanded in one mode should not stay expanded in the
    // next; the row is about the mode you are in.
    filtersOpen = false;
    drawFilters();
    drawPickerSummary();
  }

  /* What the one line says: the mode, and the filter if it is narrowing
     anything. "Words" on its own is the whole truth when nothing is filtered,
     and "Words · all" would be noise. */
  function pickerSummaryText() {
    const label = { words: "Words", verbs: "Verb endings", sentences: "Write it · tap", listen: "Listen", grammar: "Grammar", write: "Write it" }[mode()];
    let narrowed = null;
    if (mode() === "verbs") {
      narrowed = pick && pick.kind === "drill" ? pick.name
        : [pick && pick.kind === "verbset" ? pick.name : null, tenseLabel() || "mixed tenses",
          verbKind() === "both" ? null : `${verbKind()} verbs`].filter(Boolean).join(", ");
    } else if (mode() === "grammar") {
      narrowed = grammarLesson() ? grammarLesson().title : grammarName() === "weak" ? "Weak spots" : null;
    } else if (mode() === "write") {
      narrowed = (writeLevels().find((l) => l.id === writeLevelName()) || { name: "Mixed" }).name
        + (writeAnswer() === "en" ? ", into English" : "");
    } else if (mode() === "words") {
      narrowed = isNumbersPick() ? pick.name : [isWordPick() ? pick.name : null, posLabel(),
                  wordsAnswer() === "both" ? null : wordsAnswer() === "en" ? "into English" : "into Spanish"]
        .filter(Boolean).join(", ");
    } else {
      narrowed = subjectName() === "all" ? null : subjectLabel(subjectName());
    }
    return narrowed ? `${label} · ${narrowed}` : label;
  }

  function drawPickerSummary() {
    const folded = inRound() && !pickersOpen;
    $("picker-summary").hidden = !folded;
    $("modes").hidden = folded;
    if (folded) {
      // Every row of choices folds with the modes, not just the filter row.
      for (const id of ["filters", "hows", "verbkinds", "answerin"]) $(id).hidden = true;
      $("picker-summary-text").textContent = pickerSummaryText();
    } else {
      // Unfolded again, at the end of a round or on "change": put the rows back.
      drawFilters();
    }
  }

  $("picker-summary").addEventListener("click", () => {
    pickersOpen = true;
    drawModes();
  });

  /* One row of pills under the modes, meaning something different in each.

     Words narrows by what kind of word it is, verbs by tense, sentences by
     what the sentence is about. Three settings rather than one, because
     coming back to Words should not have silently rearranged what Sentences
     was going to ask; each mode remembers its own.

     Each is a plain string that also happens to be a valid setting when it is
     "all", which is why nothing here needs a null check downstream. */
  const tenseName = () => state.settings.tense || "present";
  const posName = () => state.settings.pos || "all";
  /* Tense and kind of word can each be several at once: Present and
     Preterite, or Nouns and Verbs. Kept in the same setting as before, as a
     comma-separated list, so a save with one tense or with "mixed" reads
     exactly as it always did. null means all of them. */
  const pickedSet = (value, allId, valid) => {
    if (!value || value === allId) return null;
    const set = String(value).split(",").filter((x) => valid.includes(x));
    return set.length ? set : null;
  };
  const tenseSet = () => pickedSet(tenseName(), "mixed", Verbs.DRILL_TENSES.map((t) => t.id));
  const posSet = () => pickedSet(posName(), "all", POS_GROUPS.map((g) => g.id));
  const tenseLabel = () => {
    const set = tenseSet();
    return set ? set.map((id) => Verbs.DRILL_TENSES.find((t) => t.id === id).name).join(" + ") : null;
  };
  const posLabel = () => {
    const set = posSet();
    return set ? set.map((id) => posGroup(id).name).join(" + ") : null;
  };
  const subjectName = () => state.settings.subject || "all";
  /* Which grammar topic a round drills. Not set in a state saved before there
     was any grammar, which reads as mixed, so old progress needs nothing done
     to it. */
  const GRAMMAR = window.GRAMMAR || { lessons: [] };
  const grammarName = () => state.settings.grammar || "mixed";
  const grammarLesson = () => GRAMMAR.lessons.find((l) => l.id === grammarName()) || null;

  /* How each grammar question has gone. Keyed by topic and the sentence
     itself, so a question that is reworded starts afresh rather than
     inheriting another one's record. */
  const grammarKey = (lessonId, item) => `${lessonId}|${item.es}`;
  const grammarRec = (lessonId, item) => (state.grammar || {})[grammarKey(lessonId, item)] || null;
  const isWeak = (rec) => !!(rec && rec.last === "w");

  /* Where a topic stands: how many of its questions have been tried, how
     many were right the last time they came up, and how many were wrong.
     "Needs work" is two or more wrong last time, or under sixty per cent
     right across at least four tried. */
  function topicStanding(lesson) {
    let tried = 0, right = 0, wrong = 0;
    for (const item of lesson.items) {
      const rec = grammarRec(lesson.id, item);
      if (!rec || !rec.n) continue;
      tried++;
      if (rec.last === "r") right++; else wrong++;
    }
    const total = lesson.items.length;
    const needsWork = wrong >= 2 || (tried >= 4 && right / tried < 0.6);
    const label = !tried ? "not started"
      : needsWork ? `needs work · ${right} of ${tried} right last time`
      : `${right} of ${tried} right last time`;
    return { tried, right, wrong, total, needsWork, label };
  }

  /* The topics most worth another go, worst first: any with a question wrong
     last time, ordered by how much of what was tried came out right. */
  function weakestTopics(n) {
    return GRAMMAR.lessons
      .map((l) => ({ lesson: l, st: topicStanding(l) }))
      .filter((x) => x.st.wrong > 0)
      .sort((a, b) => a.st.right / a.st.tried - b.st.right / b.st.tried || b.st.wrong - a.st.wrong)
      .slice(0, n);
  }

  const weakCount = () => GRAMMAR.lessons.reduce((n, l) =>
    n + l.items.filter((it) => isWeak(grammarRec(l.id, it))).length, 0);

  /* Parts of speech, grouped. The bank has twelve of them and twelve pills is
     not a choice, it is a menu; these are the distinctions a learner would
     actually make. "days" is its own part of speech in the bank, which is
     odd but harmless, and it belongs with the numbers. */
  const POS_GROUPS = [
    { id: "all", name: "All", has: () => true },
    { id: "noun", name: "Nouns", has: (w) => w.pos === "noun" },
    { id: "verb", name: "Verbs", has: (w) => w.pos === "verb" },
    { id: "describing", name: "Describing", has: (w) => w.pos === "adjective" || w.pos === "adverb" },
    { id: "phrase", name: "Phrases", has: (w) => w.pos === "phrase" || w.pos === "question" },
    { id: "glue", name: "Little words", has: (w) => ["pronoun", "preposition", "conjunction", "determiner"].includes(w.pos) },
    { id: "number", name: "Numbers and days", has: (w) => w.pos === "number" || w.pos === "days" },
  ];
  const posGroup = (id) => POS_GROUPS.find((g) => g.id === id) || POS_GROUPS[0];

  /* The themes with sentences in them right now. Which those are changes as
     words are met, so the row is built from what is actually there rather
     than from the list of topics: a pill that starts an empty round is worse
     than no pill. */
  function sentenceThemes(pool) {
    const counts = new Map();
    for (const row of pool) {
      const key = row.theme || "other";
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id, n]) => {
        const topic = (window.TOPICS || []).find((t) => t.id === id);
        return { id, name: topic ? topic.name : "Other", n };
      });
  }

  function drawFilters() {
    drawHows();
    drawVerbKinds();
    drawAnswerIn();
    if (inRound() && !pickersOpen) { $("filters").hidden = true; return; }
    const showTense = mode() === "verbs" && !(pick && pick.kind === "drill");
    const showPos = mode() === "words" && !(pick && pick.kind === "drill") && !isNumbersPick();
    const showTheme = mode() === "sentences";
    const showGrammar = mode() === "grammar";
    const showWrite = mode() === "write";
    $("filters").hidden = !(showTense || showPos || showTheme || showGrammar || showWrite);
    if ($("filters").hidden) return;

    let label, options, current, attr;
    if (showTense) {
      label = "Tense";
      attr = "tense";
      current = tenseSet() || ["mixed"];
      options = [{ id: "mixed", name: "Mixed" }]
        .concat(Verbs.DRILL_TENSES.map((t) => ({ id: t.id, name: t.name })));
    } else if (showPos) {
      label = "Kind of word";
      attr = "pos";
      current = posSet() || ["all"];
      const pool = isWordPick() ? pickedWords() : words();
      options = POS_GROUPS
        .map((g) => ({ id: g.id, name: g.name, n: pool.filter(g.has).length }))
        .filter((o) => o.id === "all" || o.n > 0);
    } else if (showWrite) {
      label = "Level";
      attr = "writeLevel";
      current = writeLevelName();
      // Your words, then Mixed, then the levels one at a time.
      const lv = writeLevels().map((l) => ({ id: l.id, name: l.name, n: writeItems(l.id).length }));
      options = [lv[0], { id: "mixed", name: "Mixed", n: writeItems("mixed").length }].concat(lv.slice(1));
    } else if (showGrammar) {
      label = "Topic";
      attr = "grammar";
      current = grammarLesson() || grammarName() === "weak" ? grammarName() : "mixed";
      const weak = weakCount();
      options = [{ id: "mixed", name: "Mixed" }]
        .concat(weak ? [{ id: "weak", name: "Weak spots", n: weak }] : [])
        .concat(GRAMMAR.lessons.map((l) => ({ id: l.id, name: l.short })));
    } else {
      label = "About";
      attr = "subject";
      current = subjectName();
      const themes = sentenceThemes(readySentences());
      options = [{ id: "all", name: "All" }].concat(themes);
    }

    /* Twelve subjects is six rows of pills on a phone, and a full bank has
       twenty-one. So the row shows the largest few and hides the rest behind
       a More, with whatever is currently chosen always among them: a pill
       that is switched on and not on screen is a thing that looks broken. */
    const LIMIT = 8;
    const long = options.length > LIMIT + 1;
    let shown = options;
    if (long && !filtersOpen) {
      shown = options.slice(0, LIMIT);
      if (!shown.some((o) => (Array.isArray(current) ? current.includes(o.id) : o.id === current))) {
        const firstOn = options.find((o) => (Array.isArray(current) ? current.includes(o.id) : o.id === current));
        shown = shown.slice(0, LIMIT - 1).concat(firstOn || []);
      }
    }

    $("filter-label").textContent = label;
    // Several can be picked here; everywhere else the row is one choice.
    const multi = Array.isArray(current);
    $("filter-hint").hidden = !multi;
    const isOn = (id) => (multi ? current.includes(id) : id === current);
    $("filter-pills").innerHTML = shown.map((o) =>
      `<button class="pill${isOn(o.id) ? " on" : ""}" data-filter="${esc(attr)}" data-value="${esc(o.id)}"${multi ? ` aria-pressed="${isOn(o.id)}"` : ""}>`
      + `${esc(o.name)}${o.n && o.id !== "all" ? `<i>${o.n}</i>` : ""}</button>`
    ).join("")
      + (long
        ? `<button class="pill more" data-more="1">${filtersOpen ? "Fewer" : `More (${options.length - shown.length})`}</button>`
        : "");
  }

  let filtersOpen = false;

  $("filter-pills").addEventListener("click", (e) => {
    const pill = e.target.closest(".pill");
    if (!pill) return;
    if (pill.dataset.more) { filtersOpen = !filtersOpen; drawFilters(); return; }
    const attr = pill.dataset.filter, value = pill.dataset.value;
    if (attr === "tense" || attr === "pos") {
      /* Tap to add, tap again to take away; Mixed or All is everything.
         Taking away the last one leaves everything, not nothing. */
      const allId = attr === "tense" ? "mixed" : "all";
      let set = (attr === "tense" ? tenseSet() : posSet()) || [];
      if (value === allId) set = [];
      else set = set.includes(value) ? set.filter((x) => x !== value) : set.concat(value);
      state.settings[attr] = set.length ? set.join(",") : allId;
    } else {
      state.settings[attr] = value;
    }
    commit();
    // The round in progress was drawn from the old pool.
    round = null; card = null;
    drawFilters();
    updateStartBlurb();
    resetPracticeView();
  });

  /* Clearing the pick abandons whatever round is running. Nothing is lost by
     that: every card commits as it is answered, so the round is only ever a
     queue, never unsaved work. */
  $("btn-clear-pick").addEventListener("click", () => {
    pick = null;
    round = null;
    card = null;
    drawFilters();
    updateStartBlurb();
    resetPracticeView();
  });

  function resetPracticeView() {
    stopClock();
    closeGloss();
    pickersOpen = false;
    $("card").hidden = true;
    $("round-bar").hidden = true;
    $("round-end").hidden = true;
    $("round-start").hidden = false;
    drawPickerSummary();
  }

  function startRound() {
    let picked;
    if (mode() === "sentences") return startSentenceRound();
    if (mode() === "listen") return startListenRound();
    if (mode() === "grammar") return startGrammarRound();
    if (mode() === "write") return startWriteRound();
    if (isNumbersPick()) return startNumbersRound();

    /* A table picked from the Lessons screen is a standing choice and lives in
       `pick`. The starter drill is not: it is rebuilt from the tense pills on
       every round, because stashing it would mean changing the tense had no
       effect until something cleared the stash. */
    const drill = (pick && pick.kind === "drill") ? pick
      : mode() === "verbs" ? starterDrill()
      : null;

    if (drill) {
      /* A table picked from Lessons runs end to end, because running the
         table is what was asked for. The starter set is a different thing: on
         Mixed it is two hundred forms, which is not a round by anybody's
         reckoning, so it is shuffled and cut to the length already set under
         Cards per round. */
      picked = drill.starter ? variedDrill(drill.items, state.settings.roundSize) : Engine.shuffle(drill.items);
    } else {
      picked = Engine.pickRound(wordPool(), (id) => prog(id), new Date().toISOString(),
        state.settings.roundSize, {
          rankOf: TeachingOrder.rankOf,
          canIntroduce,
          ...stepRetire(),
          /* See roundAllowance. It applies whether or not new words are
             introduced first. Turning introductions off changes what the card
             looks like, not how many new words a round may take on; tying it
             to zero emptied the round completely on a bank where nothing had
             been met yet. */
          maxNew: roundAllowance(),
        });
      /* A Levels step puts what still needs work first, and fills the rest
         of the round with its words already at the target, drawn the
         ordinary way (the stalest and lowest first, retiring at
         RETIRE_LEVEL with the usual checks). So a step keeps working as a
         refresher for a level you have done, rather than running dry. */
      const room = state.settings.roundSize - picked.length;
      if (stepRetire().retireAt && room > 0) {
        const taken = new Set(picked.map((w) => w.id));
        const refresh = Engine.pickRound(wordPool().filter((w) => !taken.has(w.id)), (id) => prog(id),
          new Date().toISOString(), room, { maxNew: 0 });
        picked = picked.concat(refresh);
      }
    }
    if (!picked.length) {
      /* An empty round has three quite different causes and they need three
         different answers. The one that catches people out is the third:
         asking for a kind of word you have never met while the allowance is
         spent on words you are already working on. Saying "nothing is
         enabled" there would be simply untrue. */
      const pool = drill ? [] : wordPool();
      const enabled = pool.filter((w) => prog(w.id).enabled !== false);
      const spent = enabled.length && !roundAllowance();
      const allDone = !drill && enabled.length && retiredIn(enabled) === enabled.length;
      toast(drill ? `Nothing to drill in ${drill.name}.`
        : allDone && stepRetire().retireAt
        ? `Every word in ${filterName()} is learnt, and none is due a check yet.`
        : allDone ? `Every word in ${filterName()} is learnt. They come back now and then as a check.`
        : spent ? `Nothing here has been met yet, and no new words until some of the ones you are working on settle.`
        : enabled.length ? `Nothing to practise in ${filterName()} right now.`
        : `No words are enabled in ${filterName()}, so there is nothing to practise.`, true);
      return;
    }
    round = { queue: picked, index: 0, results: [], movers: [], drill: !!drill };
    pickersOpen = false;
    $("round-start").hidden = true;
    $("round-end").hidden = true;
    $("round-bar").hidden = false;
    nextCard();
  }

  /* A round of sentences. The same picker the words use, so sentences get the
     same weighting, the same pull on the ones that keep going wrong, and the
     same cap on how many new ones arrive at once. Rank comes from the hardest
     word in the sentence, so they arrive commonest-first too. */
  function startSentenceRound() {
    refreshPos();
    const pool = sentencePool();
    if (!pool.length) {
      toast(readySentences().length
        ? `No sentences about ${subjectLabel(subjectName()).toLowerCase()} are in reach yet.`
        : "No sentences are within reach yet. Practise some words first.", true);
      return;
    }
    const picked = Engine.pickSentenceRound(pool, (id) => Store.peekPhrase(state, id),
      new Date().toISOString(), Engine.CONFIG.SENTENCE_ROUND_SIZE, {
        maxNew: Engine.CONFIG.SENTENCE_MAX_NEW,
        rankOf: (x) => (Number.isFinite(x.rank) ? x.rank : Number.MAX_SAFE_INTEGER),
        keysOf: (x) => sentenceKeys(x.item ? x.item.es : x.es),
        boostOf: (x) => learningBoost(x.item ? x.item.es : x.es),
      });
    round = { queue: picked, index: 0, results: [], movers: [], drill: false, sentences: true };
    pickersOpen = false;
    $("round-start").hidden = true;
    $("round-end").hidden = true;
    $("round-bar").hidden = false;
    nextCard();
  }

  /* Listening. What can be listened to is what has already been learned:
     sentences you have every word for, and words you have met. Hearing a word
     for the very first time is not a test of anything, so nothing new is
     ever read out here. */
  function listenPool() {
    const sentences = readySentences()
      .map((r) => ({ kind: "sentence", id: r.item.id, es: String(r.item.es).replace(/[{}]/g, ""), en: r.item.en }))
      .filter((x) => x.es && x.en && Engine.tokenise(x.es).length <= Engine.CONFIG.LISTEN_MAX_WORDS);
    const met = words()
      .filter((w) => prog(w.id).timesSeen > 0 && prog(w.id).enabled !== false)
      .map((w) => ({ kind: "word", id: w.id, es: w.es, en: w.en.join(", ") }));
    return { sentences, words: met };
  }

  /* Mostly sentences, because a sentence is what you will actually hear, with
     single words mixed in. Whichever runs short, the other makes up the round. */
  function startListenRound() {
    const pool = listenPool();
    const size = Engine.CONFIG.LISTEN_ROUND_SIZE;
    if (!pool.sentences.length && !pool.words.length) {
      toast("Nothing to listen to yet. Practise some words first.", true);
      return;
    }
    let want = Math.min(pool.sentences.length, Math.round(size * Engine.CONFIG.LISTEN_SENTENCE_SHARE));
    const fromWords = Math.min(pool.words.length, size - want);
    want = Math.min(pool.sentences.length, size - fromWords);
    const picked = Engine.shuffle(Engine.shuffle(pool.sentences).slice(0, want)
      .concat(Engine.shuffle(pool.words).slice(0, fromWords)));
    round = { queue: picked, index: 0, results: [], movers: [], drill: false, listen: true };
    pickersOpen = false;
    $("round-start").hidden = true;
    $("round-end").hidden = true;
    $("round-bar").hidden = false;
    nextCard();
  }

  /* Grammar. A round is one topic's questions shuffled, or for Mixed, an even
     spread across every topic so a round is not all ser and estar. */
  function startGrammarRound() {
    const size = Engine.CONFIG.GRAMMAR_ROUND_SIZE;
    const picked = pickGrammarRound();
    if (!picked.length) {
      toast(grammarName() === "weak"
        ? "No weak spots: everything you have answered was right last time."
        : "No grammar questions to drill.", true);
      return;
    }
    round = { queue: picked, index: 0, results: [], movers: [], drill: true, grammar: true };
    pickersOpen = false;
    $("round-start").hidden = true;
    $("round-end").hidden = true;
    $("round-bar").hidden = false;
    nextCard();
  }

  /* Which questions a round asks. Every question is weighted by how it went
     last time (see grammarWeight in engine.js), so the ones you get wrong come
     back more. A topic round draws from that topic; Mixed from all of them,
     at most three from any one; Weak spots only from those wrong last time. */
  function pickGrammarRound() {
    const size = Engine.CONFIG.GRAMMAR_ROUND_SIZE;
    const lesson = grammarLesson();
    const all = (lesson ? [lesson] : GRAMMAR.lessons)
      .flatMap((l) => l.items.map((item) => ({ lesson: l, item })));
    const pool = grammarName() === "weak"
      ? all.filter((e) => isWeak(grammarRec(e.lesson.id, e.item)))
      : all;
    const weightOf = (e) => Engine.grammarWeight(grammarRec(e.lesson.id, e.item));
    const cap = lesson || grammarName() === "weak" ? 0 : Engine.CONFIG.GRAMMAR_TOPIC_CAP;
    return Engine.weightedDraw(pool, size, weightOf, (e) => e.lesson.id, cap);
  }

  /* ------------------------------------------------------------------
     Write it

     Whole sentences from writing.js, typed from English, at the level picked.
     Each has its own row in state.writing with the same levels as everything
     else, so the ones you get wrong come back sooner and the ones you know
     drift away. Nothing is locked: the words you have not met yet are shown
     before you start, along with anything the bank does not have.
     ------------------------------------------------------------------ */
  const WRITING = window.WRITING || { levels: [], items: [] };
  const writeLevelName = () => {
    const v = state.settings.writeLevel;
    return v === "mixed" || writeLevels().some((l) => l.id === v) ? v : "mixed";
  };

  /* Your words: every sentence in the bank, about a thousand, offered once
     you have the words for it, or all but one, which Might help then shows.
     The hand-written levels are better sentences, each with a situation, but
     there are a hundred and twenty of them; this is the one that grows with
     what you learn and never runs out. The same sentences as Sentences mode,
     but always typed from the start and with a progress book of their own. */
  const MINE = { id: "mine", name: "Your words",
    blurb: "Sentences from the bank built from the words you have met." };
  const writeLevels = () => [MINE].concat(WRITING.levels);
  function mineItems() {
    return Store.sentenceIndex(state).rows
      .filter((r) => !r.loose.length && r.needs.filter((id) => !prog(id).timesSeen).length <= 1)
      .sort((a, b) => a.rank - b.rank)
      .map((r) => ({ id: r.item.id, level: "mine", context: "", en: r.item.en, es: r.item.es, note: r.item.note || "" }));
  }
  const writeItems = (level) => (level === "mine" ? mineItems()
    : WRITING.items.filter((x) => level === "mixed" || x.level === level));

  /* What a sentence is about, for keeping a round varied: the bank words in
     it that carry meaning (nouns, verbs, adjectives, adverbs), not the glue
     every sentence shares. Cached, because a round asks of hundreds. */
  const CONTENT_POS = new Set(["noun", "verb", "adjective", "adverb"]);
  const keyCache = new Map();
  /* The part of speech of every word, built once and rebuilt only when the
     bank changes size. Building it inside sentenceKeys meant building the
     whole word list once per sentence, hundreds of times per round: 24
     seconds to start a round on a laptop, and a phone simply froze. */
  let posCache = { n: -1, pos: null, forms: null };
  // Called once as a round starts, never per sentence: building the word
  // list to see whether it has changed is itself the expensive part.
  function refreshPos() {
    const list = words();
    if (posCache.n !== list.length) {
      posCache = { n: list.length, pos: new Map(list.map((w) => [w.id, w.pos])) };
      keyCache.clear();
    }
    // Asking the store for the index rebuilds both lists to see if it is
    // stale, so it is asked once here and not once per sentence.
    posCache.forms = Store.sentenceIndex(state).forms;
  }
  function posById() {
    if (!posCache.pos) refreshPos();
    return posCache.pos;
  }
  function sentenceKeys(es) {
    if (keyCache.has(es)) return keyCache.get(es);
    const pos = posById();
    const forms = posCache.forms;
    const keys = Engine.sentenceNeeds(String(es), forms).needs
      .filter((id) => CONTENT_POS.has(pos.get(id)));
    keyCache.set(es, keys);
    return keys;
  }
  // Uses a word you are learning right now: met, not yet settled.
  const learningBoost = (es) => (sentenceKeys(es).some((id) => {
    const p = prog(id);
    return p.timesSeen > 0 && p.level < Engine.CONFIG.SETTLED_LEVEL;
  }) ? 1 : 0);

  function startWriteRound() {
    refreshPos();
    /* Spanish into English keeps its own progress: reading a sentence and
       writing it are different skills, and being good at one says little
       about the other. Same sentences, ids marked |en. */
    const toEnglish = writeAnswer() === "en";
    const pool = writeItems(writeLevelName())
      .map((x) => (toEnglish ? { ...x, id: `${x.id}|en`, baseId: x.id, toEnglish: true } : x));
    if (!pool.length) {
      toast(writeLevelName() === "mine"
        ? "No sentences in reach yet. Meet a few words first, or try Basic."
        : "Nothing to write at this level.", true);
      return;
    }
    /* Which new sentence comes first. Within a level, hand-written and
       patterned take turns; across levels on Mixed, Basic and Medium take
       turns and Hard joins a little behind. Mixed used to mean forty Basic
       sentences before anything else. */
    const LEVEL_START = { basic: 0, medium: 1, hard: 3, mine: 0 };
    const counters = {};
    const order = new Map(pool.map((x) => {
      const k = `${x.level}:${x.generated ? 1 : 0}`;
      counters[k] = (counters[k] || 0) + 1;
      const within = counters[k] * 2 + (x.generated ? 1 : 0);
      return [x.id, within * 2 + (LEVEL_START[x.level] || 0)];
    }));
    const size = Engine.CONFIG.WRITE_ROUND_SIZE;
    let queue = Engine.pickSentenceRound(pool, (id) => Store.peekWriting(state, id), new Date().toISOString(), size, {
      maxNew: Engine.CONFIG.WRITE_MAX_NEW,
      rankOf: (x) => order.get(x.id),
      keysOf: (x) => sentenceKeys(x.es),
      boostOf: (x) => learningBoost(x.es),
    });
    /* Everything started and nothing due: asked for by name, so practise the
       shakiest ones rather than say come back later. */
    if (!queue.length) {
      queue = pool.slice().sort((a, b) => Store.peekWriting(state, a.id).level - Store.peekWriting(state, b.id).level)
        .slice(0, size);
    }
    beginRound({ queue, drill: false, write: true });
  }

  /* The words that might be needed: any bank word in the answer not yet met,
     as its dictionary form so the sentence still has to be built, and the
     item's own glosses for what the bank does not have. */
  function writeHelp(item) {
    const forms = Store.sentenceIndex(state).forms;
    const byId = new Map(words().map((w) => [w.id, w]));
    const own = new Map((item.help || []).map(([es, en]) => [Engine.wordToken(es), [es, en]]));
    const out = [], seen = new Set();
    for (const t of Engine.tokenise(item.es)) {
      if (own.has(t)) {
        if (!seen.has(t)) { seen.add(t); out.push(own.get(t)); }
        continue;
      }
      const id = Engine.wordForToken(t, forms);
      if (!id || id === Engine.FREE_TOKEN || seen.has(id) || prog(id).timesSeen > 0) continue;
      const w = byId.get(id);
      if (!w) continue;
      /* A phrase only when the whole phrase is there. "me" is part of
         ¿me regala?, and offering that as help for "Me llamo Sam" was
         worse than no help at all. */
      const parts = Engine.tokenise(w.es);
      if (parts.length > 1 && !Engine.tokenise(item.es).join(" ").includes(parts.join(" "))) continue;
      seen.add(id);
      out.push([w.es, w.en[0]]);
    }
    /* The item's own glosses are written for it, so all of them are shown,
       including one for a word that is only in an alternative answer
       (decirme, for ¿Podría decirme…?), which the loop above never meets. */
    for (const [t, g] of own) if (!seen.has(t)) { seen.add(t); out.push(g); }
    return out;
  }

  /* Might help, or not. One tap hides the hints on every Write it card, and
     one tap brings them back; trying without them first is the harder and
     better exercise once the words are half known. */
  const hintsOn = () => state.settings.writeHints !== false;
  function drawHelp() {
    const el = $("card-help");
    const has = !!(card && card.help && card.help.length);
    el.hidden = !has;
    if (!has) { el.innerHTML = ""; return; }
    el.innerHTML = hintsOn()
      ? `<span class="muted">Might help:</span> ` + card.help.map(([es, en]) =>
          `<span class="hchip"><b>${esc(es)}</b> ${esc(en)}</span>`).join("")
        + `<button class="help-toggle" type="button" data-hints="off">Hide hints</button>`
      : `<button class="help-toggle" type="button" data-hints="on">Show hints</button>`;
  }
  $("card-help").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-hints]");
    if (!btn) return;
    state.settings.writeHints = btn.dataset.hints === "on";
    commit();
    drawHelp();
    $("answer").focus();
  });

  /* A card like a sentence card, always typed. Every answer the item lists is
     right, and so is anything marked right before. */
  function writeCard(item) {
    const lvl = writeLevels().find((l) => l.id === item.level);
    if (item.toEnglish) {
      const learnt = ((state.accepted || {})[item.id] || {}).en || [];
      return {
        isWrite: true, toEnglish: true, item,
        word: { id: item.id, es: item.es, note: item.note || "" },
        band: { key: "translate-en", label: `Write it · ${lvl ? lvl.name : item.level} · into English` },
        prompt: item.es,
        promptHint: item.context,
        accepted: [item.en].concat(englishVariants(item), learnt),
        reveal: item.en,
        revealContext: "",
        note: item.note || "",
        fellBack: false,
        // The Spanish words you have not met yet, glossed, so the sentence can
        // be read; the English still has to be put together.
        help: writeHelp(item),
      };
    }
    const remembered = ((state.accepted || {})[item.id] || {}).es || [];
    return {
      isWrite: true, item,
      word: { id: item.id, es: item.es, note: item.note || "" },
      band: { key: "translate", label: `Write it · ${lvl ? lvl.name : item.level}` },
      prompt: item.en,
      promptHint: item.context,
      accepted: [item.es].concat(item.alt || [], remembered),
      reveal: item.es,
      revealContext: "",
      note: item.note || "",
      fellBack: false,
      help: writeHelp(item),
    };
  }

  /* Spanish leaves the subject out when the verb already says who, so a
     sentence is right with or without one at the start: Hablo inglés, Yo
     hablo inglés. On a miss the word diff comes back as well, which is the
     useful part of getting a whole sentence wrong. */
  const SUBJECT = /^([¿¡]*)\s*(yo|tú|él|ella|usted|nosotros|nosotras|vosotros|vosotras|ellos|ellas|ustedes)\s+/i;
  const dropSubject = (t) => String(t).trim().replace(SUBJECT, "$1");

  /* English answers. Contractions are the same answer written out or not
     (I'm, I am), so both sides are expanded before comparing. And a Spanish
     third-person verb does not say who: "Va a la playa" is he, she or you
     (usted), so a patterned sentence about he or she takes any of them. */
  const CONTRACTIONS = [
    [/\bI'm\b/gi, "I am"], [/\b(you|we|they)'re\b/gi, "$1 are"], [/\b(he|she|it|that|what|there|who)'s\b/gi, "$1 is"],
    [/\b(I|you|we|they)'ve\b/gi, "$1 have"], [/\b(I|you|he|she|we|they|it)'ll\b/gi, "$1 will"],
    [/\b(I|you|he|she|we|they)'d\b/gi, "$1 would"], [/\bcan't\b/gi, "cannot"], [/\bwon't\b/gi, "will not"],
    [/\blet's\b/gi, "let us"], [/\b(\w+)n't\b/gi, "$1 not"], [/\bcan not\b/gi, "cannot"],
  ];
  const expandEnglish = (t) => CONTRACTIONS.reduce((s, [re, to]) => s.replace(re, to), String(t).replace(/[’‘]/g, "'"));
  function englishVariants(item) {
    if (!item.generated || !/^(He|She) /.test(item.en)) return [];
    const rest = item.en.replace(/^(He|She) /, "");
    // "you" takes the he/she verb form in English only for the past and the
    // modal phrases; "you goes" is not English, so present tense swaps the verb.
    const youForm = /^(goes|works|eats|has|speaks|arrives|buys|studies|watches|cooks|walks|does|sleeps|pays|reads|waits|lives|comes|plays|needs|is|asks|looks)\b/.test(rest)
      ? null : `You ${rest}`;
    return ["He", "She"].map((p) => `${p} ${rest}`).concat(youForm ? [youForm] : []);
  }
  // Every accepted answer, with its greetings swapped for the ones that mean
  // the same (INTERCHANGEABLE, in equivalents.js). The first stays first.
  const withSwaps = (list) => {
    const out = [];
    for (const t of list.flatMap((x) => Engine.swapVariants(x, window.INTERCHANGEABLE))) {
      if (!out.includes(t)) out.push(t);
    }
    return out;
  };

  function gradeWrite(typed) {
    if (card.toEnglish) {
      const res = Engine.checkAnswer(expandEnglish(typed), card.accepted.map(expandEnglish), {
        typoTolerance: state.settings.typoTolerance,
      });
      if (!res.correct && !res.almost && typed.trim()) res.diff = Engine.diffAnswer(typed, card.reveal);
      return res;
    }
    const res = Engine.checkAnswer(dropSubject(typed), withSwaps(card.accepted).map(dropSubject), {
      typoTolerance: state.settings.typoTolerance,
    });
    if (!res.correct && !res.almost && typed.trim()) res.diff = Engine.diffAnswer(typed, card.reveal);
    return res;
  }

  /* The sentence with the gap filled in. "—" means nothing goes there. */
  const fillGap = (es, option) => (option === "—"
    ? es.replace(/___\s?/, "")
    : es.replace("___", option));
  const optionLabel = (option) => (option === "—" ? "nothing" : option);

  /* A grammar question as a card. It counts as a drill, so it moves no word's
     level; what it does keep is how this question went, in state.grammar. The
     reason for the answer rides in the note slot the verdict already shows. */
  function grammarCard(entry) {
    const { lesson, item } = entry;
    const full = fillGap(item.es, item.answer);
    return {
      drill: true, grammar: true, isSentence: true,
      word: { id: null, es: full, note: item.why },
      band: { key: "grammar", label: lesson.title },
      levelLabel: "",
      fellBack: false,
      prompt: item.es,
      promptHint: item.en,
      accepted: [item.answer],
      reveal: full,
      revealContext: "",
      options: Engine.shuffle(item.options),
      answer: item.answer,
      grammarKey: grammarKey(lesson.id, item),
    };
  }

  function drawChoices(c) {
    $("choices").hidden = !c.grammar;
    if (!c.grammar) { $("choices").innerHTML = ""; return; }
    $("choices").innerHTML = c.options.map((o, i) => {
      const label = optionLabel(o);
      return `<button class="btn choice${label.length > 14 ? " long" : ""}" type="button" data-choice="${esc(o)}"`
        + ` aria-keyshortcuts="${i + 1}">${esc(label)}</button>`;
    }).join("");
  }

  function choose(option) {
    if (!card || !card.grammar || !$("verdict").hidden) return;
    const right = option === card.answer;
    $("choices").hidden = true;
    // A second look does not count: the answer was shown a minute ago.
    if (!round.review) {
      if (!state.grammar) state.grammar = {};
      state.grammar[card.grammarKey] = Engine.recordGrammar(state.grammar[card.grammarKey], right,
        new Date().toISOString());
      commit();
    }
    applyAndShow({ correct: right, almost: false, matched: right ? option : null, near: false,
      reason: null, diff: null, sibling: null, equivalent: false }, option);
  }

  $("choices").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-choice]");
    if (btn) choose(btn.dataset.choice);
  });

  // On a keyboard, 1 to 4 pick the choices in the order they are shown.
  document.addEventListener("keydown", (e) => {
    if (!card || !card.grammar || !$("verdict").hidden || $("card").hidden) return;
    const n = Number(e.key);
    if (n >= 1 && n <= card.options.length) { e.preventDefault(); choose(card.options[n - 1]); }
  });

  /* A listening card, dressed like any other so the practice screen draws it
     without special cases: the answer is the Spanish that was read, and the
     English waits for the verdict. */
  function listenCard(item) {
    const n = Engine.tokenise(item.es).length;
    return {
      listen: true,
      isSentence: item.kind === "sentence",
      word: { id: item.id, es: item.es, note: "" },
      band: Engine.BANDS.listen,
      levelLabel: item.kind === "sentence" ? "a sentence" : "a word",
      fellBack: false,
      prompt: "",
      promptHint: `Type what you hear \u00b7 ${n} ${n === 1 ? "word" : "words"}`,
      accepted: [item.es],
      reveal: item.es,
      revealContext: item.en,
    };
  }

  /* Whether answers in this round move anything. Drills and listening never
     do, and neither does a second look at what was just missed: the answer
     was on screen a minute ago, so getting it right now proves little. */
  /* A card about one word from the bank, as against a drill, a grammar
     question, a sentence or something read aloud. Only these have a chunk or
     a memory hook. */
  const isWordCard = (c) => !!(c && c.word && c.word.id && !c.drill && !c.listen && !c.grammar && !c.isSentence && !c.isWrite);

  /* The everyday phrase a word lives in, from chunks.js: the Spanish with the
     braces off, the form to pick out, and the English. */
  function chunkFor(word) {
    const c = word && (window.CHUNKS || {})[word.id];
    if (!c) return null;
    const m = /\{([^}]+)\}/.exec(c[0]);
    return { es: c[0].replace(/[{}]/g, ""), target: m ? m[1] : "", en: c[1] };
  }

  const practiceOnly = (c = card) => !!(round && round.review) || !!(c && (c.drill || c.listen));

  /* "I know this". Only on a word card that is a real question: not the
     teaching card, not a drill, a sentence or a second look. Pressed, it
     says what it will do; answer right and the word jumps ahead a stage. */
  const canBeSure = (c) => !!(c && !round.review && !c.intro && !c.drill && !c.listen && !c.isSentence && !c.isWrite
    && c.word && c.word.id && ["recognition", "production", "cloze"].includes(c.band.key));
  function drawSure() {
    const btn = $("btn-sure");
    btn.hidden = !canBeSure(card);
    btn.setAttribute("aria-pressed", card && card.sure ? "true" : "false");
    btn.textContent = card && card.sure ? "Right = jump ahead" : "I know this";
  }
  $("btn-sure").addEventListener("click", () => {
    if (!canBeSure(card) || !$("verdict").hidden) return;
    card.sure = !card.sure;
    drawSure();
  });
  // Pressing it while typing should not fold the phone keyboard away.
  for (const type of ["pointerdown", "mousedown"]) {
    $("btn-sure").addEventListener(type, (e) => e.preventDefault());
  }

  function nextCard() {
    if (!round || round.index >= round.queue.length) return endRound();
    const item = round.queue[round.index];
    // A drill item is already a card; a word or a sentence has to be built.
    delete $("talk").dataset.spoken;
    card = round.talk ? talkCard(item)
      : round.listen ? listenCard(item)
      : round.write ? writeCard(item)
      : round.grammar ? grammarCard(item)
      : round.numbers ? numberCard(item)
      : round.drill ? drillCard(item)
      : round.sentences
      ? Engine.sentenceCard(item.item, Store.peekPhrase(state, item.id), {
          distractors: Store.tileDistractors(state, item.item, item.needs,
            (id) => prog(id), Engine.CONFIG.TILE_DISTRACTORS),
        })
      : Engine.buildCard(item, prog(item.id), sentencesFor, {
          /* A second look asks; it does not teach the word all over again.
             Whether new words are shown first at all is Pace's business
             (Brisk turns it off). There used to be a checkbox for it as
             well, two controls for one thing; the old setting is still in
             saved state and simply no longer read. */
          introduce: !round.review,
          // Today's session runs the ordinary way, like every other filter.
          direction: todayRun ? "both" : wordsAnswer(),
        });
    lastResult = null;
    cardBefore = practiceOnly() ? null : JSON.parse(JSON.stringify(cardProgress(card)));
    // "I know this" pressed on the teaching card carries over to the question.
    card.sure = !!(round.sureIds && card.word && round.sureIds.delete(card.word.id));
    drawSure();
    retypes = 0;

    $("card-band").textContent = card.band.label + (card.fellBack ? " (no sentence yet)" : "")
      + (round.review ? " · second look" : "")
      + (round.today && todayRun ? ` · today ${todayRun.step + 1} of ${TODAY_STEPS.length}` : "");
    // A word you have not met is always at L1, so saying so tells nobody
    // anything; the level appears once it starts meaning something.
    $("card-level").textContent = round.drill || round.listen ? card.levelLabel
      : (card.intro && !card.relearn) ? ""
      : `L${cardProgress(card).level}`;
    const shown = spanishPrompt(card);
    closeGloss();
    // A cloze sentence is context around the blank, so its words can be
    // tapped; any other prompt is the question itself and cannot.
    $("card-prompt").innerHTML = (card.band.key === "cloze" || card.grammar
      ? tappable(card.prompt)
      : esc(card.prompt)) + sayButton(shown);
    $("card-prompt").hidden = !!card.listen;
    $("listen").hidden = !card.listen;
    drawTalk(false);
    $("card-hint").textContent = card.band.key === "cloze"
      ? card.promptHint
      : (card.promptHint ? card.promptHint : "");
    $("card-hint").hidden = !$("card-hint").textContent;
    // On a verb card the hint is the English to answer, so it is not a hint;
    // the dictionary meaning stays small beside it.
    const sayThis = !!(card.drill && card.english);
    $("card-hint").classList.toggle("say-this", sayThis);
    if (sayThis) {
      $("card-hint").innerHTML = `Say \u201c${esc(card.english)}\u201d (${esc(card.tenseShown)})`
        + `<span class="hint-gloss"> \u00b7 ${esc(card.gloss)}</span>`;
    }
    // Write it: the words you may not have yet, before you try.
    drawHelp();
    const t = card.target;
    $("card-target").innerHTML = t
      ? `<span class="tchip"><i>Person</i><b>${esc(t.person)}</b><em>(${esc(t.personEn)})</em></span>`
        + `<span class="tchip"><i>Tense</i><b>${esc(t.tense.toLowerCase())}</b></span>`
        + (t.kind ? `<span class="tchip kind-${/^regular|form is regular/.test(t.kind) ? "reg" : "irr"}"><i>Verb</i><b>${esc(t.kind)}</b></span>` : "")
      : "";
    $("card-target").hidden = !t;

    // Three things can occupy the bottom of the card, and only ever one: the
    // teaching block, the tile tray, or the answer box.
    drawTeach(card);
    drawBuild(card);
    const building = card.band.key === "build";
    drawChoices(card);
    $("answer-form").hidden = !!card.intro || building || !!card.grammar;
    $("accents").hidden = !SPANISH_BACK.has(card.band.key) || (card.numbers && card.dir !== "write");
    // Not on a listening card: the phone would transcribe its own voice.
    stopHearing();
    // Nor on a number: the recogniser would write the digits down for you.
    $("btn-mic").hidden = !Recogniser || !!card.listen || !!card.numbers || mode() === "listen";
    $("card").classList.toggle("teaching", !!card.intro);
    $("card").classList.toggle("building", building);

    $("answer").value = "";
    $("answer").disabled = false;
    $("btn-submit").disabled = false;
    $("verdict").hidden = true;
    $("card").classList.remove("correct", "almost", "wrong");
    $("card").hidden = false;
    drawPickerSummary();
    startClock();
    $("round-count").textContent = `${round.index + 1} / ${round.queue.length}`;
    $("round-fill").style.width = `${(round.index / round.queue.length) * 100}%`;
    (card.intro ? $("btn-got")
      : card.band.key === "build" ? $("btn-build-check")
      : card.grammar ? $("choices").querySelector(".choice")
      : $("answer")).focus();
    // A listening card is nothing without its sound, so it always plays. Any
    // other card reads its Spanish only if reading aloud is on.
    if (card.listen) sayListen(card.say || card.reveal);
    else if (shown) autoSay(shown);
    window.__card = card;   // handy for debugging and for the UI test
  }

  /* The teaching card. Everything the learner needs in one go: the word, what
     it means, how to say it, the note, and a sentence with the word still in
     place rather than blanked out. */
  function drawTeach(c) {
    $("teach").hidden = !c.intro;
    if (!c.intro) return;

    /* A word shown for the second time needs to say why, or it looks like the
       app has forgotten you have met it. The miss count is the honest reason
       and is the whole of what the lapse counter is for. */
    const misses = c.relearn ? prog(c.word.id).lapses || 0 : 0;
    $("teach-why").textContent = c.relearn
      ? `Missed ${misses} ${misses === 1 ? "time" : "times"} in a row without coming good, so here it is again.`
      : "";
    $("teach-why").hidden = !c.relearn;

    $("teach-meaning").textContent = c.reveal;

    // The phrase comes before the notes: it is the thing to take away.
    const chunk = chunkFor(c.word);
    $("teach-chunk").hidden = !chunk;
    if (chunk) {
      $("teach-chunk-es").innerHTML = tappable(chunk.es, chunk.target);
      $("teach-chunk-en").textContent = chunk.en;
      $("btn-say-chunk").dataset.say = chunk.es;
      $("btn-say-chunk").hidden = !Speech.supported;
    }
    const hook = Store.hookFor(state, c.word.id);
    $("teach-hook").textContent = hook ? `Your hook: ${hook}` : "";
    $("teach-hook").hidden = !hook;

    // Which sense, where the English alone would fit another word too.
    $("teach-sense").textContent = c.word.sense ? `The ${c.word.sense} one.` : "";
    $("teach-sense").hidden = !c.word.sense;

    $("teach-say").textContent = Pronounce.isTricky(c.word.es)
      ? `Say it: ${Pronounce.respell(c.word.es)}`
      : "";
    $("teach-say").hidden = !$("teach-say").textContent;

    $("teach-note").textContent = c.word.note || "";
    $("teach-note").hidden = !c.word.note;

    /* An example that only repeats the chunk ("Yo tengo hambre." under
       "tengo hambre") is the same thing twice, so it gives way. */
    const echo = (() => {
      if (!chunk || !c.example) return false;
      const ex = Engine.tokenise(c.example.es), ch = Engine.tokenise(chunk.es);
      return ex.length <= ch.length + 1 && ch.every((t) => ex.includes(t));
    })();
    if (c.example && !echo) {
      // The word is picked out of the sentence so the eye lands on it.
      $("teach-es").innerHTML = tappable(c.example.es, c.example.target);
      $("teach-en").textContent = c.example.en;
      $("btn-say-example").dataset.say = c.example.es;
      $("btn-say-example").hidden = !Speech.supported;
      $("teach-example").hidden = false;
    } else {
      $("teach-example").hidden = true;
    }

    // Said out loud because it changes how the card is read: this is not a
    // word to nod at and forget, it is the answer to the next question.
    $("teach-then").hidden = false;
  }

  /* The tile builder. `placed` is the answer being assembled; the tray is
     everything not yet placed. Tapping moves a tile between the two, which is
     the whole interaction. */
  let placed = [];

  function drawBuild(c) {
    const on = c.band.key === "build";
    $("build").hidden = !on;
    if (!on) { placed = []; return; }
    placed = [];
    renderTiles();
  }

  function renderTiles() {
    const inUse = new Set(placed.map((t) => t.key));
    $("build-line").innerHTML = placed.length
      ? placed.map((t) => `<button class="tile placed" data-key="${esc(t.key)}">${esc(t.text)}</button>`).join("")
      : '<span class="muted small">Your answer goes here.</span>';
    $("build-tray").innerHTML = card.tiles
      .filter((t) => !inUse.has(t.key))
      .map((t) => `<button class="tile" data-key="${esc(t.key)}">${esc(t.text)}</button>`).join("");
    $("btn-build-check").disabled = !placed.length;
  }

  $("build-tray").addEventListener("click", (e) => {
    const tile = e.target.closest(".tile");
    if (!tile || !card || card.band.key !== "build") return;
    const found = card.tiles.find((t) => t.key === tile.dataset.key);
    if (found) { placed.push(found); renderTiles(); }
  });

  $("build-line").addEventListener("click", (e) => {
    const tile = e.target.closest(".tile");
    if (!tile) return;
    placed = placed.filter((t) => t.key !== tile.dataset.key);
    renderTiles();
  });

  $("btn-build-clear").addEventListener("click", () => { placed = []; renderTiles(); });

  $("btn-build-check").addEventListener("click", () => {
    if (!card || card.band.key !== "build" || !placed.length) return;
    const typed = placed.map((t) => t.text).join(" ");
    applyAndShow(Engine.checkSequence(placed.map((t) => t.text), card.tileAnswer), typed);
  });

  /* Met, not answered: the word is marked seen so it is not introduced
     again, and nothing else about it moves.

     Then the same word goes straight back into the queue, one place along, so
     it is asked while it is still on the screen behind your eyes. Being shown
     a word and tested on it twenty cards later is two unrelated events; being
     shown it and asked immediately is the pair that makes it stick. The word
     is not removed from anywhere else, so it still comes round again later on
     its own weight, which is where the actual remembering happens. */
  /* The teaching card's other button: skip the lesson, be asked straight away,
     and if the answer is right, jump the word ahead as "I know this" would. */
  $("btn-know").addEventListener("click", () => {
    if (!card || !card.intro) return;
    if (!round.sureIds) round.sureIds = new Set();
    round.sureIds.add(card.word.id);
    $("btn-got").click();
  });

  $("btn-got").addEventListener("click", () => {
    if (!card || !card.intro) return;
    const id = card.word.id;
    state.progress[id] = Engine.applyResult(progWrite(id), "seen", new Date().toISOString()).progress;
    commit();
    round.results[round.index] = { id, outcome: "seen" };
    round.queue.splice(round.index + 1, 0, card.word);
    round.index += 1;
    nextCard();
  });

  /* The numbers drill (numbers.js): a pick of its own under Words, reached
     from its step in A1, with one record in state.drills under "numbers".
     Its cards are drill cards, so no word's level moves. */
  const NUMBERS_KEY = "numbers";
  const NUMBERS_PICK = { kind: "numbers", id: "numbers", name: "Numbers" };
  const isNumbersPick = () => !!(pick && pick.kind === "numbers");
  function numbersStanding() {
    const rec = (state.drills || {})[NUMBERS_KEY];
    const recent = rec ? rec.recent : "";
    const right = (recent.match(/1/g) || []).length;
    const need = Engine.DRILL_RECENT * 0.9;
    return { right, tried: recent.length, need, done: recent.length >= Engine.DRILL_RECENT && right >= need };
  }

  function startNumbersRound() {
    const queue = Numbers.round(state.settings.roundSize, { canHear: Speech.supported });
    round = { queue, index: 0, results: [], movers: [], drill: true, numbers: true };
    pickersOpen = false;
    $("round-start").hidden = true;
    $("round-end").hidden = true;
    $("round-bar").hidden = false;
    nextCard();
  }

  /* One number, one way round. Hear is a listening card, so the practice
     screen hides the prompt and plays it; `say` is what it reads out, since
     the answer it wants is digits. */
  function numberCard(item) {
    const words = Numbers.spell(item.n), digits = Numbers.digits(item.n);
    const base = { drill: true, numbers: true, dir: item.dir, item,
      word: { id: null, es: words, note: "" }, levelLabel: "", target: null, fellBack: false,
      english: "", gloss: "" };
    if (item.dir === "write") {
      return { ...base, band: { key: "drill", label: "Numbers · in words" },
        prompt: digits, promptHint: "Write it in Spanish words",
        accepted: Numbers.spellings(item.n), reveal: words, revealContext: "" };
    }
    if (item.dir === "hear") {
      return { ...base, listen: true, band: { key: "numbers", label: "Numbers · heard" },
        prompt: "", promptHint: "Type the number you hear, in digits",
        accepted: [digits], reveal: digits, say: words, revealContext: words };
    }
    return { ...base, band: { key: "numbers", label: "Numbers · in digits" },
      prompt: words, promptHint: "Write it in digits",
      accepted: [digits], reveal: digits, revealContext: words };
  }

  /* A conjugation dressed as a card, so the practice screen does not need to
     know the difference. The answer comes straight off the table in verbs.js,
     so the drill can only ever ask what the lesson already teaches. */
  function drillCard(item) {
    /* "hablar, yo, present" is only a question if you already know what yo
       does to a verb, which is the thing being drilled. So the card asks in
       English where it can: hablar, and under it "I talk". Where it cannot,
       for the preterite and the subjunctive, it at least spells out who yo
       is rather than leaving the pronoun to speak for itself. */
    // The tables translate the él form as he; it is just as much she.
    const english = item.english && item.personLabel.startsWith("él")
      ? item.english.replace(/^he /, "he / she ")
      : item.english;
    const tense = String(item.tenseName || "").toLowerCase();
    return {
      drill: true,
      word: { id: null, es: item.answer, note: item.note || "" },
      band: { key: "drill", label: "Verb ending" },
      // Who and when get their own labelled row under the verb, rather than
      // being squeezed into the corner and the hint where nobody reads them.
      levelLabel: "",
      target: { person: item.personLabel, personEn: item.personShort, tense: item.tenseName,
        kind: item.kind || Verbs.drillKind(item.infinitive).label,
        tenseId: item.tenseId || null, infinitive: item.infinitive },
      fellBack: false,
      prompt: item.infinitive,
      // What to say, in English, first: "he / she lived (preterite)".
      promptHint: english ? `Say \u201c${english}\u201d (${tense}) \u00b7 ${item.gloss}` : item.gloss,
      accepted: [item.answer],
      reveal: item.answer,
      revealContext: "",
      english: english || "",
      gloss: item.gloss,
      tenseShown: tense,
    };
  }

  $("btn-listen-play").addEventListener("click", () => { if (card && card.listen) sayListen(card.say || card.reveal); });
  $("btn-listen-slow").addEventListener("click", () => { if (card && card.listen) sayListen(card.say || card.reveal, true); });

  /* The accent keys. Pressing one must not take focus off the box, or on a
     phone the keyboard folds away between every letter. Cancelling the press
     keeps the focus where it is; the click still arrives and does the typing.
     Both events, because not every browser takes the hint from the first. */
  for (const type of ["pointerdown", "mousedown"]) {
    $("accents").addEventListener(type, (e) => {
      if (e.target.closest(".key")) e.preventDefault();
    });
  }
  /* Saying the answer instead of typing it.

     The browser does the listening; there is no service of ours behind this
     and nothing to set up. It only exists where the browser offers it (Chrome
     and Safari do, Firefox does not), so the key stays hidden unless it would
     work, and the audio goes to whoever makes the browser, which the menu
     says rather than leaving it to be discovered.

     What is heard goes into the box and stops there. It is not submitted:
     recognisers mishear, and being marked wrong for what the phone thought
     you said is worse than having no microphone at all. Read it, fix it if
     it needs fixing, press Check. */
  const Recogniser = window.SpeechRecognition || window.webkitSpeechRecognition;
  let hearing = null;
  // Spain first, then the nearest things a browser might have instead.
  const SPOKEN = ["es-ES", "es-419", "es-MX", "es-US", "es-CO"];
  $("mic-note").hidden = !Recogniser;

  let hearKey = null;
  function stopHearing() {
    if (hearing) { try { hearing.abort(); } catch (e) { /* already stopped */ } }
    hearing = null;
    if (hearKey) hearKey.classList.remove("on");
    hearKey = null;
  }

  /* Into the practice answer box by default, added to whatever is in it. The
     level test passes its own box and key, `fresh` so that saying it again
     replaces the last go rather than adding to it, and `onBlocked` to hear
     about a microphone that is not allowed. */
  function hear(langs, opts = {}) {
    const box = opts.box || $("answer");
    const key = opts.key || $("btn-mic");
    const rec = new Recogniser();
    rec.lang = langs[0];
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    const before = opts.fresh ? "" : box.value;
    rec.onresult = (ev) => {
      let said = "";
      for (let i = 0; i < ev.results.length; i++) said += ev.results[i][0].transcript;
      box.value = (before ? before + " " : "") + said.trim();
    };
    rec.onerror = (ev) => {
      // A language this browser has no model for: try the next nearest.
      if (ev.error === "language-not-supported" && langs.length > 1) {
        hearing = null;
        hear(langs.slice(1), opts);
        return;
      }
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        toast("The microphone is blocked for this site. Allow it in the browser's settings to say answers.", true);
        if (opts.onBlocked) opts.onBlocked();
      } else if (ev.error !== "aborted" && ev.error !== "no-speech") {
        toast("Could not hear that. Try again, or type it.", true);
      }
    };
    rec.onend = () => { if (hearing === rec) stopHearing(); };
    hearing = rec;
    hearKey = key;
    key.classList.add("on");
    try { rec.start(); } catch (e) { stopHearing(); }
  }

  $("accents").addEventListener("click", (e) => {
    const key = e.target.closest(".key");
    const box = $("answer");
    if (!key || box.disabled) return;
    if (key.id === "btn-mic") {
      if (hearing) stopHearing(); else if (Recogniser) hear(SPOKEN);
      return;
    }
    const at = box.selectionStart ?? box.value.length;
    box.setRangeText(key.dataset.ch, at, box.selectionEnd ?? at, "end");
    box.focus();
  });

  $("answer-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!card || !$("verdict").hidden) return;
    // An empty box on a second go is a mis-hit Enter, not an answer.
    if (retypes && !$("answer").value.trim()) return;
    grade($("answer").value);
  });

  function grade(typed) {
    if (card.isWrite) { applyAndShow(gradeWrite(typed), typed); return; }
    if (card.numbers) {
      const g = Numbers.grade(card.item, typed);
      applyAndShow({ correct: g.correct, almost: g.almost, matched: g.correct ? card.reveal : null, near: false,
        reason: null, diff: null, sibling: null, equivalent: false, numberNote: g.reason }, typed);
      return;
    }
    if (card.listen) {
      applyAndShow(Engine.checkHeard(typed, card.reveal, {
        typoTolerance: state.settings.typoTolerance,
      }), typed);
      return;
    }
    applyAndShow(Engine.checkAnswer(typed, card.isSentence ? withSwaps(card.accepted) : card.accepted, {
      typoTolerance: state.settings.typoTolerance,
      /* The other Spanish words that answer the same English prompt. A drill
         answer comes off a conjugation table and has no word behind it, so
         there is nothing to be a sibling of. */
      siblings: card.drill || card.isSentence || card.isWrite ? [] : Store.siblingsOf(words(), card.word.id),
    }), typed);
  }

  /* What the three verdicts are called, and the class each one puts on the
     card so the stylesheet can colour the whole block at once. */
  const VERDICT = {
    correct: { chip: "Correct", tone: "good" },
    almost: { chip: "Almost", tone: "warn" },
    wrong: { chip: "Not quite", tone: "bad" },
  };

  const WHY = {
    article: "an article apart",
    infinitive: "the infinitive apart",
    spelling: "a letter out",
    slip: "counted as a slip, so the level holds",
    order: "the right words, the wrong way round",
    words: "the right number of words, not the right ones",
    length: "not the right number of words",
  };

  /* A sibling answer is not a misspelling and saying "a letter out" would be
     a lie about it: the word typed is a real answer to the prompt, just not
     the sense this card wanted. Both tags go in the line, because the pair is
     the thing worth learning and this is the moment it lands. */
  function whySense(res) {
    const mine = card.word && card.word.sense;
    const theirs = res.sibling && res.sibling.sense;
    if (!res.sibling) return "close";
    const left = theirs ? `${res.sibling.es} is ${theirs}` : `${res.sibling.es} means that too`;
    return mine ? `${left} · this one is ${mine}` : left;
  }

  /* The diff comes out of the engine as ops; the markup is this file's
     business. The answer's own words are shown, with what was added struck
     out, what was left out underlined, and a misspelt word carrying a mark
     on the letters to look at. */
  const DIFF = {
    same: (o) => esc(o.text),
    extra: (o) => `<s class="d-extra">${esc(o.text)}</s>`,
    missing: (o) => `<ins class="d-missing">${esc(o.text)}</ins>`,
    changed: (o) => `<span class="d-changed">${esc(o.head)}<mark>${esc(o.fix)}</mark>${esc(o.tail)}</span>`,
  };
  const renderDiff = (ops) => ops.map((o) => (DIFF[o.op] || DIFF.same)(o)).join(" ");

  function applyAndShow(res, typed) {
    stopClock();
    if (card.talk) drawTalk(true);
    drawFlag();
    const id = card.word.id;
    let outcome = res.correct ? "correct" : res.almost ? "almost" : "wrong";
    // A second go can only improve the card. Someone who stops to fix a
    // near miss should never end up worse off for having bothered.
    if (retypes && outcome === "wrong") outcome = "almost";
    /* A Verb endings answer counts towards the Levels tab: first tries only,
       not a second look at what was missed a minute ago, and not a grammar
       question, which has its own record. */
    if (card.drill && card.target && card.target.tenseId && !card.grammar && !round.review && !retypes) {
      const kind = Verbs.drillKind(card.target.infinitive).regular ? "regular" : "irregular";
      if (!state.drills) state.drills = {};
      const at = new Date().toISOString(), right = outcome === "correct";
      /* Once for the tense overall, and once for each level the verb counts
         towards: an A1 verb counts for A1 and every level above it, a B1 verb
         only for B1 and B2. So an A1 step is measured on A1 verbs alone, and
         a hard verb missed in free practice does not hold it back. */
      /* And once more under "both", whatever the kind: a step that asks for
         both regular and irregular is measured on one record of thirty, not
         thirty of each, which would be twice the work to prove the same. */
      for (const scope of [""].concat(verbScopes(card.target.infinitive))) {
        for (const k of [kind, "both"]) {
          const key = `${card.target.tenseId}|${k}${scope ? `|${scope}` : ""}`;
          state.drills[key] = Engine.recordDrill(state.drills[key], right, at);
        }
      }
    }

    // The numbers drill keeps one record, the last thirty first tries.
    if (card.numbers && !round.review && !retypes) {
      if (!state.drills) state.drills = {};
      state.drills[NUMBERS_KEY] = Engine.recordDrill(state.drills[NUMBERS_KEY], outcome === "correct",
        new Date().toISOString());
    }

    /* A drill has no word behind it, so there is no level to move. Keeping
       conjugations out of the mastery model is deliberate: a word's level
       means how well that word is known, and diluting it with endings drilled
       off a table would make it mean nothing. */
    /* Listening is kept out for the same reason: hearing a word and knowing it
       are different things, and a level should only mean the second. */
    const applied = practiceOnly()
      ? { result: outcome, held: false, movedUp: false, movedDown: false,
          levelBefore: null, levelAfter: null, bandChanged: false }
      : (() => {
          const row = bookWrite(card)(state, id);
          Object.keys(row).forEach((k) => { delete row[k]; });
          Object.assign(row, cardBefore);
          const a = Engine.applyResult(row, outcome, new Date().toISOString());
          /* Sure, and right: on to the start of the next stage rather than
             one level up. Wrong costs no more than it would have anyway. */
          if (card.sure && outcome === "correct") {
            const to = Math.max(a.progress.level, Engine.jumpAhead(cardBefore.level));
            a.jumped = to > a.progress.level;
            a.progress.level = to;
            a.levelAfter = to;
            a.movedUp = to > a.levelBefore;
            a.held = false;
            a.bandChanged = Engine.bandForLevel(a.levelBefore).key !== Engine.bandForLevel(to).key;
          }
          Object.assign(row, a.progress);
          commit();
          return a;
        })();

    lastResult = { id, outcome, applied, typed, res };
    // Keyed by position rather than pushed, so re-grading the same card
    // replaces its result instead of counting the card twice.
    round.results[round.index] = { id, outcome };
    // Same for the movers: keep only where this word ended up.
    round.movers = round.movers.filter((m) => m.id !== id);
    if (!card.drill && (applied.movedUp || applied.movedDown)) {
      round.movers.push({
        id, up: applied.movedUp, es: card.word.es,
        from: applied.levelBefore, to: applied.levelAfter,
        bandChanged: applied.bandChanged,
      });
    }

    $("verdict-chip").textContent = VERDICT[outcome].chip;
    $("verdict-chip").className = "chip " + VERDICT[outcome].tone;
    // The card carries the result as a class so the stylesheet can colour
    // the verdict block and pick the mascot's face; no other JS knows
    // anything about how the answer is drawn.
    $("card").classList.toggle("correct", outcome === "correct");
    $("card").classList.toggle("almost", outcome === "almost");
    $("card").classList.toggle("wrong", outcome === "wrong");

    let detail = "";
    /* Right, and not the word this card is teaching. Saying so is the whole
       reason for accepting it: the answer was correct and there is still
       something to learn from the card. */
    if (outcome === "correct" && res.equivalent) {
      detail = `also right \u00b7 this one is "${card.reveal}"`;
    }
    else if (outcome === "correct" && res.near) detail = "accepted with typo tolerance";
    else if (outcome === "almost") {
      detail = res.reason === "sense" ? whySense(res) : (WHY[res.reason] || "close");
    }
    else if (outcome === "wrong" && typed.trim()) detail = `you typed "${typed.trim()}"`;
    // For a choice, the choice is what was "typed", and saying so is enough.
    if (card.grammar) detail = outcome === "correct" ? "" : `you chose "${optionLabel(typed)}"`;
    // How much of it came through says more about listening than a verdict does.
    if (card.numbers) {
      detail = outcome === "correct" ? ""
        : [typed.trim() ? `you typed "${typed.trim()}"` : "", res.numberNote].filter(Boolean).join(" \u00b7 ");
    } else if (card.listen) {
      detail = res.of ? `${res.heard} of ${res.of} ${res.of === 1 ? "word" : "words"}` : "";
      if (res.near) detail += " · accepted with typo tolerance";
    }
    if (applied.jumped) detail += `${detail ? " · " : ""}jumped ahead`;
    else if (card.sure && outcome !== "correct") detail += `${detail ? " · " : ""}not this time, so no jump`;
    if (applied.movedUp) detail += `${detail ? " · " : ""}L${applied.levelBefore} to L${applied.levelAfter}`;
    if (applied.movedDown) detail += `${detail ? " · " : ""}dropped to L${applied.levelAfter}`;
    if (applied.held) detail += `${detail ? " · " : ""}holding at L${applied.levelAfter}`;
    if (outcome === "correct" && !applied.movedUp && Engine.isBoundaryLevel(applied.levelBefore)) {
      detail += `${detail ? " · " : ""}one more in a row to move up a band`;
    }
    $("verdict-detail").textContent = detail;

    $("verdict-diff").innerHTML = res.diff ? renderDiff(res.diff) : "";
    $("verdict-diff").hidden = !res.diff;

    // The answer is tappable when it is Spanish of more than one word: a
    // sentence, a phrase, or what a listening card read out.
    const spanishAnswer = askedFor(card) === "es" && /\s/.test(String(card.reveal).trim());
    if (spanishAnswer) $("verdict-answer").innerHTML = tappable(card.reveal);
    else $("verdict-answer").textContent = card.reveal;
    const spoken = spanishOf(card);
    $("btn-say-answer").dataset.say = spoken || "";
    $("btn-say-answer").hidden = !Speech.supported || !spoken;
    // A listening card's English was never on screen; this is where it lands.
    $("verdict-en").textContent = card.listen && !card.numbers ? card.revealContext : "";
    $("verdict-en").hidden = !card.listen || !!card.numbers;

    /* How to say it, but only where the spelling would mislead an English
       reader. "MEH-sah" under mesa is noise; "HWEH-behs" under jueves is the
       whole point. */
    const spanish = card.band.key === "recognition" ? card.word.es : card.reveal;
    $("verdict-say").textContent = !card.isSentence && !card.isWrite && Pronounce.isTricky(spanish)
      ? `Say it: ${Pronounce.respell(spanish)}`
      : "";
    $("verdict-say").hidden = !$("verdict-say").textContent;

    if (card.band.key === "cloze") $("verdict-context").innerHTML = tappable(card.revealContext);
    else $("verdict-context").textContent = card.listen && !card.numbers ? "" : card.revealContext || "";
    $("verdict-context").hidden = (card.listen && !card.numbers) || !card.revealContext;
    /* A drill's answer, spelt out as the same labelled rows the word pop-up
       uses: which person, which tense, and what it means in English. */
    const t = card.target;
    $("verdict-rows").innerHTML = t
      ? [["Person", `${t.person} (${t.personEn})`], ["Tense", t.tense.toLowerCase()]]
          .concat(t.kind ? [["Verb", t.kind]] : [])
          .concat(card.english ? [["In English", card.english]] : [])
          .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")
      : "";
    $("verdict-rows").hidden = !t;

    const note = card.word.note;
    $("verdict-note").textContent = note || "";
    $("verdict-note").hidden = !note;

    /* The word in its phrase, once it has been answered: seeing tengo hambre
       after typing hambre is the second meeting that makes it stick. A set
       phrase is its own chunk, so it has none. */
    const chunk = isWordCard(card) ? chunkFor(card.word) : null;
    $("verdict-chunk").hidden = !chunk;
    if (chunk) {
      $("verdict-chunk-es").innerHTML = tappable(chunk.es, chunk.target);
      $("verdict-chunk-en").textContent = chunk.en;
      $("btn-say-verdict-chunk").dataset.say = chunk.es;
      $("btn-say-verdict-chunk").hidden = !Speech.supported;
    }
    drawHook(outcome);

    // The override makes sense on anything short of a clean pass, and only
    // when something was actually typed.
    // Nothing to override on a drill: there is no level for it to change.
    const scored = !card.drill && !card.listen && !!typed.trim();
    $("btn-override").hidden = !scored || outcome === "correct";
    /* Two different claims, kept apart. Also right says what you typed is
       correct, so it counts and is remembered. Just a slip says you knew it
       and typed it wrong: that holds the level, as an almost does, and
       remembers nothing, so a moment's slip neither costs the word a level
       nor earns it one, and the wrong spelling is never accepted later. */
    $("btn-slip").hidden = !scored || outcome !== "wrong";
    // On an amber card the second go is the point, so it takes the primary
    // button and Next steps back.
    $("btn-retry").hidden = outcome !== "almost";
    $("btn-next").classList.toggle("primary", outcome !== "almost");

    /* The box and the Check button have done their job and are now a hundred
       pixels of disabled controls between the question and the Next button.
       On a phone that is the difference between reading the verdict and
       scrolling to it. The tile tray already went this way; what you typed is
       in the verdict line anyway. Type it again puts the box back. */
    stopHearing();
    $("answer").disabled = true;
    $("btn-submit").disabled = true;
    $("answer-form").hidden = true;
    $("build").hidden = true;
    $("verdict").hidden = false;
    $("btn-sure").hidden = true;   // answered: the choice has been made
    (outcome === "almost" ? $("btn-retry") : $("btn-next")).focus();
    /* Spanish the card has not yet read out, read now: the answer to a card
       that asked for it, or a drill's conjugated form, which is not the
       infinitive it showed. A listening card plays again with the words in
       front of you, which is how the sound gets tied to the spelling. */
    if (card.listen || spoken !== spanishPrompt(card)) autoSay(spoken);
  }

  /* Memory hooks. A word that will not stick needs something to hang on, and
     the one that works best is your own: a sound-alike in English and a daft
     picture joining it to the meaning. Offered when a word is missed, never
     forced; once written it shows on every verdict and teaching card for that
     word, right or wrong, until it is cleared. */
  function drawHook(outcome) {
    const show = isWordCard(card);
    const text = show ? Store.hookFor(state, card.word.id) : "";
    const missed = outcome === "wrong" || outcome === "almost";
    $("hook").hidden = !show || (!text && !missed);
    $("hook-edit").hidden = true;
    $("btn-hook").hidden = false;
    $("hook-text").textContent = text ? `Your hook: ${text}` : "";
    $("hook-text").hidden = !text;
    if (!show) return;
    const lapses = prog(card.word.id).lapses || 0;
    $("btn-hook").textContent = text ? "Change hook"
      : lapses >= 2 ? `Missed ${lapses} times: make a memory hook`
      : "Make a memory hook";
  }

  $("btn-hook").addEventListener("click", () => {
    if (!isWordCard(card)) return;
    $("hook-input").value = Store.hookFor(state, card.word.id);
    $("hook-edit").hidden = false;
    $("btn-hook").hidden = true;
    $("hook-input").focus();
  });
  $("btn-hook-cancel").addEventListener("click", () => {
    $("hook-edit").hidden = true;
    $("btn-hook").hidden = false;
    $("btn-next").focus();
  });
  $("btn-hook-save").addEventListener("click", () => {
    if (!isWordCard(card)) return;
    const text = $("hook-input").value.trim();
    const had = Store.hookFor(state, card.word.id);
    if (!text && !had) { $("btn-hook-cancel").click(); return; }
    Store.setHook(state, card.word.id, text);
    commit();
    drawHook(lastResult ? lastResult.outcome : "wrong");
    toast(text ? `Hook saved for ${card.word.es}.` : `Hook cleared for ${card.word.es}.`);
    $("btn-next").focus();
  });

  /* Reopen the box for another go at the same card. Nothing is undone
     here: the snapshot means the next grade is applied from scratch. */
  function startRetype() {
    if (!card) return;
    retypes += 1;
    $("verdict").hidden = true;
    if (card.band.key === "build") {
      placed = [];
      $("build").hidden = false;
      renderTiles();
      $("btn-build-check").focus();
      return;
    }
    $("answer-form").hidden = false;
    $("answer").value = "";
    $("answer").disabled = false;
    $("btn-submit").disabled = false;
    $("answer").focus();
    drawSure();
    if (card.listen) sayListen(card.say || card.reveal);
  }

  $("btn-retry").addEventListener("click", startRetype);

  /* Mark the last answer correct after all. The snapshot makes this exact:
     it is the same as if the right answer had been typed first time. */
  /* Marking an answer right is not just a correction to this card. No list of
     synonyms will ever be complete, and being marked wrong twice for the same
     answer is what makes an app feel broken, so what was typed is remembered
     as an accepted answer for that word and never asked about again.

     Not for a drill, which has no word behind it, and not for a sentence,
     where the answer is a whole sentence and remembering one would accept it
     for that sentence for ever on the strength of one keystroke. */
  $("btn-slip").addEventListener("click", () => {
    if (!lastResult || lastResult.outcome !== "wrong") return;
    applyAndShow({ correct: false, almost: true, near: false, reason: "slip",
                   diff: null, sibling: null, equivalent: false }, lastResult.typed);
    toast("Counted as a slip: the level holds. Type it again to fix it in.");
  });

  $("btn-override").addEventListener("click", () => {
    if (!lastResult || lastResult.outcome === "correct") return;
    const typed = lastResult.typed;
    const learnable = (!card.drill || !!card.talk) && !card.listen && !card.isSentence && card.word && card.word.id;
    const remembered = learnable
      && Store.rememberAccepted(state, card.word.id, askedFor(card), typed);
    if (remembered) commit();
    applyAndShow({ correct: true, almost: false, near: false, reason: null,
                   diff: null, sibling: null, equivalent: false }, typed);
    toast(remembered
      ? `Marked correct, and "${typed.trim()}" will be accepted for this ${card.isWrite ? "sentence" : "word"} from now on.`
      : "Marked correct.");
  });

  /* Sounds wrong? Keeps the card's Spanish and English on a list in the menu,
     to show a native speaker. Tapped again, it comes off. */
  function flagKey(c) {
    if (!c) return null;
    if (c.grammar) return `grammar:${c.grammarKey}`;
    if (c.drill && !c.talk) return `drill:${c.reveal}`;
    return c.word && c.word.id ? String(c.word.id) : null;
  }
  function drawFlag() {
    const key = flagKey(card);
    const btn = $("btn-flag");
    btn.hidden = !key;
    const on = !!(key && state.flags && state.flags[key] && !state.flags[key].done);
    btn.classList.toggle("on", on);
    btn.textContent = on ? "Flagged to check (undo)" : "Sounds wrong?";
  }
  $("btn-flag").addEventListener("click", () => {
    const key = flagKey(card);
    if (!key) return;
    if (state.flags && state.flags[key] && !state.flags[key].done) {
      Store.unflag(state, key);
    } else {
      const es = card.revealContext || card.reveal || (card.word && card.word.es) || "";
      const en = card.band.key === "recognition" ? card.reveal : card.prompt;
      Store.flagCard(state, key, { es: String(es), en: String(en || ""), where: card.band.label || "" });
      toast("Kept in the menu under Flagged to check.");
    }
    commit();
    drawFlag();
    drawFlags();
  });

  function drawFlags() {
    const list = Store.openFlags(state);
    $("flags-count").textContent = list.length ? `${list.length}` : "None";
    $("flag-list").innerHTML = list.map(([key, r]) => `<li><span><b>${esc(r.es)}</b></span>`
      + `<span class="muted small">${esc(r.en)}${r.where ? ` · ${esc(r.where)}` : ""}</span>`
      + `<button class="flag-btn" type="button" data-unflag="${esc(key)}">Take off the list</button></li>`).join("");
    $("btn-flags-copy").disabled = !list.length;
  }
  $("flag-list").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-unflag]");
    if (!btn) return;
    Store.unflag(state, btn.dataset.unflag);
    commit();
    drawFlags();
    drawFlag();
  });
  $("btn-flags-copy").addEventListener("click", async () => {
    const text = Store.openFlags(state).map(([, r], i) => `${i + 1}. ${r.es}\n   (${r.en})`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied. Paste it into a message.");
    } catch (e) {
      toast("This browser would not copy it. The list is above to read out or screenshot.", true);
    }
  });

  $("btn-next").addEventListener("click", () => {
    round.index += 1;
    nextCard();
  });

  function endRound() {
    stopClock();
    $("card").hidden = true;
    $("round-bar").hidden = true;
    $("round-fill").style.width = "100%";
    // The round is over, so the pickers are the point of the screen again.
    pickersOpen = false;
    drawPickerSummary();

    // results is keyed by card position, so a skipped card leaves a hole.
    const answered = round.results.filter(Boolean);
    const count = (outcome) => answered.filter((r) => r.outcome === outcome).length;
    // An introduction was not answered, so it is not in the accuracy.
    const n = answered.length - count("seen");
    const right = count("correct");
    const pct = n ? Math.round((right / n) * 100) : 0;

    if (!round.drill && !round.listen && !round.review) {
      state.stats.rounds += 1;
      state.stats.lastRoundAt = new Date().toISOString();
      Store.saveNow(state);
    }

    // A round of nothing but introductions has no accuracy to report, and
    // "0/0 correct" is worse than saying nothing.
    $("end-stats").innerHTML = [
      ...(count("seen") ? [stat(count("seen"), "new words met")] : []),
      ...(n ? [
        stat(pct + "%", "accuracy"),
        stat(`${right}/${n}`, "correct"),
        stat(count("almost"), "almost"),
      ] : []),
      // Levels are a word thing, so a drill does not report them.
      ...(round.drill || round.listen || round.review || !n ? [] : [
        stat(round.movers.filter((m) => m.up).length, "levelled up"),
        stat(round.movers.filter((m) => !m.up).length, "dropped"),
      ]),
    ].join("");

    $("end-movers").innerHTML = round.review
      ? '<p class="muted small">A second look is practice, so nothing has moved. These come back in your normal rounds anyway.</p>'
      : round.grammar
      ? grammarRoundSummary()
      : round.numbers
      ? `<p class="muted small">Numbers are drilled on their own, so no word has moved. `
        + `${numbersStanding().right} of your last ${numbersStanding().tried} right; the A1 step wants 27 of 30.</p>`
      : round.drill
      ? '<p class="muted small">A drill is practice, not assessment, so no word has moved.</p>'
      : round.listen
      ? '<p class="muted small">Listening is practice, not assessment, so no word has moved.</p>'
      : !n
        ? '<p class="muted small">All new words this round, so nothing was tested. They will come back to be asked.</p>'
        : round.movers.length
        ? round.movers.map((m) => `
            <div class="mover ${m.up ? "up" : "down"}">
              <span class="arrow">${m.up ? "&#9650;" : "&#9660;"}</span>
              <span>${esc(m.es)}</span>
              ${m.bandChanged ? '<span class="flag">new band</span>' : ""}
              <span class="lv">L${m.from} to L${m.to}</span>
            </div>`).join("")
        : '<p class="muted small">No level changes this round.</p>';

    if (round.today && todayRun) todayRun.step += 1;
    drawEndActions();
    drawTodayEnd();
    // A round started from a unit leads back to it.
    lastUnit = round.unit || null;
    const fromUnit = UNITS.find((u) => u.id === lastUnit);
    $("btn-unit-back").hidden = !fromUnit;
    if (fromUnit) $("btn-unit-back").textContent = `Back to Unit ${UNITS.indexOf(fromUnit) + 1}: ${fromUnit.title}`;
    $("round-end").hidden = false;
    updateStartBlurb();
    // The end of a round is the moment worth pushing: the most progress has
    // just been made and nobody is mid-card.
    doSync({ quiet: true });
    driveSync({ quiet: true });
  }

  /* The end of a grammar round: each topic it touched, how it stands now, and
     a pointer to Weak spots if there are any. */
  function grammarRoundSummary() {
    const seen = [...new Set(round.queue.map((q) => q.lesson))];
    const rows = seen.map((l) => {
      const st = topicStanding(l);
      return `<div class="mover ${st.needsWork ? "down" : "up"}"><span>${esc(l.title)}</span>`
        + `<span class="lv">${esc(st.label)}</span></div>`;
    }).join("");
    const weak = weakCount();
    return rows + `<p class="muted small">No word levels move in grammar. Each answer is kept to find your weak spots`
      + (weak ? `: ${weak} ${weak === 1 ? "question" : "questions"} to put right, under Weak spots.` : ".") + "</p>";
  }

  /* Going over what went wrong. The round's misses, wrong or nearly, are kept
     when it ends, once each, and can be asked again straight away in the same
     kind of round. A second look can itself be gone over, until none are left. */
  let lastMissed = null;
  const itemKey = (q) => (q && (q.item && q.lesson ? `${q.lesson.id}|${q.item.es}`
    : q.id || `${q.infinitive}|${q.tenseName}|${q.personLabel}`));

  function missedThisRound() {
    const seen = new Set();
    return round.queue.filter((q, i) => {
      const r = round.results[i];
      if (!r || (r.outcome !== "wrong" && r.outcome !== "almost")) return false;
      const k = itemKey(q);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  /* Words that keep going wrong: missed STICKY_LAPSES times without three
     right in a row since. The engine already counts these and shows them
     again first; this is the button to work through them on purpose. */
  const stickingWords = () => words().filter((w) => prog(w.id).enabled !== false && Engine.isSticking(prog(w.id)));

  function drawEndActions() {
    const missed = missedThisRound();
    lastMissed = missed.length ? {
      items: missed,
      flags: { drill: !!round.drill, grammar: !!round.grammar, listen: !!round.listen, sentences: !!round.sentences,
        write: !!round.write, talk: !!round.talk, unit: round.unit || null },
    } : null;
    $("btn-review").hidden = !missed.length;
    $("btn-review").textContent = `Go over the ${missed.length} you missed`;
    const plainWords = !round.drill && !round.listen && !round.sentences && !round.grammar && !round.write;
    const sticking = plainWords ? stickingWords().length : 0;
    $("btn-sticking").hidden = !sticking;
    $("btn-sticking").textContent = `Words you keep missing (${sticking})`;
  }

  function beginRound(next) {
    round = { index: 0, results: [], movers: [], ...next };
    pickersOpen = false;
    $("round-start").hidden = true;
    $("round-end").hidden = true;
    $("round-bar").hidden = false;
    nextCard();
  }

  $("btn-review").addEventListener("click", () => {
    if (!lastMissed) return;
    beginRound({ queue: Engine.shuffle(lastMissed.items), review: true, ...lastMissed.flags });
  });

  // A real round, so levels move: these are words to get right, not to see again.
  function startStickingRound() {
    const list = Engine.shuffle(stickingWords()).slice(0, state.settings.roundSize);
    if (!list.length) { toast("No words you keep missing right now.", true); return; }
    beginRound({ queue: list, drill: false, sticking: true });
  }
  $("btn-sticking").addEventListener("click", startStickingRound);
  $("btn-sticking-start").addEventListener("click", () => { todayRun = null; startStickingRound(); });

  /* ------------------------------------------------------------------
     Today's session

     One button for the day's work, so nobody has to decide what to do: the
     words that are due and a few new ones, then a handful of grammar
     questions leaning on your weak spots, then sentences that use the words
     you have. Each step is an ordinary round of its kind, so it moves exactly
     what that round would; the session only chooses them and runs them in
     order, ignoring whatever topic or filter is picked for free practice.
     ------------------------------------------------------------------ */
  const TODAY_STEPS = [
    { key: "words", name: "Words" },
    { key: "grammar", name: "Grammar" },
    { key: "sentences", name: "Sentences" },
  ];
  const TODAY_GRAMMAR = 6;
  let todayRun = null;   // { step, ran: [names], finished }

  const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-`
    + String(d.getDate()).padStart(2, "0");
  const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return localDay(d); };

  /* What one step would ask, or null when there is nothing for it yet. */
  function todayRound(key) {
    const now = new Date().toISOString();
    if (key === "words") {
      const queue = Engine.pickRound(words(), (id) => prog(id), now, state.settings.roundSize, {
        rankOf: TeachingOrder.rankOf,
        canIntroduce: (w) => w.pos !== "number",
        maxNew: Engine.newWordAllowance(words(), (id) => prog(id)),
      });
      return { queue, flags: { drill: false } };
    }
    if (key === "grammar") {
      const all = GRAMMAR.lessons.flatMap((l) => l.items.map((item) => ({ lesson: l, item })));
      const queue = Engine.weightedDraw(all, TODAY_GRAMMAR,
        (e) => Engine.grammarWeight(grammarRec(e.lesson.id, e.item)), (e) => e.lesson.id,
        Engine.CONFIG.GRAMMAR_TOPIC_CAP);
      return { queue, flags: { drill: true, grammar: true } };
    }
    // Sentences once there are a few within reach; before that, listening to
    // the words you have just met is the nearest thing.
    const ready = readySentences().map((r) => ({ id: r.item.id, item: r.item, needs: r.needs, rank: r.rank }));
    if (ready.length >= 3) {
      const rankById = new Map(ready.map((x) => [x.id, x.rank]));
      const queue = Engine.pickRound(ready, (id) => Store.peekPhrase(state, id), now,
        Engine.CONFIG.SENTENCE_ROUND_SIZE, {
          maxNew: Engine.CONFIG.SENTENCE_MAX_NEW,
          rankOf: (id) => (rankById.has(id) ? rankById.get(id) : Number.MAX_SAFE_INTEGER),
        });
      return { queue, flags: { drill: false, sentences: true }, name: "Sentences" };
    }
    const pool = listenPool();
    const queue = Engine.shuffle(pool.sentences.concat(pool.words)).slice(0, Engine.CONFIG.LISTEN_ROUND_SIZE);
    return { queue, flags: { drill: false, listen: true }, name: "Listening" };
  }

  function runTodayStep() {
    while (todayRun.step < TODAY_STEPS.length) {
      const step = TODAY_STEPS[todayRun.step];
      const got = todayRound(step.key);
      if (got && got.queue.length) {
        todayRun.ran[todayRun.step] = got.name || step.name;
        beginRound({ queue: got.queue, today: true, ...got.flags });
        return;
      }
      todayRun.step += 1;   // nothing to do here yet, so on to the next
    }
    finishToday();
    resetPracticeView();
    toast("Nothing to do today: no words are enabled.", true);
  }

  /* Finishing counts once a day. Missing a day starts the streak again. */
  function finishToday() {
    if (!todayRun || todayRun.finished) return;
    todayRun.finished = true;
    const st = state.stats, day = localDay();
    if (st.todayLast === day) return;
    st.todayStreak = st.todayLast === yesterday() ? (st.todayStreak || 0) + 1 : 1;
    st.todayLast = day;
    Store.saveNow(state);
  }

  function startToday() {
    todayRun = { step: 0, ran: [], finished: false };
    runTodayStep();
  }

  const streakText = () => {
    const st = state.stats, n = st.todayStreak || 0;
    const live = st.todayLast === localDay() || st.todayLast === yesterday();
    return live && n ? `${n} ${n === 1 ? "day" : "days"} running.` : "";
  };

  function drawToday() {
    const done = state.stats.todayLast === localDay();
    $("btn-today").textContent = done ? "Today's session again" : "Today's session";
    $("btn-today").classList.toggle("primary", !done);
    $("btn-start").classList.toggle("primary", done);
    const streak = streakText();
    $("today-blurb").textContent = done
      ? `Done for today. ${streak} Going again is extra practice and counts the same.`
      : `Your words, then ${TODAY_GRAMMAR} grammar questions on your weak spots, then sentences. `
        + `About fifteen minutes.${streak ? ` ${streak} Keep it going.` : ""}`;
  }

  /* At the end of each round of the session: where you are, and the button
     for the next step. Shown after a second look too, so going over your
     mistakes does not lose your place. */
  function drawTodayEnd() {
    const on = !!todayRun;
    if (on && todayRun.step >= TODAY_STEPS.length) finishToday();
    $("today-end").hidden = !on;
    $("btn-again").hidden = on && !todayRun.finished;
    if (!on) { $("btn-today-next").hidden = true; $("btn-today-course").hidden = true; return; }
    $("today-steps").innerHTML = TODAY_STEPS.map((step, i) => {
      const name = todayRun.ran[i] || step.name;
      const state_ = i < todayRun.step ? "done" : "todo";
      return `<span class="tstep ${state_}">${i < todayRun.step ? "&#10003; " : ""}${esc(name)}</span>`;
    }).join("");
    $("btn-today-course").hidden = true;
    if (todayRun.step >= TODAY_STEPS.length) {
      $("btn-today-next").hidden = true;
      // Then the course, which is the part a daily session cannot do for you.
      const next = currentUnit();
      if (next) {
        const step = unitSteps(next).find((x) => !x.done);
        $("btn-today-course").hidden = false;
        $("btn-today-course").textContent = `Carry on: Unit ${UNITS.indexOf(next) + 1}, ${step.name.toLowerCase()}`;
      }
      const streak = streakText();
      $("today-steps").innerHTML += `<span class="tdone">Today's session done.${streak ? " " + esc(streak) : ""}</span>`;
      return;
    }
    $("btn-today-next").hidden = false;
    $("btn-today-next").textContent = `Next: ${TODAY_STEPS[todayRun.step].key === "sentences"
      ? "sentences" : TODAY_STEPS[todayRun.step].name.toLowerCase()} (${todayRun.step + 1} of ${TODAY_STEPS.length})`;
  }

  $("btn-today").addEventListener("click", startToday);
  $("btn-today-next").addEventListener("click", () => { if (todayRun) runTodayStep(); });


  /* ------------------------------------------------------------------
     The course

     Units from units.js, each run as four steps: learn the words and the
     frames, read and listen to a conversation, write true sentences of your
     own, then say it out loud against the clock. The words step is ordinary
     rounds, so it moves levels like any other; the rest is kept per unit in
     state.units, so a unit remembers what you wrote in it.
     ------------------------------------------------------------------ */
  const UNITS = window.UNITS || [];
  const UNIT_MAX_NEW = 6;
  const RETELL_SECONDS = [60, 45, 30];

  /* A written answer against a task: which of its required groups it uses,
     compared without accents, capitals or punctuation, and whether it is a
     sentence at all. A nudge rather than a mark. */
  const normText = (t) => ` ${Engine.fold(t).replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim()} `;
  function checkTask(task, text) {
    const t = normText(text);
    const words = t.trim() ? t.trim().split(" ").length : 0;
    const used = [], missing = [];
    for (const group of task.need) {
      const hit = group.find((alt) => t.includes(normText(alt)));
      if (hit) used.push(hit); else missing.push(group);
    }
    return { ok: words >= 2 && !missing.length, words, used, missing };
  }

  function unitSteps(u) {
    const rec = Store.peekUnit(state, u.id);
    const met = u.words.filter((id) => prog(id).timesSeen > 0).length;
    const written = u.tasks.filter((t) => rec.write[t.id] && rec.write[t.id].text.trim()).length;
    return [
      { key: "learn", name: "Learn", done: met === u.words.length, detail: `${met} of ${u.words.length} words met` },
      { key: "read", name: "Read", done: !!rec.read, detail: rec.read ? "done" : "not yet" },
      { key: "write", name: "Make it yours", done: written === u.tasks.length, detail: `${written} of ${u.tasks.length} written` },
      { key: "say", name: "Say it", done: !!rec.retold, detail: rec.retold ? "done" : "not yet" },
    ];
  }
  const unitDone = (u) => unitSteps(u).every((x) => x.done);
  // Nothing is locked; this is only which one to suggest.
  const currentUnit = () => UNITS.find((u) => !unitDone(u)) || null;
  const stepPills = (u) => unitSteps(u).map((x) =>
    `<span class="tstep ${x.done ? "done" : "todo"}">${x.done ? "&#10003; " : ""}${esc(x.name)}</span>`).join("");
  const slowButton = (text) => (Speech.supported
    ? `<button class="say-btn slow" type="button" data-say="${esc(text)}" data-slow="1" aria-label="Hear it slowly">&frac12;</button>`
    : "");
  // A frame's gap drawn as a gap.
  const frameHtml = (es) => esc(es).replace(/_{3,}/g, '<span class="gap">&nbsp;</span>');

  function renderCourse() {
    stopRetell();
    const u = UNITS.find((x) => x.id === openUnit) || null;
    if (!u) openUnit = null;
    $("course-list").hidden = !!u;
    $("unit-view").hidden = !u;
    if (u) { renderUnit(u); return; }
    renderTopics();
    const next = currentUnit();
    $("units").innerHTML = UNITS.map((x, i) => `
      <button class="pane unit-card${x === next ? " next" : ""}" type="button" data-unit="${esc(x.id)}">
        <span class="unit-num">Unit ${i + 1}${x === next ? " · up next" : unitDone(x) ? " · done" : ""}</span>
        <span class="unit-title"><b>${esc(x.title)}</b> <span class="muted small">${esc(x.es)}</span></span>
        <span class="small">${esc(x.goal)}</span>
        <span class="unit-steps">${stepPills(x)}</span>
      </button>`).join("");
  }

  $("units").addEventListener("click", (e) => {
    const card_ = e.target.closest("[data-unit]");
    if (!card_) return;
    openUnit = card_.dataset.unit;
    renderCourse();
    window.scrollTo(0, 0);
  });

  function lineHtml(l, n, english) {
    return `<div class="dline" data-line="${n}">
      <span class="who">${esc(l.who)}</span>
      <p class="des">${tappable(l.es)}${sayButton(l.es, "Hear this line")}${slowButton(l.es)}</p>
      ${english ? `<p class="den muted small" hidden>${esc(l.en)}</p>` : ""}</div>`;
  }

  function taskResultHtml(task, text) {
    const r = checkTask(task, text);
    const head = r.ok ? `<p class="task-ok">Uses the frame. Here is how others might say it:</p>`
      : r.words < 2 ? `<p class="task-try">Write a whole sentence, even a short one.</p>`
      : `<p class="task-try">Try working in ${r.missing.map((g) => g.map((a) => `<b>${esc(a)}</b>`).join(" or ")).join(", and ")}. Some ways to say it:</p>`;
    return head + `<ul class="models">${task.models.map((m) => `<li>${tappable(m)}${sayButton(m, "Hear it")}</li>`).join("")}</ul>`;
  }

  function renderUnit(u) {
    const i = UNITS.indexOf(u);
    const steps = unitSteps(u);
    const rec = Store.peekUnit(state, u.id);
    const lesson = GRAMMAR.lessons.find((l) => l.id === u.grammar);
    const first = steps.findIndex((x) => !x.done);
    const open = (k) => ((first === -1 ? 0 : first) === k ? " open" : "");
    const summary = (k, title) => `<summary><span class="snum">${k + 1}</span><span class="sname">${esc(title)}</span>`
      + `<span class="sdetail muted small" data-detail="${k}">${esc(steps[k].detail)}</span></summary>`;
    const met = u.words.filter((id) => prog(id).timesSeen > 0).length;
    const byId = new Map(words().map((w) => [w.id, w]));
    const canRecord = !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

    $("unit-view").innerHTML = `
      <div class="pane unit-head">
        <button class="btn ghost back" type="button" data-act="units">&larr; All units</button>
        <span class="unit-num">Unit ${i + 1}</span>
        <h2>${esc(u.title)} <span class="muted small">${esc(u.es)}</span></h2>
        <p class="small">${esc(u.goal)}</p>
        <div class="unit-steps">${stepPills(u)}</div>
      </div>

      <details class="pane ustep" data-step="learn"${open(0)}>
        ${summary(0, "Learn")}
        <p class="muted small">Frames first: the part of a sentence you would otherwise build on the spot.
          Learn the frame, then swap what goes in the gap.</p>
        ${u.frames.map((f) => `<div class="frame">
          <p class="fes">${frameHtml(f.es)}</p><p class="muted small">${esc(f.en)}</p>
          <ul>${f.examples.map(([es, en]) => `<li>${tappable(es)}${sayButton(es, "Hear it")}<span class="muted small">${esc(en)}</span></li>`).join("")}</ul>
        </div>`).join("")}
        <p class="uwords-label small">The words</p>
        <p class="uwords">${u.words.map((id) => byId.get(id)).filter(Boolean).map((w) =>
          `<span class="uword${prog(w.id).timesSeen > 0 ? " met" : ""}"><b>${esc(w.es)}</b> ${esc(w.en[0])}</span>`).join("")}</p>
        <div class="ustep-acts">
          <button class="btn primary" type="button" data-act="unit-words">Practise the words (${met} of ${u.words.length} met)</button>
          ${lesson ? `<button class="btn" type="button" data-act="unit-grammar">Grammar: ${esc(lesson.title)}</button>` : ""}
        </div>
      </details>

      <details class="pane ustep" data-step="read"${open(1)}>
        ${summary(1, "Read and listen")}
        <p class="muted small">${esc(u.dialogue.setting)} Listen once without the English. Tap a word you do
          not know; tap a line's name for its English.</p>
        <div class="ustep-acts">
          ${Speech.supported ? '<button class="btn" type="button" data-act="play-all">Play it all</button>' : ""}
          <button class="btn" type="button" data-act="toggle-en">Show the English</button>
        </div>
        <div class="dialogue" id="dialogue">${u.dialogue.lines.map((l, n) => lineHtml(l, n, true)).join("")}</div>
        <button class="btn ${rec.read ? "" : "primary"}" type="button" data-act="read-done">${rec.read ? "Read &#10003;" : "Done: I followed it"}</button>
        <div class="talk-start">
          <p><b>Have the conversation</b></p>
          <p class="muted small">You are Sam. The others speak; you get the English of what Sam says and
            answer in Spanish. Read and hear shows their lines as well; Hear only is the harder one.</p>
          <div class="ustep-acts">
            <button class="btn" type="button" data-act="talk" data-how="read">Read and hear</button>
            ${Speech.supported ? '<button class="btn" type="button" data-act="talk" data-how="hear">Hear only</button>' : ""}
          </div>
        </div>
      </details>

      <details class="pane ustep" data-step="write"${open(2)}>
        ${summary(2, "Make it yours")}
        <p class="muted small">True sentences about your own life, using the frames. Making it about you is
          what makes it stick. On a phone you can tap the keyboard's microphone and say it instead of typing.</p>
        ${u.tasks.map((t) => {
          const saved = rec.write[t.id];
          return `<div class="task" data-task="${esc(t.id)}">
            <p class="task-prompt">${esc(t.prompt)}</p>
            <p class="fes small">${frameHtml(t.frame)}</p>
            <textarea rows="2" maxlength="2000" autocapitalize="sentences" spellcheck="false"
              aria-label="${esc(t.prompt)}">${esc(saved ? saved.text : "")}</textarea>
            <button class="btn" type="button" data-act="check-task">${saved ? "Check again" : "Check"}</button>
            <div class="task-result"${saved ? "" : " hidden"}>${saved ? taskResultHtml(t, saved.text) : ""}</div>
          </div>`;
        }).join("")}
      </details>

      <details class="pane ustep" data-step="say"${open(3)}>
        ${summary(3, "Say it")}
        <h3>Shadow it</h3>
        <p class="muted small">Play a line and say it along with the voice, at the same time, copying the
          rhythm rather than the words. &frac12; slows it down. Then try the whole thing without stopping.</p>
        <div class="dialogue shadow">${u.dialogue.lines.map((l, n) => lineHtml(l, n, false)).join("")}</div>
        ${canRecord ? `<h3>Hear yourself</h3>
        <p class="muted small">Record a go at it and play it back. Nothing leaves the phone.</p>
        <div class="ustep-acts"><button class="btn" type="button" data-act="record">Record</button></div>
        <audio id="unit-audio" controls hidden></audio>` : ""}
        <h3>Tell it three times</h3>
        <p class="small">${esc(u.retell.prompt)}</p>
        <p class="points">${u.retell.points.map((x) => `<span class="point">${esc(x)}</span>`).join("")}</p>
        <p class="muted small">Out loud, for a minute. Then the same again in 45 seconds, then in 30. The
          third is always faster and smoother: that is fluency being built.</p>
        <div class="retell">
          <span class="clock" id="retell-clock">${RETELL_SECONDS[0]}</span>
          <button class="btn primary" type="button" data-act="retell">Start: ${RETELL_SECONDS[0]} seconds</button>
        </div>
        <p class="retell-msg small" id="retell-msg"${rec.retold ? "" : " hidden"}>${rec.retold ? "Done before. Going again is always worth it." : ""}</p>
        <details class="model"><summary class="small">A model answer</summary>
          <p>${tappable(u.retell.model)}${sayButton(u.retell.model, "Hear it")}</p></details>
      </details>`;
  }

  /* Ticks and step pills, redrawn in place, so nothing typed elsewhere in
     the unit is lost by answering one part of it. */
  function refreshUnitHead(u) {
    const view = $("unit-view");
    const steps = unitSteps(u);
    const pills = view.querySelector(".unit-head .unit-steps");
    if (pills) pills.innerHTML = stepPills(u);
    steps.forEach((x, k) => {
      const d = view.querySelector(`[data-detail="${k}"]`);
      if (d) d.textContent = x.detail;
    });
  }

  function startUnitWords(u) {
    const pool = words().filter((w) => u.words.includes(w.id) && prog(w.id).enabled !== false);
    let queue = Engine.pickRound(pool, (id) => prog(id), new Date().toISOString(), state.settings.roundSize,
      { rankOf: TeachingOrder.rankOf, maxNew: UNIT_MAX_NEW });
    /* Everything met and nothing due: practise them anyway. Asked for by
       name, so it is a real round, not a forced wait. */
    if (!queue.length) queue = Engine.shuffle(pool).slice(0, state.settings.roundSize);
    if (!queue.length) { toast("No words in this unit are enabled.", true); return; }
    todayRun = null;
    showScreen("practice");
    beginRound({ queue, drill: false, unit: u.id });
  }

  /* Having the conversation. You are Sam: the other person's lines are
     spoken, and shown too unless you chose to hear only, and you are given
     the English of what Sam says and answer in Spanish, typed or said. It is
     practice, like a drill: nothing levels up or down, but what you get
     wrong can be gone over, and "Also right" remembers your way of saying
     it for next time. */
  const ME = "Sam";
  let talkHow = "read";

  function startTalk(u, how) {
    talkHow = how === "hear" && Speech.supported ? "hear" : "read";
    const queue = [];
    let context = [];
    u.dialogue.lines.forEach((l, n) => {
      if (l.who === ME) { queue.push({ id: `talk:${u.id}:${n}`, unit: u, line: l, n, context }); context = []; }
      else context.push(l);
    });
    if (!queue.length) { toast("Nobody to talk to in this one.", true); return; }
    todayRun = null;
    showScreen("practice");
    beginRound({ queue, drill: true, talk: true, unit: u.id });
    window.scrollTo(0, 0);
  }

  function talkCard(item) {
    const { unit, line, context } = item;
    const remembered = ((state.accepted || {})[item.id] || {}).es || [];
    return {
      isWrite: true, drill: true, item: { id: item.id, es: line.es },
      talk: { context, how: talkHow, first: item.n === 0 },
      word: { id: item.id, es: line.es, note: "" },
      band: { key: "translate", label: `Conversation · Unit ${UNITS.indexOf(unit) + 1}` },
      levelLabel: "",
      prompt: line.en,
      promptHint: "You are Sam. Say it in Spanish.",
      accepted: [line.es].concat(remembered),
      reveal: line.es,
      revealContext: "",
      note: "",
      fellBack: false,
      help: writeHelp({ es: line.es }),
    };
  }

  /* The other person's lines above the prompt. Heard as the card arrives;
     on Hear only the Spanish stays hidden until you ask for it or answer. */
  function drawTalk(answered) {
    const el = $("talk");
    if (!card || !card.talk) { el.hidden = true; el.innerHTML = ""; return; }
    const { context, how, first } = card.talk;
    const hidden = how === "hear" && !answered && !el.dataset.shown;
    if (!answered) delete el.dataset.shown;
    el.hidden = false;
    el.innerHTML = (context.length
      ? context.map((l) => `<p class="tline"><span class="twho">${esc(l.who)}</span>`
          + (hidden ? `<span class="muted small">(listen)</span>` : `<span class="tes">${tappable(l.es)}</span>`)
          + (answered ? `<span class="ten muted small">${esc(l.en)}</span>` : "") + `</p>`).join("")
      : `<p class="tfirst muted small">${first ? "You start." : "You carry on."}</p>`)
      + (context.length && Speech.supported
        ? `<div class="tacts"><button class="btn small" type="button" data-talk="again">Hear it again</button>`
          + (hidden ? `<button class="btn small" type="button" data-talk="show">Show it</button>` : "") + `</div>`
        : "");
    if (!answered && context.length && !el.dataset.spoken) {
      el.dataset.spoken = "1";
      Speech.sayAll(context.map((l) => l.es), {});
    }
    if (answered) delete el.dataset.spoken;
  }
  $("talk").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-talk]");
    if (!btn || !card || !card.talk) return;
    if (btn.dataset.talk === "again") Speech.sayAll(card.talk.context.map((l) => l.es), {});
    if (btn.dataset.talk === "show") { $("talk").dataset.shown = "1"; drawTalk(false); }
  });

  function stopRetell() {
    if (retell && retell.timer) clearInterval(retell.timer);
    retell = null;
    if (recorder && recorder.state === "recording") recorder.stop();
    try { Speech.stop(); } catch (e) { /* nothing playing */ }
  }

  /* Three goes at the same talk, each shorter. A go stopped early does not
     count; letting the clock run out does, because talking until it does is
     the exercise. */
  function retellTick(u) {
    const btn = $("unit-view").querySelector('[data-act="retell"]');
    if (!retell) return;
    retell.left -= 1;
    $("retell-clock").textContent = Math.max(0, retell.left);
    if (retell.left > 0) return;
    clearInterval(retell.timer);
    retell.timer = null;
    retell.stage += 1;
    if (retell.stage < RETELL_SECONDS.length) {
      $("retell-clock").textContent = RETELL_SECONDS[retell.stage];
      btn.textContent = `Next: ${RETELL_SECONDS[retell.stage]} seconds`;
      $("retell-msg").hidden = false;
      $("retell-msg").textContent = retell.stage === 1
        ? "One done. Same again, the same points, in less time."
        : "Two done. Last one, quickest yet.";
      return;
    }
    Store.unitRecord(state, u.id).retold = new Date().toISOString();
    commit();
    retell = null;
    btn.textContent = `Again: ${RETELL_SECONDS[0]} seconds`;
    $("retell-clock").textContent = RETELL_SECONDS[0];
    $("retell-msg").hidden = false;
    $("retell-msg").textContent = "All three done. If the last one came out easier than the first, that is the point.";
    refreshUnitHead(u);
  }

  $("unit-view").addEventListener("click", async (e) => {
    const u = UNITS.find((x) => x.id === openUnit);
    if (!u) return;
    const who = e.target.closest(".dline .who");
    if (who) {
      const en = who.parentElement.querySelector(".den");
      if (en) en.hidden = !en.hidden;
      return;
    }
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === "units") { openUnit = null; renderCourse(); window.scrollTo(0, 0); return; }
    if (act === "unit-words") { startUnitWords(u); return; }
    if (act === "talk") { startTalk(u, btn.dataset.how); return; }
    if (act === "unit-grammar") { practiseGrammar(u.grammar); return; }
    if (act === "toggle-en") {
      const ens = [...$("dialogue").querySelectorAll(".den")];
      const show = ens.some((x) => x.hidden);
      ens.forEach((x) => { x.hidden = !show; });
      btn.textContent = show ? "Hide the English" : "Show the English";
      return;
    }
    if (act === "play-all") {
      const lines = [...$("dialogue").querySelectorAll(".dline")];
      const mark = (n) => lines.forEach((l, k) => l.classList.toggle("playing", k === n));
      Speech.sayAll(u.dialogue.lines.map((l) => l.es), { onLine: mark, onDone: () => mark(-1) });
      return;
    }
    if (act === "read-done") {
      Store.unitRecord(state, u.id).read = new Date().toISOString();
      commit();
      btn.classList.remove("primary");
      btn.innerHTML = "Read &#10003;";
      refreshUnitHead(u);
      return;
    }
    if (act === "check-task") {
      const box = btn.closest(".task");
      const task = u.tasks.find((t) => t.id === box.dataset.task);
      const text = box.querySelector("textarea").value.trim();
      if (!text) { box.querySelector("textarea").focus(); return; }
      Store.unitRecord(state, u.id).write[task.id] = { text, at: new Date().toISOString() };
      commit();
      const out = box.querySelector(".task-result");
      out.innerHTML = taskResultHtml(task, text);
      out.hidden = false;
      btn.textContent = "Check again";
      refreshUnitHead(u);
      return;
    }
    if (act === "retell") {
      if (retell && retell.timer) {          // stopped early: this go does not count
        clearInterval(retell.timer);
        retell.timer = null;
        retell.left = RETELL_SECONDS[retell.stage];
        $("retell-clock").textContent = retell.left;
        btn.textContent = `Start: ${retell.left} seconds`;
        return;
      }
      if (!retell) retell = { stage: 0, left: RETELL_SECONDS[0], timer: null };
      retell.left = RETELL_SECONDS[retell.stage];
      $("retell-clock").textContent = retell.left;
      btn.textContent = "Stop";
      retell.timer = setInterval(() => retellTick(u), 1000);
      return;
    }
    if (act === "record") {
      if (recorder && recorder.state === "recording") { recorder.stop(); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const chunks = [];
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const audioEl = $("unit-audio");
          if (audioEl) {
            audioEl.src = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType || "audio/mp4" }));
            audioEl.hidden = false;
          }
          btn.textContent = "Record again";
          btn.classList.remove("recording");
        };
        recorder.start();
        btn.textContent = "Stop recording";
        btn.classList.add("recording");
      } catch (err) {
        toast("The microphone is not available here. Saying it out loud still counts.", true);
      }
    }
  });

  // For the tests: one second of the retelling clock, without the wait.
  window.__retellTick = () => {
    const u = UNITS.find((x) => x.id === openUnit);
    if (u && retell && retell.timer) retellTick(u);
  };

  $("btn-unit-back").addEventListener("click", () => {
    if (!lastUnit) return;
    openUnit = lastUnit;
    showScreen("course");
    window.scrollTo(0, 0);
  });
  let lastUnit = null;

  $("btn-today-course").addEventListener("click", () => {
    const u = currentUnit();
    if (!u) return;
    openUnit = u.id;
    showScreen("course");
    window.scrollTo(0, 0);
  });

  const stat = (value, label) => `<div class="stat"><b>${esc(value)}</b><span>${esc(label)}</span></div>`;

  // Free practice: whatever the session was doing, it is not doing it now.
  const freeRound = () => { todayRun = null; startRound(); };
  $("btn-start").addEventListener("click", freeRound);
  $("btn-again").addEventListener("click", freeRound);

  /* ------------------------------------------------------------------
     Topics
     ------------------------------------------------------------------ */

  /* Every topic as a pane: how far through it you are, a button that
     practises only those words, and the list itself with the sounds on it. */
  function renderTopics() {
    const known = new Set(TOPICS.map((t) => t.id));
    const extras = new Set(words().map((w) => topicOf(w)).filter((t) => t && !known.has(t)));
    const all = TOPICS.concat([...extras].map((id) => ({ id, name: id, blurb: "Added here.", words: [] })));

    /* One line each: the name, how many of its words you have met, and the
       button. The bars and the word tables made this a 4,800px page; the word
       bank in the menu still lists every word. */
    $("topic-list").innerHTML = all.map((t) => {
      const pool = wordsInTopic(t.id);
      if (!pool.length) return "";
      const seen = pool.filter((w) => prog(w.id).timesSeen).length;
      return `
        <div class="topic" data-topic="${esc(t.id)}">
          <div class="topic-name"><h3>${esc(t.name)}</h3>
            <span class="muted small">${esc(t.blurb)}</span></div>
          <span class="count-chip">${seen} / ${pool.length}</span>
          <button class="btn" data-act="practise-topic">Practise</button>
        </div>`;
    }).join("");
  }

  $("topic-list").addEventListener("click", (e) => {
    const btn = e.target.closest('[data-act="practise-topic"]');
    if (!btn) return;
    const id = btn.closest(".topic").dataset.topic;
    const t = TOPICS.find((x) => x.id === id);
    pick = { kind: "topic", id, name: t ? t.name : id };
    // Picking a topic is asking for words from it, whatever mode was last set.
    state.settings.mode = "words";
    commit();
    drawModes();
    showScreen("practice");
    updateStartBlurb();
    resetPracticeView();
    startRound();
  });

  /* ------------------------------------------------------------------
     Lessons
     ------------------------------------------------------------------ */

  const PERSONS = Verbs.VERBS.persons;
  const FAMILIES = Verbs.VERBS.families;

  /* One table of a tense across the three families, filled from the real
     example verbs rather than shown as bare endings, because -ar -as -a is
     hard to hold on to and hablo hablas habla is not. */
  function tenseTable(tense) {
    const head = FAMILIES.map((f) =>
      `<th>${esc(f.name)}<div class="muted small">${esc(f.example)}</div></th>`).join("");
    const rows = PERSONS.map((p) => `
      <tr>
        <th>${esc(p.label)}<div class="muted small">${esc(p.gloss)}</div></th>
        ${FAMILIES.map((f) => {
          const form = Verbs.conjugate(f.example, tense.id, p.id);
          const ending = tense.endings[f.id][p.id];
          const stem = form.slice(0, form.length - ending.length);
          return `<td${sayAttr(form)}><span class="stem">${esc(stem)}</span><b>${esc(ending)}</b></td>`;
        }).join("")}
      </tr>`).join("");
    return `<div class="table-wrap"><table class="conj">
      <thead><tr><th></th>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function irregularTable(verb) {
    const tenses = Verbs.VERBS.tenses.filter((t) => verb.forms[t.id]);
    const head = tenses.map((t) => `<th>${esc(t.name)}</th>`).join("");
    const rows = PERSONS.map((p) => `
      <tr>
        <th>${esc(p.label)}</th>
        ${tenses.map((t) => {
          const form = Verbs.conjugate(verb.infinitive, t.id, p.id) || "";
          return `<td${sayAttr(form)}><b>${esc(form)}</b></td>`;
        }).join("")}
      </tr>`).join("");
    return `<div class="table-wrap"><table class="conj">
      <thead><tr><th></th>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  // A lesson's standing, as a small badge on its row in the Lessons screen.
  function standingBadge(l) {
    const st = topicStanding(l);
    const tone = !st.tried ? "" : st.needsWork ? " bad" : " good";
    return `<span class="standing${tone}">${esc(!st.tried ? "not started" : st.needsWork ? "needs work" : `${st.right}/${st.tried}`)}</span>`;
  }

  function renderGrammarLessons() {
    $("grammar-lessons").innerHTML = GRAMMAR.lessons.map((l) => `
      <details class="lesson" data-grammar="${esc(l.id)}">
        <summary>${esc(l.title)}<span class="muted small">${esc(l.blurb)}</span>${standingBadge(l)}</summary>
        <div class="lesson-body">${l.explain.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
        <div class="examples">
          ${l.examples.map(([es, en]) => `
            <div class="example">
              <span>${tappable(es)}${sayButton(es)}</span>
              <span class="muted small">${esc(en)}</span>
            </div>`).join("")}
        </div>
        ${l.mistake ? `<p class="mistake"><s>${esc(l.mistake[0])}</s><b>${tappable(l.mistake[1])}</b>`
          + `<span class="muted small">${esc(l.mistake[2])}</span></p>` : ""}
        <button class="btn" data-act="grammar">Practise this</button>
      </details>`).join("");
  }

  $("grammar-lessons").addEventListener("click", (e) => {
    const btn = e.target.closest('[data-act="grammar"]');
    if (!btn) return;
    practiseGrammar(btn.closest("[data-grammar]").dataset.grammar);
  });

  /* A round of one grammar lesson, from wherever it was asked for. */
  function practiseGrammar(lessonId) {
    state.settings.mode = "grammar";
    state.settings.grammar = lessonId;
    todayRun = null;
    commit();
    round = null; card = null;
    drawModes();
    showScreen("practice");
    updateStartBlurb();
    resetPracticeView();
    startRound();
  }

  function renderLessons() {
    renderGrammarLessons();
    $("verb-tenses").innerHTML = Verbs.VERBS.tenses.map((t) => `
      <details class="lesson" data-drill="tense:${esc(t.id)}">
        <summary>${esc(t.name)}<span class="muted small">${esc(t.blurb)}</span></summary>
        ${tenseTable(t)}
        ${t.note ? `<p class="note">${esc(t.note)}</p>` : ""}
        <button class="btn" data-act="drill">Practise this table</button>
      </details>`).join("");

    $("verb-irregulars").innerHTML = Verbs.VERBS.irregulars.map((v) => `
      <details class="lesson" data-drill="verb:${esc(v.infinitive)}">
        <summary>${esc(v.infinitive)}<span class="muted small">${esc(v.gloss)}
          &middot; ${esc(Pronounce.respell(v.infinitive))}</span></summary>
        ${irregularTable(v)}
        ${v.note ? `<p class="note">${esc(v.note)}</p>` : ""}
        <button class="btn" data-act="drill">Practise this verb</button>
      </details>`).join("");

    $("verb-notes").innerHTML = Verbs.VERBS.notes.map((n) => `
      <details class="lesson">
        <summary>${esc(n.title)}</summary>
        <p class="lesson-body">${esc(n.body)}</p>
      </details>`).join("");

    $("pron-rules").innerHTML = Pronounce.RULES.map((r) => `
      <details class="lesson">
        <summary>${esc(r.letters)}<span class="muted small">says ${esc(r.says)}</span></summary>
        <div class="examples">
          ${r.examples.map(([es, en]) => `
            <div class="example">
              <b${sayAttr(es)}>${esc(es)}</b>
              <span class="say-cell">${esc(Pronounce.respell(es))}</span>
              <span class="muted small">${esc(en)}</span>
            </div>`).join("")}
        </div>
        ${r.note ? `<p class="note">${esc(r.note)}</p>` : ""}
      </details>`).join("")
      + `<details class="lesson">
           <summary>${esc(Pronounce.STRESS_NOTE.title)}</summary>
           <p class="lesson-body">${esc(Pronounce.STRESS_NOTE.body)}</p>
         </details>`;
  }

  /* Turn a table into cards. Every item's answer is read out of verbs.js, so
     a drill cannot ask for a form the lesson does not show. */
  /* The Verb endings mode, with no table picked: the present tense of the
     three regular families and the five verbs you cannot get through a
     sentence without. Deliberately small. Every tense of every irregular is
     sixty-odd cards and a reason to stop, and the Lessons screen is still
     there for anyone who wants a particular table. */

  /* A round from the big pool: no verb more than twice, so fifteen cards are
     at least eight verbs, and verbs you have already met in Words come up
     more often than ones you have not, without shutting the others out. */
  /* What the card says about the verb: regular, or irregular and how. An
     irregular verb is not irregular in every form, and saying so on
     "crecerían" would be teaching something false, so a form that follows
     the plain rule says that too. */
  function kindFor(infinitive, tenseId, personId, answer) {
    const k = Verbs.drillKind(infinitive);
    /* The progressive, perfect and commands have their own irregulars: a
       regular verb can still have an odd participle (escrito, abierto). */
    if (Verbs.EXTRA_TENSES.some((t) => t.id === tenseId)) {
      const odd = Verbs.extraIrregularity(infinitive, tenseId, personId);
      if (odd) return `irregular: ${odd}`;
      return k.regular ? "regular" : `${k.label} · this form is regular`;
    }
    if (k.regular) return k.label;
    return answer === Verbs.plainForm(infinitive, tenseId, personId) ? `${k.label} · this form is regular` : k.label;
  }

  function variedDrill(items, size) {
    const met = new Set(words().filter((w) => w.pos === "verb" && prog(w.id).timesSeen > 0).map((w) => w.es));
    const scored = items.map((x) => ({ x, s: Math.random() + (met.has(x.infinitive) ? 0 : 0.6) }))
      .sort((a, b) => a.s - b.s).map((r) => r.x);
    const per = new Map(), out = [];
    for (const x of scored) {
      if (out.length >= size) break;
      const n = per.get(x.infinitive) || 0;
      if (n >= 2) continue;
      per.set(x.infinitive, n + 1);
      out.push(x);
    }
    return Engine.shuffle(out);
  }

  function starterDrill() {
    const set = tenseSet();
    const wanted = set ? Verbs.DRILL_TENSES.filter((t) => set.includes(t.id)) : Verbs.DRILL_TENSES;
    const items = [];
    const add = (infinitive, gloss, note, tense) => {
      // Only forms the tables can vouch for; the rest would be invented.
      if (!Verbs.isVouchedFor(infinitive, tense.id)) return;
      for (const p of PERSONS) {
        const answer = Verbs.conjugate(infinitive, tense.id, p.id);
        if (!answer) continue;
        // A command is to tú, usted or ustedes, so the person says that.
        const [personLabel, personShort] = tense.id === "imperative"
          ? ({ tu: ["tú", "you"], el: ["usted", "you, polite"], vosotros: ["vosotros", "you all, Spain"],
            ellos: ["ustedes", "you all, polite"] })[p.id]
          : [p.label, p.short];
        items.push({ infinitive, gloss, answer, note,
          tenseName: tense.name, personLabel, personShort,
          english: Verbs.englishPhrase(gloss, p.id, tense.id), kind: kindFor(infinitive, tense.id, p.id, answer),
          tenseId: tense.id });
      }
    };
    /* A hundred and fifty verbs (Verbs.DRILL_VERBS), the regular ones, the
       irregular ones, or all of them. It used to be eight, which after a week
       meant the same forty forms over and over. */
    const kind = verbKind();
    // From the Levels tab, only that level's verbs: no B1 verbs in an A1 step.
    const scoped = pick && pick.kind === "verbset" ? pick.infinitives : null;
    const list = Verbs.DRILL_VERBS.filter((d) => (kind === "both"
      || (kind === "regular") === Verbs.drillKind(d.infinitive).regular)
      && (!scoped || scoped.has(d.infinitive)));
    for (const tense of wanted) {
      for (const d of list) {
        const listed = Verbs.VERBS.irregulars.find((v) => v.infinitive === d.infinitive);
        add(d.infinitive, d.gloss, (listed && listed.note) || tense.note, tense);
      }
    }
    const which = kind === "regular" ? "regular verbs" : kind === "irregular" ? "irregular verbs" : "regular and irregular verbs";
    const name = (scoped ? `${pick.name}: ` : "") + (!set ? `Every tense mixed together, ${which}`
      : `${wanted.map((t) => t.name).join(" and ")}, ${which}`);
    return { name, items, starter: true };
  }

  function drillItems(spec) {
    const [kind, key] = spec.split(":");
    const items = [];
    const push = (infinitive, gloss, tense, person, note) => {
      const answer = Verbs.conjugate(infinitive, tense.id, person.id);
      if (answer) {
        items.push({ infinitive, gloss, answer, note,
          tenseName: tense.name, personLabel: person.label,
          personShort: person.short,
          english: Verbs.englishPhrase(gloss, person.id, tense.id),
          kind: kindFor(infinitive, tense.id, person.id, answer), tenseId: tense.id });
      }
    };

    if (kind === "tense") {
      const tense = Verbs.VERBS.tenses.find((t) => t.id === key);
      for (const f of FAMILIES) for (const p of PERSONS) push(f.example, f.gloss, tense, p, tense.note);
      return { name: `${tense.name}, regular verbs`, items };
    }
    const verb = Verbs.VERBS.irregulars.find((v) => v.infinitive === key);
    for (const t of Verbs.VERBS.tenses) {
      if (!verb.forms[t.id]) continue;
      for (const p of PERSONS) push(verb.infinitive, verb.gloss, t, p, verb.note);
    }
    return { name: `${verb.infinitive}, ${verb.gloss}`, items };
  }

  $("screen-lessons").addEventListener("click", (e) => {
    const btn = e.target.closest('[data-act="drill"]');
    if (!btn) return;
    const spec = btn.closest("[data-drill]").dataset.drill;
    const built = drillItems(spec);
    if (!built.items.length) { toast("Nothing to drill in that table.", true); return; }
    pick = { kind: "drill", id: spec, name: built.name, items: built.items };
    state.settings.mode = "verbs";
    commit();
    drawModes();
    showScreen("practice");
    updateStartBlurb();
    resetPracticeView();
    startRound();
  });

  /* ------------------------------------------------------------------
     Manage
     ------------------------------------------------------------------ */

  let bankFilter = "all";
  let editingId = null;

  $("quick-filters").addEventListener("click", (e) => {
    const pill = e.target.closest(".pill");
    if (!pill) return;
    bankFilter = pill.dataset.filter;
    document.querySelectorAll("#quick-filters .pill").forEach((p) => p.classList.toggle("on", p === pill));
    renderBank();
  });

  $("filter").addEventListener("input", renderBank);

  const BANK_PAGE = 40;
  let bankShowAll = false;
  document.addEventListener("click", (e) => {
    if (e.target.id !== "btn-bank-all") return;
    bankShowAll = true;
    renderBank();
  });

  function renderBank() {
    const q = Engine.normalise($("filter").value);
    const withSentence = new Set(sentences().map((s) => s.wordId));
    const rows = words().filter((w) => {
      const p = prog(w.id);
      const band = Engine.bandForLevel(p.level);
      if (bankFilter === "disabled" && p.enabled !== false) return false;
      if (bankFilter !== "disabled" && bankFilter !== "all" && p.enabled === false) return false;
      if (bankFilter === "recognition" && band.key !== "recognition") return false;
      if (bankFilter === "production" && band.key !== "production") return false;
      if (bankFilter === "cloze" && band.key !== "cloze") return false;
      if (bankFilter === "nosentence" && !(band.key === "cloze" && !withSentence.has(w.id))) return false;
      if (q) {
        const hay = Engine.normalise([w.es, ...(w.es_alt || []), ...w.en, w.note || ""].join(" "));
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    rows.sort((a, b) => prog(b.id).level - prog(a.id).level || a.es.localeCompare(b.es, "es"));

    /* A thousand rows is eighty thousand pixels of table on a phone and a
       pause every time the screen opens. The first screenful, and the rest on
       request; the filter box finds anything further down. */
    const total = rows.length;
    const shown = bankShowAll ? rows : rows.slice(0, BANK_PAGE);
    const more = total > shown.length
      ? `<tr class="more-row"><td colspan="8"><button class="btn" type="button" id="btn-bank-all">Show all ${total} words</button>
           <span class="muted small">or type in the box above to find one</span></td></tr>`
      : "";

    $("bank-body").innerHTML = shown.map((w) => {
      const p = prog(w.id);
      const band = Engine.bandForLevel(p.level);
      const needsSentence = band.key === "cloze" && !withSentence.has(w.id);
      const acc = accuracy(p);
      if (editingId === w.id) return editRow(w);
      return `
        <tr class="${p.enabled === false ? "off" : ""}" data-id="${esc(w.id)}">
          <td class="es">${esc(w.es)}${needsSentence ? '<span class="flag">needs a sentence</span>' : ""}
            ${(w.es_alt || []).length ? `<div class="muted small">${esc(w.es_alt.join(", "))}</div>` : ""}</td>
          <td>${esc(w.en.join(", "))}
            ${w.note ? `<div class="muted small">${esc(w.note)}</div>` : ""}</td>
          <td class="lvl">${p.level}</td>
          <td class="small">${esc(band.label)}</td>
          <td class="mono small">${p.timesSeen}</td>
          <td class="mono small">${p.totalCorrect}</td>
          <td class="mono small">${p.totalWrong}${acc === null ? "" : `<div class="muted">${acc}%</div>`}</td>
          <td><div class="row-actions">
            <button class="btn" data-act="edit">Edit</button>
            <button class="btn" data-act="toggle">${p.enabled === false ? "Enable" : "Disable"}</button>
          </div></td>
        </tr>`;
    }).join("") + more || '<tr><td colspan="8" class="muted small">Nothing matches that filter.</td></tr>';
  }

  function editRow(w) {
    return `
      <tr class="edit-row" data-id="${esc(w.id)}"><td colspan="8">
        <div class="edit-grid">
          <label class="field"><span>Spanish</span><input data-f="es" value="${esc(w.es)}"></label>
          <label class="field"><span>Other accepted Spanish</span><input data-f="es_alt" value="${esc((w.es_alt || []).join(", "))}"></label>
          <label class="field"><span>English</span><input data-f="en" value="${esc(w.en.join(", "))}"></label>
          <label class="field"><span>Part of speech</span><input data-f="pos" value="${esc(w.pos || "")}"></label>
          <label class="field"><span>Note</span><input data-f="note" value="${esc(w.note || "")}"></label>
          <label class="field"><span>Level</span><input data-f="level" type="number" min="1" max="${Engine.CONFIG.LEVEL_CEILING}" value="${prog(w.id).level}"></label>
        </div>
        <div class="row-actions" style="margin-top:10px">
          <button class="btn primary" data-act="save">Save</button>
          <button class="btn" data-act="cancel">Cancel</button>
        </div>
      </td></tr>`;
  }

  $("bank-body").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const tr = btn.closest("tr");
    const id = tr.dataset.id;

    if (btn.dataset.act === "toggle") {
      const p = progWrite(id);
      p.enabled = p.enabled === false;
      // Stamped so sync can tell a disable happened after the last answer.
      // Without this, disabling a word here would be quietly switched back on
      // by another device that had merely practised it more recently.
      p.changedAt = new Date().toISOString();
      commit(); renderBank(); updateStartBlurb();
      return;
    }
    if (btn.dataset.act === "edit") { editingId = id; renderBank(); return; }
    if (btn.dataset.act === "cancel") { editingId = null; renderBank(); return; }

    if (btn.dataset.act === "save") {
      const get = (f) => tr.querySelector(`[data-f="${f}"]`).value.trim();
      const es = get("es");
      const en = get("en").split(",").map((s) => s.trim()).filter(Boolean);
      if (!es || !en.length) { toast("A word needs Spanish and at least one English answer.", true); return; }
      state.editedWords[id] = {
        es,
        es_alt: get("es_alt").split(",").map((s) => s.trim()).filter(Boolean),
        en,
        pos: get("pos"),
        note: get("note"),
      };
      const lvl = Number(get("level"));
      if (Number.isFinite(lvl)) {
        progWrite(id).level = Math.max(Engine.CONFIG.LEVEL_MIN, Math.min(Engine.CONFIG.LEVEL_CEILING, Math.round(lvl)));
      }
      editingId = null;
      commit(); renderBank(); refreshWordSelect();
      toast("Saved.");
    }
  });

  $("add-word").addEventListener("submit", (e) => {
    e.preventDefault();
    const es = $("nw-es").value.trim();
    const en = $("nw-en").value.split(",").map((s) => s.trim()).filter(Boolean);
    if (!es || !en.length) { toast("A word needs Spanish and at least one English answer.", true); return; }
    const clash = words().find((w) => Engine.normalise(w.es) === Engine.normalise(es));
    if (clash && !window.confirm(`"${clash.es}" is already in the bank. Add it again anyway?`)) return;

    state.customWords.push({
      id: makeWordId(es),
      es,
      es_alt: $("nw-alt").value.split(",").map((s) => s.trim()).filter(Boolean),
      en,
      pos: $("nw-pos").value.trim(),
      // A word added here carries its own topic; topics.js only files the seed.
      topic: $("nw-topic").value,
      note: $("nw-note").value.trim(),
    });
    commit();
    e.target.reset();
    renderBank(); refreshTopicSelect(); refreshWordSelect(); updateStartBlurb();
    toast(`Added "${es}".`);
  });

  function refreshTopicSelect() {
    const sel = $("nw-topic");
    const keep = sel.value;
    sel.innerHTML = '<option value="">(none)</option>'
      + TOPICS.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("");
    if (keep) sel.value = keep;
  }

  function refreshWordSelect() {
    const sel = $("ns-word");
    const keep = sel.value;
    const withSentence = new Set(sentences().map((s) => s.wordId));
    const list = words().slice().sort((a, b) => {
      // Words with no sentence first; those are the ones blocking cloze.
      const an = withSentence.has(a.id) ? 1 : 0;
      const bn = withSentence.has(b.id) ? 1 : 0;
      return an - bn || a.es.localeCompare(b.es, "es");
    });
    sel.innerHTML = list.map((w) =>
      `<option value="${esc(w.id)}">${esc(w.es)}${withSentence.has(w.id) ? "" : "  (no sentence yet)"}</option>`).join("");
    if (keep) sel.value = keep;
  }

  $("add-sentence").addEventListener("submit", (e) => {
    e.preventDefault();
    const es = $("ns-es").value.trim();
    const en = $("ns-en").value.trim();
    const wordId = $("ns-word").value;
    const m = es.match(/\{([^}]+)\}/);
    if (!m) { toast("Wrap the target form in curly braces, for example {comemos}.", true); return; }
    if (!en) { toast("Give the sentence an English translation.", true); return; }
    state.customSentences.push({ id: makeSentenceId(), wordId, es, answer: m[1].trim(), en });
    commit();
    e.target.reset();
    refreshWordSelect(); renderBank();
    toast(`Sentence added for "${(words().find((w) => w.id === wordId) || {}).es || wordId}".`);
  });

  /* ------------------------------------------------------------------
     Progress
     ------------------------------------------------------------------ */

  /* ------------------------------------------------------------------
     Levels

     A1 to B2 from levels.js, each step measured on what is already kept:
     word levels, the Verb endings record, grammar answers, Write it levels
     and Course units. A1 and A2 are passed by passing their test, which
     opens once most of the steps are done, or sooner as testing out; B1 and
     B2 by finishing every step. The next level is locked until then. Only
     the path is locked: the rest of the app stays open.
     ------------------------------------------------------------------ */
  const LEVELS = window.LEVELS || [];
  let orderCache = null;
  function wordsByOrder() {
    const all = words();
    if (!orderCache || orderCache.n !== all.length) {
      // Without the number words: they are the numbers step's, not a words step's.
      orderCache = { n: all.length, list: all.filter((w) => w.pos !== "number")
        .sort((x, y) => TeachingOrder.rankOf(x.id) - TeachingOrder.rankOf(y.id)) };
    }
    return orderCache.list;
  }
  const stepWords = (step) => (step.ids
    ? words().filter((w) => step.ids.includes(w.id))
    : wordsByOrder().slice(step.from, step.to)).filter((w) => prog(w.id).enabled !== false);

  /* Which level each word belongs to: the first level with a words step that
     includes it. A verb's level is its word's, so the A1 verb drills use the
     verbs A1 teaches, and B1's use all of them up to B1. */
  let levelIndexCache = null;
  function levelIndexOf(wordId) {
    if (!levelIndexCache || levelIndexCache.n !== words().length) {
      const map = new Map();
      LEVELS.forEach((lv, i) => lv.steps.filter((s) => s.kind === "words")
        .forEach((s) => stepWords(s).forEach((w) => { if (!map.has(w.id)) map.set(w.id, i); })));
      levelIndexCache = { n: words().length, map };
    }
    return levelIndexCache.map.has(wordId) ? levelIndexCache.map.get(wordId) : LEVELS.length - 1;
  }
  const verbLevelIndex = (infinitive) => {
    const w = words().find((x) => x.es === infinitive && x.pos === "verb") || words().find((x) => x.es === infinitive);
    return w ? levelIndexOf(w.id) : LEVELS.length - 1;
  };
  const verbScopes = (infinitive) => LEVELS.slice(verbLevelIndex(infinitive)).map((l) => l.id);
  const levelVerbs = (lv) => new Set(Verbs.DRILL_VERBS.map((d) => d.infinitive)
    .filter((inf) => verbLevelIndex(inf) <= LEVELS.indexOf(lv)));
  const ALL_TENSES = () => Verbs.DRILL_TENSES.map((t) => t.id);
  const tenseLabelOf = (id) => (Verbs.DRILL_TENSES.find((t) => t.id === id) || { name: id }).name.toLowerCase();

  function stepStatus(step, lv) {
    if (step.kind === "words") {
      const list = stepWords(step);
      const have = list.filter((w) => prog(w.id).level >= step.minLevel).length;
      const need = Math.ceil(list.length * step.share);
      return { done: list.length > 0 && have >= need, frac: need ? Math.min(1, have / need) : 1,
        text: `${have} of ${list.length} words at level ${step.minLevel} or above; ${need} needed` };
    }
    if (step.kind === "verbs") {
      const tenses = step.tense === "all" ? ALL_TENSES() : [step.tense];
      const kinds = [step.verbs];
      const need = Engine.DRILL_RECENT * 0.9;
      const parts = [];
      for (const t of tenses) for (const k of kinds) {
        const rec = (state.drills || {})[`${t}|${k}|${lv.id}`];
        const recent = rec ? rec.recent : "";
        const right = (recent.match(/1/g) || []).length;
        parts.push({ t, k, right, tried: recent.length, ok: recent.length >= Engine.DRILL_RECENT && right >= need });
      }
      const okCount = parts.filter((x) => x.ok).length;
      const frac = parts.reduce((n, x) => n + Math.min(1, x.right / need), 0) / parts.length;
      const text = parts.length === 1
        ? (parts[0].tried
          ? `${parts[0].right} of your last ${parts[0].tried} right; ${need} of 30 needed`
          : `Not started: ${need} of your last 30 answers right needed`)
        : `${okCount} of ${parts.length} at 27 of the last 30 right`
          + (parts.length > 2 ? "" : `: ${parts.map((x) => `${x.k} ${x.right}/${x.tried || 0}`).join(", ")}`);
      return { done: okCount === parts.length, frac, text };
    }
    if (step.kind === "numbers") {
      const st = numbersStanding();
      return { done: st.done, frac: Math.min(1, st.right / st.need),
        text: st.tried
          ? `${st.right} of your last ${st.tried} right; ${st.need} of 30 needed`
          : `Not started: ${st.need} of your last 30 answers right needed` };
    }
    if (step.kind === "grammar") {
      const lesson = GRAMMAR.lessons.find((l) => l.id === step.lesson);
      if (!lesson) return { done: true, frac: 1, text: "" };
      const right = lesson.items.filter((it) => { const r = grammarRec(lesson.id, it); return r && r.n && r.last !== "w"; }).length;
      const need = Math.ceil(lesson.items.length * 0.8);
      return { done: right >= need, frac: Math.min(1, right / need),
        text: `${right} of ${lesson.items.length} questions right last time; ${need} needed` };
    }
    if (step.kind === "write") {
      const ids = step.level === "mine"
        ? Object.keys(state.writing || {}).filter((id) => /^(s:|p\d)/.test(id))
        : WRITING.items.filter((x) => x.level === step.level).map((x) => x.id);
      const have = ids.filter((id) => Store.peekWriting(state, id).level >= 3).length;
      return { done: have >= step.count, frac: Math.min(1, have / step.count),
        text: `${Math.min(have, step.count)} of ${step.count} got right at least twice` };
    }
    if (step.kind === "course") {
      const units = step.units.map((id) => UNITS.find((u) => u.id === id)).filter(Boolean);
      const have = units.filter(unitDone).length;
      return { done: have === units.length, frac: units.length ? have / units.length : 1,
        text: `${have} of ${units.length} units finished` };
    }
    return { done: false, frac: 0, text: "" };
  }

  // Questions per part of a level test, and the test under way, if one is.
  const TEST_EACH = 5;
  let levelTest = null;

  /* Where a level's test stands, for a level that has one: how many steps
     open it, whether that many are done, and the record so far. */
  function testStanding(lv, steps) {
    if (!lv.test) return null;
    const count = steps.filter((x) => x.done).length;
    const need = Math.ceil(steps.length * lv.test.opensAt - 1e-9);
    const rec = (state.levelTests || {})[lv.id] || null;
    return { need, ready: count >= need, rec, passed: !!(rec && rec.passed) };
  }

  /* A level with a test is passed by passing it; one without, by finishing
     every step. The next level opens when this one is passed. `done` is the
     whole thing, test and every step, for the tick. */
  function levelStates() {
    let open = true;
    return LEVELS.map((lv) => {
      const steps = lv.steps.map((s) => ({ step: s, ...stepStatus(s, lv) }));
      const stepsDone = steps.every((x) => x.done);
      const test = testStanding(lv, steps);
      const passed = test ? test.passed : stepsDone;
      const st = { lv, steps, test, passed, done: passed && stepsDone, locked: !open,
        count: steps.filter((x) => x.done).length };
      if (!passed) open = false;
      return st;
    });
  }

  const shortDate = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };
  const testPassMark = (lv, of) => Math.ceil(of * lv.test.pass - 1e-9);
  const bar = (frac, done) => `<div class="level-bar${done ? " done" : ""}"><i style="width:${Math.round(frac * 100)}%"></i></div>`;

  function renderLevels() {
    renderTest();
    const states = levelStates();
    const current = states.find((x) => !x.passed && !x.locked) || null;
    const last = states[states.length - 1];
    const nextOf = (x) => states[states.indexOf(x) + 1] || null;
    if (current) {
      const prev = states[states.indexOf(current) - 1];
      const next = nextOf(current);
      const how = !next ? "Finish them all and you have finished the path."
        : current.test ? `Get ${current.test.need} done, pass the ${esc(current.lv.id)} test, and ${esc(next.lv.id)} opens.`
          : `Finish them all and ${esc(next.lv.id)} opens.`;
      $("level-head").innerHTML = `
        <h2>Working on ${esc(current.lv.id)}: ${esc(current.lv.title)}</h2>
        <p class="muted small">${prev ? `${esc(prev.lv.id)} ${prev.test ? "passed" : "done"}. ` : ""}${current.count} of ${current.steps.length} steps done.
          ${how} Focus on these; everything else in the app is extra.</p>
        ${bar(current.steps.reduce((n, x) => n + x.frac, 0) / current.steps.length, false)}`;
    } else {
      $("level-head").innerHTML = `<h2>Every level done</h2>
        <p class="muted small">Through ${esc(last.lv.id)} on everything this app can measure. The rest is people: speaking, listening, reading.</p>
        ${bar(1, true)}`;
    }
    $("level-list").innerHTML = states.map((x) => {
      const status = x.done ? "&#10003; done" : x.passed ? `&#10003; passed &middot; ${x.count} of ${x.steps.length}`
        : x.locked ? "locked" : `${x.count} of ${x.steps.length}`;
      const prev = states[states.indexOf(x) - 1];
      const nextLv = nextOf(x);
      return `<details class="pane level${x.done ? " done" : x.passed ? " passed" : ""}${x.locked ? " locked" : ""}" data-level="${esc(x.lv.id)}"${x === current ? " open" : ""}>
        <summary><span class="level-id">${esc(x.lv.id)}</span>
          <span class="level-title"><b>${esc(x.lv.title)}</b><span class="muted small">${esc(x.lv.goal)}</span></span>
          <span class="level-state">${status}</span></summary>
        <div class="level-body">
          ${x.locked ? `<p class="muted small">Opens when ${prev.test ? `you pass the ${esc(prev.lv.id)} test` : `every step of ${esc(prev.lv.id)} is done`}. This is what comes next:</p>` : ""}
          ${x.lv.note ? `<p class="small">${esc(x.lv.note)}</p>` : ""}
          <ol class="lsteps">${x.steps.map((s, i) => `
            <li class="lstep${s.done ? " done" : ""}" data-step="${esc(s.step.id)}">
              <span class="tick">${s.done ? "&#10003;" : i + 1}</span>
              <div><h3>${esc(s.step.name)}</h3>
                <p class="about muted small">${esc(s.step.about)}</p>
                <p class="measure">${esc(s.text)}</p>${bar(s.frac, s.done)}</div>
              <button class="btn${s.done || x.locked ? "" : " primary"}" type="button" data-practise="${esc(s.step.id)}"${x.locked ? " disabled" : ""}>${s.done ? "Again" : "Practise"}</button>
            </li>`).join("")}${x.test ? testRow(x, nextLv) : ""}</ol>
        </div></details>`;
    }).join("");
  }

  /* The test, as the last line of its level. */
  function testRow(x, nextLv) {
    const t = x.test, lv = x.lv;
    const of = TEST_EACH * 3;
    const rec = t.rec;
    const measure = t.passed
      ? `Passed${rec.passedAt ? ` on ${shortDate(rec.passedAt)}` : ""}, best ${Math.round(rec.best * 100)}%${rec.early ? ", tested out early" : ""}`
      : t.ready ? `Open: ${x.count} of ${x.steps.length} steps done.${rec && rec.tries ? ` Best so far ${Math.round(rec.best * 100)}%.` : ""}`
        : `Opens at ${t.need} of ${x.steps.length} steps; ${x.count} done.`;
    const label = t.passed ? "Again" : t.ready ? "Take the test" : "Test out";
    const primary = !t.passed && t.ready && !x.locked;
    return `
            <li class="lstep ltest${t.passed ? " done" : ""}" data-step="${esc(lv.id)}-test">
              <span class="tick">${t.passed ? "&#10003;" : "&#9733;"}</span>
              <div><h3>The ${esc(lv.id)} test</h3>
                <p class="about muted small">${of} questions: writing, listening and speaking, different every time.
                  ${testPassMark(lv, of)} right to pass${nextLv ? `, and ${esc(nextLv.lv.id)} opens` : ""}.</p>
                <p class="measure">${esc(measure)}</p>${bar(t.passed ? 1 : Math.min(1, x.count / t.need), t.passed)}</div>
              <button class="btn${primary ? " primary" : ""}" type="button" data-level-test="${esc(lv.id)}"${x.locked ? " disabled" : ""}>${label}</button>
            </li>`;
  }

  /* Practise starts exactly the round a step is measured on. */
  function practiseStep(step, lv) {
    todayRun = null;
    round = null; card = null;
    if (step.kind === "grammar") { practiseGrammar(step.lesson); return; }
    if (step.kind === "course") {
      const next = step.units.map((id) => UNITS.find((u) => u.id === id)).find((u) => u && !unitDone(u))
        || UNITS.find((u) => u.id === step.units[0]);
      openUnit = next ? next.id : null;
      showScreen("course");
      window.scrollTo(0, 0);
      return;
    }
    if (step.kind === "numbers") {
      pick = NUMBERS_PICK;
      state.settings.mode = "words";
    } else if (step.kind === "words") {
      pick = { kind: "set", id: step.id, name: step.name, ids: new Set(stepWords(step).map((w) => w.id)),
        minLevel: step.minLevel };
      state.settings.mode = "words";
      state.settings.pos = "all";
    } else if (step.kind === "verbs") {
      pick = { kind: "verbset", id: lv.id, name: `${lv.id} verbs`, infinitives: levelVerbs(lv) };
      state.settings.mode = "verbs";
      state.settings.tense = step.tense === "all" ? "mixed" : step.tense;
      state.settings.verbKind = step.verbs;
    } else if (step.kind === "write") {
      pick = null;
      state.settings.mode = "write";
      state.settings.writeLevel = step.level;
      state.settings.writeAnswer = "es";
    }
    commit();
    drawModes();
    showScreen("practice");
    updateStartBlurb();
    resetPracticeView();
    startRound();
    window.scrollTo(0, 0);
  }

  $("level-list").addEventListener("click", (e) => {
    const go = e.target.closest("[data-level-test]");
    if (go && !go.disabled) { openTest(go.dataset.levelTest); return; }
    const btn = e.target.closest("[data-practise]");
    if (!btn || btn.disabled) return;
    for (const lv of LEVELS) {
      const step = lv.steps.find((s) => s.id === btn.dataset.practise);
      if (step) { practiseStep(step, lv); return; }
    }
  });

  /* ------------------------------------------------------------------
     Level tests

     The end of A1 and of A2: five questions each of writing, listening and
     speaking, drawn afresh every time from what the level teaches, and a
     pass mark from levels.js. Answers here move nothing, no word's level and
     no Write it level: a test measures, practice teaches. The only thing
     kept is the result, in state.levelTests.

       writing    a Write it sentence of the level's write step, from English
       listening  a bank sentence made only of words this level and the ones
                  before teach, with at least one of this level's, read aloud
                  and typed back
       speaking   an example from the course frames of the level's units,
                  given in English and said in Spanish into the microphone;
                  where the browser cannot hear, said aloud and then typed

     Where the browser cannot read aloud, the listening questions are left
     out and the pass mark is taken of ten instead of fifteen.
     ------------------------------------------------------------------ */
  const SECTION = {
    write: { name: "Writing", ask: "Write this in Spanish" },
    listen: { name: "Listening", ask: "Type what you hear" },
    speak: { name: "Speaking", ask: "Say this in Spanish" },
  };
  /* A course example says it one way; these are the same answer for someone
     else saying it. */
  const SAID_ALSO = { "Soy inglés.": ["Soy inglesa."], "Soy ingeniero.": ["Soy ingeniera."] };
  /* A recogniser writes numbers as digits, and so do people typing what they
     heard: "a las 8" is "a las ocho". */
  const NUMBER_WORDS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez",
    "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte"];
  const spellNumbers = (t) => String(t).replace(/\b(\d{1,2})(?::00)?\b/g,
    (m, n) => (NUMBER_WORDS[Number(n)] || m));

  function testPools(lv) {
    const writeStep = lv.steps.find((s) => s.kind === "write");
    const write = writeStep ? WRITING.items.filter((x) => x.level === writeStep.level) : [];
    const known = new Set();
    for (const l of LEVELS.slice(0, LEVELS.indexOf(lv) + 1)) {
      for (const s of l.steps.filter((y) => y.kind === "words")) stepWords(s).forEach((w) => known.add(w.id));
      // The number words belong to the numbers step, not a words step.
      if (l.steps.some((y) => y.kind === "numbers")) words().filter((w) => w.pos === "number").forEach((w) => known.add(w.id));
    }
    const own = new Set(lv.steps.filter((s) => s.kind === "words").flatMap((s) => stepWords(s).map((w) => w.id)));
    const seen = new Set();
    const fits = Store.sentenceIndex(state).rows
      .filter((r) => !r.loose.length && r.needs.length && r.item.en && r.needs.every((id) => known.has(id)))
      .map((r) => ({ es: String(r.item.es).replace(/[{}]/g, ""), en: r.item.en, needs: r.needs }))
      .filter((x) => {
        const n = Engine.tokenise(x.es).length;
        const key = Engine.normalise(x.es);
        if (n < 3 || n > Engine.CONFIG.LISTEN_MAX_WORDS || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    const ownFits = fits.filter((x) => x.needs.some((id) => own.has(id)));
    const course = lv.steps.find((s) => s.kind === "course");
    const speak = (course ? course.units : []).map((id) => UNITS.find((u) => u.id === id)).filter(Boolean)
      .flatMap((u) => u.frames.flatMap((f) => f.examples.map(([es, en]) => ({ es, en }))));
    return { write, listen: ownFits.length >= TEST_EACH * 4 ? ownFits : fits, speak };
  }

  function openTest(levelId) {
    const lv = LEVELS.find((l) => l.id === levelId);
    const st = levelStates().find((x) => x.lv.id === levelId);
    if (!lv || !lv.test || !st || st.locked) return;
    stopHearing();
    levelTest = { lv, stage: "intro", early: !st.test.ready && !st.test.passed,
      count: st.count, steps: st.steps.length, need: st.test.need };
    renderTest();
    window.scrollTo(0, 0);
  }

  function startTest() {
    const t = levelTest;
    const pools = testPools(t.lv);
    const draw = (list, n) => Engine.shuffle(list).slice(0, n);
    const qs = [];
    for (const it of draw(pools.write, TEST_EACH)) {
      // Its own glosses only, the ones written for forms the bank does not
      // teach (pagué, llamarte); the level's words are what is being tested.
      qs.push({ section: "write", prompt: it.en, context: it.context || "", help: it.help || [],
        accepted: [it.es].concat(it.alt || []), reveal: it.es });
    }
    if (Speech.supported) {
      for (const x of draw(pools.listen, TEST_EACH)) qs.push({ section: "listen", say: x.es, en: x.en, accepted: [x.es], reveal: x.es });
    }
    for (const x of draw(pools.speak, TEST_EACH)) {
      qs.push({ section: "speak", prompt: x.en, accepted: [x.es].concat(SAID_ALSO[x.es] || []), reveal: x.es });
    }
    Object.assign(t, { stage: "question", qs, index: 0, results: [], typedSpeech: !Recogniser });
    renderTest();
    playTestQuestion();
  }

  function playTestQuestion(slow) {
    const q = levelTest && levelTest.qs && levelTest.qs[levelTest.index];
    if (q && q.section === "listen") sayListen(q.say, slow);
  }

  function gradeTest(q, typed) {
    if (q.section === "listen") {
      return Engine.checkHeard(spellNumbers(typed), spellNumbers(q.reveal), { typoTolerance: state.settings.typoTolerance });
    }
    // A recogniser's spelling of what it heard is not the learner's: one
    // letter out is let through when it did the writing.
    return Engine.checkAnswer(dropSubject(spellNumbers(typed)), withSwaps(q.accepted).map((a) => dropSubject(spellNumbers(a))), {
      typoTolerance: state.settings.typoTolerance || (q.section === "speak" && !(levelTest && levelTest.typedSpeech)),
    });
  }

  function answerTest(giveUp) {
    const t = levelTest;
    if (!t || t.stage !== "question") return;
    const box = $("test-answer");
    const typed = giveUp ? "" : box ? box.value : "";
    if (!giveUp && !typed.trim()) { if (box && !box.readOnly) box.focus(); return; }
    stopHearing();
    const q = t.qs[t.index];
    const res = giveUp ? { correct: false } : gradeTest(q, typed);
    t.results[t.index] = { right: !!res.correct, typed };
    t.stage = "answered";
    renderTest();
    const next = $("test-next");
    if (next) next.focus();
  }

  function nextTest() {
    const t = levelTest;
    if (!t || t.stage !== "answered") return;
    if (t.index + 1 < t.qs.length) {
      t.index += 1;
      t.stage = "question";
      renderTest();
      playTestQuestion();
      return;
    }
    const right = t.results.filter((r) => r.right).length;
    const of = t.qs.length;
    const before = (state.levelTests || {})[t.lv.id];
    const passed = right >= testPassMark(t.lv, of);
    t.firstPass = passed && !(before && before.passed);
    Store.recordLevelTest(state, t.lv.id, right / of, passed, t.early, new Date().toISOString());
    commit();
    Object.assign(t, { stage: "end", right, of, passed });
    renderTest();
    window.scrollTo(0, 0);
  }

  function closeTest() {
    stopHearing();
    if (Speech.supported) Speech.stop();
    levelTest = null;
    renderLevels();
    window.scrollTo(0, 0);
  }

  function renderTest() {
    const t = levelTest;
    const box = $("level-test");
    $("level-head").hidden = !!t;
    $("level-list").hidden = !!t;
    box.hidden = !t;
    if (!t) { box.innerHTML = ""; return; }
    const lv = t.lv;
    const nextLv = LEVELS[LEVELS.indexOf(lv) + 1];
    if (t.stage === "intro") {
      const listen = Speech.supported;
      const of = TEST_EACH * (listen ? 3 : 2);
      box.innerHTML = `
        <h2>The ${esc(lv.id)} test</h2>
        <p>${of} questions, about ten minutes: ${TEST_EACH} writing, ${listen ? `${TEST_EACH} listening, ` : ""}${TEST_EACH} speaking.
          ${testPassMark(lv, of)} right to pass${nextLv ? `, and ${esc(nextLv.id)} opens` : ""}.</p>
        <p class="muted small">Different questions every time, and as many goes as you like. Accents and capitals do not count.
          Nothing here changes your words' levels; only the result is kept.</p>
        ${t.early ? `<div class="test-note"><b>Testing out.</b> You have done ${t.count} of ${lv.id}'s ${t.steps} steps, and the test
          usually opens at ${t.need}. This is for someone who already has ${esc(lv.id)}: the same test and the same pass mark.
          Passing opens ${nextLv ? esc(nextLv.id) : "the next level"}, and ${esc(lv.id)}'s steps stay here to come back to.</div>` : ""}
        ${listen ? "" : `<p class="small">This browser cannot read aloud, so the listening questions are left out.</p>`}
        ${Recogniser ? `<p class="small">Speaking uses the microphone. The browser asks for it the first time.</p>`
          : `<p class="small">This browser cannot hear you, so for speaking, say the answer out loud and then type exactly what you said.</p>`}
        <div class="test-actions">
          <button class="btn primary" type="button" data-test="start">${t.early ? "Test out of" : "Start the"} ${esc(lv.id)}${t.early ? "" : " test"}</button>
          <button class="btn" type="button" data-test="close">Back</button>
        </div>`;
      return;
    }
    if (t.stage === "end") {
      const parts = Object.keys(SECTION).map((k) => {
        const idx = t.qs.map((q, i) => (q.section === k ? i : -1)).filter((i) => i >= 0);
        return idx.length ? { k, right: idx.filter((i) => t.results[i].right).length, of: idx.length } : null;
      }).filter(Boolean);
      const weakest = parts.slice().sort((a, b) => a.right / a.of - b.right / b.of)[0];
      const missed = t.qs.map((q, i) => ({ q, r: t.results[i] })).filter((x) => !x.r.right);
      const need = testPassMark(lv, t.of);
      box.innerHTML = `
        <h2>${t.passed ? "Passed" : "Not this time"}: ${t.right} of ${t.of}</h2>
        <p>${need} needed. ${parts.map((x) => `${SECTION[x.k].name} ${x.right} of ${x.of}`).join(" &middot; ")}.</p>
        ${t.passed
          ? `<p>${t.firstPass && nextLv ? `${esc(nextLv.id)} is open.` : `${esc(lv.id)} stays passed.`}${t.early ? ` ${esc(lv.id)}'s steps are still there, worth going back to for anything in the misses below.` : ""}</p>`
          : `<p>The weakest part was ${SECTION[weakest.k].name.toLowerCase()}. ${weakest.k === "write" ? "Write it, at this level's sentences, is the practice for that."
            : weakest.k === "listen" ? "The Listening mode in Practise is the practice for that." : "Saying the course frames aloud, in each unit's Say it step, is the practice for that."}
            The next go has different questions.</p>`}
        ${missed.length ? `<h3 class="test-missed-head">The ones you missed</h3><ul class="test-missed">${missed.map(({ q, r }) => `
          <li><span class="muted small">${SECTION[q.section].name}</span>
            ${q.prompt ? `<span>${esc(q.prompt)}</span>` : `<span class="muted">${esc(q.en)}</span>`}
            <span class="small">You: ${r.typed ? `<span lang="es">${esc(r.typed)}</span>` : "did not know"}</span>
            <span lang="es"><b>${esc(q.reveal)}</b></span></li>`).join("")}</ul>` : ""}
        <div class="test-actions">
          <button class="btn primary" type="button" data-test="close">Back to levels</button>
          ${t.passed ? "" : `<button class="btn" type="button" data-test="again">Try again</button>`}
        </div>`;
      return;
    }
    const q = t.qs[t.index];
    const res = t.stage === "answered" ? t.results[t.index] : null;
    const sec = SECTION[q.section];
    const mic = q.section === "speak" && !t.typedSpeech;
    const ask = q.section === "speak" && !mic ? "Say this in Spanish, out loud, then type what you said" : sec.ask;
    box.innerHTML = `
      <div class="test-top">
        <span class="muted small">The ${esc(lv.id)} test &middot; ${sec.name} &middot; ${t.index + 1} of ${t.qs.length}</span>
        <button class="btn ghost small" type="button" data-test="stop">Stop</button>
      </div>
      <div class="level-bar"><i style="width:${Math.round((t.index / t.qs.length) * 100)}%"></i></div>
      <p class="test-ask">${esc(ask)}</p>
      ${q.prompt ? `<p class="test-prompt">${esc(q.prompt)}</p>` : ""}
      ${q.context ? `<p class="muted small">${esc(q.context)}</p>` : ""}
      ${q.help && q.help.length ? `<p class="card-help">${q.help.map(([es, en]) =>
        `<span class="hchip"><b lang="es">${esc(es)}</b> ${esc(en)}</span>`).join("")}</p>` : ""}
      ${q.section === "listen" ? `<div class="test-actions">
          <button class="btn" type="button" data-test="play">${SPEAKER} Listen</button>
          <button class="btn" type="button" data-test="slow">Slower</button></div>` : ""}
      <form id="test-form" class="test-form" autocomplete="off">
        <input id="test-answer" type="text" lang="es" autocapitalize="off" autocorrect="off" spellcheck="false"
          aria-label="Your answer" placeholder="${mic ? "What the microphone heard" : "In Spanish"}"${mic ? " readonly" : ""}${res ? " disabled" : ""}
          value="${res ? esc(res.typed) : ""}">
        ${mic && !res ? `<button class="btn" type="button" id="test-mic" data-test="mic">Speak</button>` : ""}
        ${res ? "" : `<button class="btn primary" type="submit">Check</button>`}
      </form>
      ${mic && !res ? `<p class="muted small">Press Speak, say it, and press Check. Say it again as often as you need; only the last go counts.</p>` : ""}
      ${res ? "" : `<button class="btn ghost small test-skip" type="button" data-test="skip">I don't know</button>`}
      ${res ? `<div class="test-verdict ${res.right ? "good" : "bad"}">
          <b>${res.right ? "Right" : "Not this one"}</b>
          <span lang="es">${esc(q.reveal)}</span>${q.section === "listen" ? `<span class="muted small">${esc(q.en)}</span>` : ""}
        </div>
        <div class="test-actions"><button class="btn primary" type="button" id="test-next" data-test="next">${t.index + 1 < t.qs.length ? "Next" : "See the result"}</button></div>` : ""}`;
    if (!res && !mic) {
      const input = $("test-answer");
      if (input) input.focus();
    }
  }

  $("level-test").addEventListener("submit", (e) => {
    e.preventDefault();
    answerTest();
  });
  $("level-test").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-test]");
    if (!btn || !levelTest) return;
    const what = btn.dataset.test;
    if (what === "start" || what === "again") { startTest(); return; }
    if (what === "close") { closeTest(); return; }
    if (what === "next") { nextTest(); return; }
    if (what === "skip") { answerTest(true); return; }
    if (what === "play") { playTestQuestion(false); return; }
    if (what === "slow") { playTestQuestion(true); return; }
    if (what === "mic") {
      if (hearing) stopHearing();
      else {
        hear(SPOKEN, { box: $("test-answer"), key: btn, fresh: true,
          // No microphone after all: say it aloud and type it, as where there is none.
          onBlocked: () => { if (levelTest) { levelTest.typedSpeech = true; renderTest(); } } });
      }
      return;
    }
    if (what === "stop") {
      // Ten minutes in is a lot to lose to a stray tap, so it asks twice.
      if (!btn.classList.contains("sure")) {
        btn.classList.add("sure");
        btn.textContent = "Stop and lose this go?";
        setTimeout(() => { if (btn.isConnected) { btn.classList.remove("sure"); btn.textContent = "Stop"; } }, 4000);
        return;
      }
      closeTest();
    }
  });

  function renderProgress() {
    const all = words();
    const counts = { recognition: 0, production: 0, cloze: 0 };
    let seen = 0, right = 0, wrong = 0, almost = 0, atCeiling = 0;
    for (const w of all) {
      const p = prog(w.id);
      /* Only words you have met go in a band. A word never seen sits at level
         1, which is the recognition band, and counting it there put 877
         unmet words under Recognition beside 238 words seen. */
      if (p.timesSeen) {
        counts[Engine.bandForLevel(p.level).key] += 1;
        seen += 1;
      }
      right += p.totalCorrect;
      wrong += p.totalWrong;
      almost += p.totalAlmost || 0;
      if (p.level >= Engine.CONFIG.BAND_CLOZE_TOP) atCeiling += 1;
    }
    // The bars share out the words you have met; the rest are a line of their own.
    const total = seen || 1;
    const unmet = all.length - seen;
    $("bands-title").textContent = seen
      ? `Where your ${seen} ${seen === 1 ? "word sits" : "words sit"}`
      : "Where your words sit";

    $("band-bars").innerHTML = [
      ["Recognition", "L1 to L3", counts.recognition, ""],
      ["Production", "L4 to L7", counts.production, "b2"],
      ["Cloze", "L8 and up", counts.cloze, "b3"],
    ].map(([name, range, n, cls]) => `
      <div class="band-row">
        <div class="band-name">${name}<div class="muted small">${range}</div></div>
        <div class="band-track"><i class="${cls}" style="width:${(n / total) * 100}%"></i></div>
        <div class="band-count">${n}</div>
      </div>`).join("")
      + `<p class="muted small bands-unmet">${seen
        ? `${unmet} of the ${all.length} words in the bank not met yet.`
        : `None of the ${all.length} words in the bank met yet: start a round and they will appear here.`}</p>`;

    const answered = right + wrong;
    $("progress-stats").innerHTML = [
      stat(all.length, "words in bank"),
      stat(seen, "words seen"),
      stat(atCeiling, "at level 10 or above"),
      stat(answered ? Math.round((right / answered) * 100) + "%" : "-", "lifetime accuracy"),
      stat(answered, "cards answered"),
      stat(almost, "near misses"),
      stat(state.stats.rounds, "rounds done"),
    ].join("");

    /* The words that are not going in. Sorted by how many misses are standing
       against them, so the worst of it is at the top, and capped at a dozen
       because a list of fifty is a reason to give up rather than a thing to
       work on. */
    const sticking = all
      .map((w) => ({ w, p: prog(w.id) }))
      .filter((x) => Engine.isSticking(x.p))
      .sort((a, b) => (b.p.lapses || 0) - (a.p.lapses || 0) || a.p.level - b.p.level)
      .slice(0, 12);

    $("sticking-body").innerHTML = sticking.length
      ? sticking.map(({ w, p }) => `
          <tr>
            <td class="es">${esc(w.es)}</td>
            <td>${esc(w.en.join(", "))}</td>
            <td class="lvl">${p.level}</td>
            <td class="mono">${p.lapses}</td>
            <td class="mono small">${accuracy(p) === null ? "-" : accuracy(p) + "%"}</td>
          </tr>`).join("")
      : '<tr><td colspan="5" class="muted small">Nothing sticking yet. Long may it last.</td></tr>';

    const streaks = all
      .map((w) => ({ w, p: prog(w.id) }))
      .filter((x) => x.p.correctStreak > 0)
      .sort((a, b) => b.p.correctStreak - a.p.correctStreak || b.p.level - a.p.level)
      .slice(0, 12);

    $("streak-body").innerHTML = streaks.length
      ? streaks.map(({ w, p }) => `
          <tr>
            <td class="es">${esc(w.es)}</td>
            <td>${esc(w.en.join(", "))}</td>
            <td class="lvl">${p.level}</td>
            <td class="mono">${p.correctStreak}</td>
            <td class="mono small">${accuracy(p) === null ? "-" : accuracy(p) + "%"}</td>
          </tr>`).join("")
      : '<tr><td colspan="5" class="muted small">No streaks yet; answer a few cards.</td></tr>';
  }

  /* ------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------ */

  if (loaded.warning) toast(loaded.warning, true);
  // The head script has already set the attribute; this keeps the meta colour
  // and the stored value in step with it.
  applyTheme(loadTheme());
  /* No voice, no Listen mode and no "tap to hear" hints. Everything else
     works as it did before there was any sound. */
  document.body.classList.toggle("no-speech", !Speech.supported);
  document.querySelector('#modes [data-mode="listen"]').hidden = !Speech.supported;
  drawSoundToggle();
  drawSync();
  /* A pairing link opened on the second device. Taken before the first sync,
     so the very next thing that happens is a pull from the box the link
     names, and the hash is cleared straight afterwards: leaving the code in
     the address bar puts it in the history and in anything that reads a
     shared screen. Not quiet, because the whole point is to know it worked. */
  if (Sync.readPairingLink(location.hash)) {
    const paired = Sync.readPairingLink(location.hash);
    rememberSync(paired);
    history.replaceState(null, "", location.pathname + location.search);
    /* One message, after the first sync rather than before it: "paired" and
       "paired and your progress is actually here" are different things to be
       told, and only the second is the one worth celebrating. */
    doSync({ quiet: true }).then((worked) => {
      toast(worked
        ? "Paired with your other device, and your progress is here."
        : "Paired, but the first sync failed. Try Sync now from the menu.", !worked);
    });
  } else {
    // On load, not blocking it: the app is already usable by the time this runs.
    doSync({ quiet: true });
  }
  startGoogle();
  maybeNudgeBackup();
  /* Ask the browser to treat this site's storage as something to keep, not
     a cache to clear when space runs short. Chrome mostly says yes; Safari
     promises nothing, which is why Google Drive exists. */
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  refreshMenu();
  applyPace();
  drawModes();
  refreshTopicSelect();
  refreshWordSelect();
  updateStartBlurb();
  resetPracticeView();

  // Enter moves on from the verdict as well as submitting the answer, so a
  // round can be done without touching the mouse.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    if ($("card").hidden) return;
    // Writing a hook: Enter is a new line there, not Next.
    if (e.target && e.target.id === "hook-input") return;
    // On an introduction the only action is Got it.
    if (card && card.intro) { e.preventDefault(); $("btn-got").click(); return; }
    // On a tile card Enter checks what has been placed so far.
    if (card && card.band.key === "build" && $("verdict").hidden) {
      e.preventDefault(); $("btn-build-check").click(); return;
    }
    if ($("verdict").hidden) return;
    e.preventDefault();
    // Enter takes the primary action, which on an amber card is the second
    // go. Only the first one, though: past that, Enter has to mean Next, or
    // a card you cannot spell becomes a card you cannot leave.
    const retryOffered = !$("btn-retry").hidden && retypes === 0;
    (retryOffered ? $("btn-retry") : $("btn-next")).click();
  });

  window.addEventListener("beforeunload", () => Store.saveNow(state));

  // Handy in the console while extending the bank by hand.
  window.Idioma = { get state() { return state; }, get round() { return round; }, get today() { return todayRun; },
    get levelTest() { return levelTest; }, testPools: (id) => testPools(LEVELS.find((l) => l.id === id)), gradeTest, Engine, Store, toast, glossFor, tappable , pickGrammarRound, topicStanding, checkTask,
    markWrite: (item, typed) => { const keep = card; card = writeCard(item); try { return gradeWrite(typed); } finally { card = keep; } } };
})();
