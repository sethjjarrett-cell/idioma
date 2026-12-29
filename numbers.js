/* Numbers, drilled on their own.

   The number words used to come in among the ordinary new words, because
   teaching order put them early: a learner working through Words 151 to 300
   met diecinueve, treinta, cuarenta, cincuenta, sesenta and the rest one
   after another, fourteen rounds' worth of new words that were all numbers.
   Learning them as words is the wrong way round in any case. Nobody needs
   cuarenta as a vocabulary item; they need 47 to come out as cuarenta y
   siete, and cuarenta y siete heard at a till to come back as 47. That is a
   system, and it is drilled here as one: random numbers, three ways round.

     write  47 shown, typed in Spanish words (up to 999 only)
     read   cuarenta y siete shown, typed as digits
     hear   cuarenta y siete read aloud, typed as digits

   The numbers are drawn the way a day in Spain uses them: mostly up to a
   hundred (ages, times, prices, the bus), some hundreds, and a few years
   and thousands. Nothing here touches the page, so the tests can run it
   without a browser. */
(function () {
  const ONES = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve",
    "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve",
    "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis",
    "veintisiete", "veintiocho", "veintinueve"];
  const TENS = { 3: "treinta", 4: "cuarenta", 5: "cincuenta", 6: "sesenta", 7: "setenta", 8: "ochenta", 9: "noventa" };
  const HUNDREDS = { 1: "ciento", 2: "doscientos", 3: "trescientos", 4: "cuatrocientos", 5: "quinientos",
    6: "seiscientos", 7: "setecientos", 8: "ochocientos", 9: "novecientos" };

  function below100(n) {
    if (n < 30) return ONES[n];
    const t = Math.floor(n / 10), u = n % 10;
    return u ? `${TENS[t]} y ${ONES[u]}` : TENS[t];
  }

  function below1000(n) {
    if (n === 100) return "cien";
    if (n < 100) return below100(n);
    const h = Math.floor(n / 100), rest = n % 100;
    return rest ? `${HUNDREDS[h]} ${below100(rest)}` : HUNDREDS[h];
  }

  /* 0 to 999,999 in words, the way you would count them: uno, not un. Before
     mil the one shortens (veintiún mil), and a thousand on its own is mil,
     never un mil. */
  function spell(n) {
    n = Math.floor(Number(n));
    if (!Number.isFinite(n) || n < 0 || n > 999999) return "";
    if (n < 1000) return below1000(n);
    const k = Math.floor(n / 1000), rest = n % 1000;
    const head = k === 1 ? "mil" : `${below1000(k).replace(/veintiuno$/, "veintiún").replace(/uno$/, "un")} mil`;
    return rest ? `${head} ${below1000(rest)}` : head;
  }

  /* Every spelling that is right for n, the counting one first. Before a
     feminine noun uno is una and the hundreds end in -as (doscientas
     personas), and a learner who writes those has not got the number wrong. */
  function spellings(n) {
    const main = spell(n);
    if (!main) return [];
    const fem = main.replace(/uno$/, "una").replace(/ientos\b/g, "ientas");
    return fem === main ? [main] : [main, fem];
  }

  // Written the Spanish way: no separator up to 9999 (2026, 1250), a point
  // above that (12.500), which is what a price tag or a receipt shows.
  const digits = (n) => (n < 10000 ? String(n) : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."));

  /* Digits typed or recognised, with or without a thousands point or comma
     and with any spaces: "1.250", "1,250" and "1 250" are all 1250. Anything
     that is not a plain number is null. */
  function readDigits(text) {
    const s = String(text == null ? "" : text).trim().replace(/[\s.,]/g, "");
    return /^\d{1,7}$/.test(s) ? Number(s) : null;
  }

  // Accents and case do not decide whether a number is right.
  const flat = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-zñ ]/g, " ").replace(/\s+/g, " ").trim();

  /* What number some Spanish words spell, or null. Only for numbers the
     drill asks, so a lookup is simpler and surer than a parser. */
  let table = null;
  function readWords(text) {
    if (!table) {
      table = new Map();
      for (let n = 0; n < 10000; n++) for (const s of spellings(n)) table.set(flat(s), n);
      table.set("un", 1); table.set("una", 1);
    }
    const key = flat(text);
    return table.has(key) ? table.get(key) : null;
  }

  // How often each range comes up, out of 100.
  const SPREAD = [
    { share: 25, from: 0, to: 20 },
    { share: 45, from: 21, to: 99 },
    { share: 18, from: 100, to: 999 },
    { share: 6, from: 1950, to: 2035 },     // years
    { share: 6, from: 1000, to: 9999 },
  ];

  function drawNumber(rand = Math.random) {
    let r = rand() * 100;
    let band = SPREAD[SPREAD.length - 1];
    for (const b of SPREAD) { if (r < b.share) { band = b; break; } r -= b.share; }
    return band.from + Math.floor(rand() * (band.to - band.from + 1));
  }

  /* A round: `size` different numbers, each with a way round. Write comes up
     half the time, because producing the words is the hard part; hear only
     when the device can speak, and otherwise read takes its place.

     Write stops at WRITE_MAX. At A1 you need to say a price or an age, not
     spell nueve mil setecientos; the years and thousands are there to be
     understood, read or heard and typed as digits, so how they are built
     goes in without having to be produced perfectly. */
  const WRITE_MAX = 999;
  function round(size, options = {}) {
    const rand = options.rand || Math.random;
    const canHear = !!options.canHear;
    const seen = new Set(), out = [];
    for (let guard = 0; out.length < size && guard < size * 50; guard++) {
      const n = drawNumber(rand);
      if (seen.has(n)) continue;
      seen.add(n);
      const r = rand();
      let dir = r < 0.5 ? "write" : (canHear && r >= 0.75) ? "hear" : "read";
      if (dir === "write" && n > WRITE_MAX) dir = canHear && rand() < 0.5 ? "hear" : "read";
      out.push({ n, dir });
    }
    return out;
  }

  /* An answer against the number asked. Digits for read and hear; for write,
     the words, where a slip of a letter in the right number is almost, and
     a different number spelt correctly is simply wrong, because cuarenta y
     seis for 47 is not a typo. */
  function grade(item, typed) {
    const n = item.n;
    const out = (correct, almost, reason) => ({ correct, almost, reason: reason || null });
    if (item.dir !== "write") {
      const got = readDigits(typed);
      if (got !== null) return out(got === n, false, got === n ? null : "another number");
      // Spelt out instead is still understood.
      const said = readWords(typed);
      return out(said === n, false, said === n ? null : "another number");
    }
    const asked = new Set(spellings(n).map(flat));
    if (asked.has(flat(typed))) return out(true, false);
    if (readDigits(typed) !== null) return out(false, false, "in words, not digits");
    const said = readWords(typed);
    if (said !== null) return out(false, false, "another number");
    // One letter out, over the whole answer: a typing slip, not a wrong number.
    const t = flat(typed);
    const near = [...asked].some((a) => closeEnough(t, a));
    return out(false, near, near ? "a letter out" : null);
  }

  function closeEnough(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
    }
    return d[a.length][b.length] <= 1;
  }

  const api = { spell, spellings, digits, readDigits, readWords, drawNumber, round, grade, SPREAD, WRITE_MAX };
  if (typeof window !== "undefined") window.Numbers = api;
  if (typeof module !== "undefined") module.exports = api;
})();
