/*
 * Text preprocessing for the "Text preprocessing" lab and the other Path E labs: Unicode
 * normalisation, tokenising into words, scikit-learn's English stop words, and the Porter
 * stemmer. Checked against Python (unicodedata, scikit-learn, NLTK) in tests/nlp.test.ts.
 */

/** Words and numbers, keeping inner apostrophes ("doesn't", "film's"); hyphens split. */
const WORD = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;

export function words(text: string): string[] {
  return text.match(WORD) ?? [];
}

/** NFKC folds look-alikes into one form: the ligature "ﬁ" becomes "fi", full-width "Ａ" becomes "A". */
export const nfkc = (s: string) => s.normalize("NFKC");

/** Remove accents: split letters from their combining marks (NFD), then drop the marks. */
export const stripAccents = (s: string) => s.normalize("NFD").replace(/\p{Mn}/gu, "");

/**
 * Undo a common mix-up: text in Windows-1252 read as ISO-8859-1, which turns curly quotes and
 * dashes into invisible C1 control characters (U+0080–U+009F). Only the characters Windows-1252
 * defines are mapped.
 */
const CP1252: Record<number, string> = {
  0x80: "€", 0x82: "‚", 0x83: "ƒ", 0x84: "„", 0x85: "…", 0x86: "†", 0x87: "‡", 0x88: "ˆ", 0x89: "‰", 0x8a: "Š", 0x8b: "‹", 0x8c: "Œ", 0x8e: "Ž",
  0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—", 0x98: "˜", 0x99: "™", 0x9a: "š", 0x9b: "›", 0x9c: "œ", 0x9e: "ž", 0x9f: "Ÿ",
};
export const fixCp1252 = (s: string) => s.replace(/[\u0080-\u009f]/g, (c) => CP1252[c.charCodeAt(0)] ?? c);

/** Code points as U+XXXX labels, for showing what a string really contains. */
export const codePoints = (s: string) => Array.from(s, (c) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`);

/** scikit-learn's built-in English stop-word list (sklearn.feature_extraction.text.ENGLISH_STOP_WORDS), 318 words. */
export const STOP_WORDS: ReadonlySet<string> = new Set(
  (
    "a about above across after afterwards again against all almost alone along already also although always am among amongst amoungst amount an and another any anyhow anyone anything anyway anywhere are around as at back be became because become becomes becoming been before beforehand behind being below beside besides between beyond bill both bottom but by call can cannot cant co con could couldnt cry de describe detail do done down due during each eg eight either eleven else elsewhere empty enough etc even ever every everyone everything everywhere except few fifteen fifty fill find fire first five for former formerly forty found four from front full further get give go had has hasnt have he hence her here hereafter hereby herein hereupon hers herself him himself his how however hundred i ie if in inc indeed interest into is it its itself keep last latter latterly least less ltd made many may me meanwhile might mill mine more moreover most mostly move much must my myself name namely neither never nevertheless next nine no nobody none noone nor not nothing now nowhere of off often on once one only onto or other others otherwise our ours ourselves out over own part per perhaps please put rather re same see seem seemed seeming seems serious several she should show side since sincere six sixty so some somehow someone something sometime sometimes somewhere still such system take ten than that the their them themselves then thence there thereafter thereby therefore therein thereupon these they thick thin third this those though three through throughout thru thus to together too top toward towards twelve twenty two un under until up upon us very via was we well were what whatever when whence whenever where whereafter whereas whereby wherein whereupon wherever whether which while whither who whoever whole whom whose why will with within without would yet you your yours yourself yourselves"
  ).split(" "),
);

/** Words that reverse or weaken what follows; used to show what a stop-word list can delete. */
export const NEGATIONS: ReadonlySet<string> = new Set(["not", "no", "never", "nor", "nothing", "none", "nobody", "neither", "cannot", "without"]);
export const isNegation = (w: string) => NEGATIONS.has(w) || w.endsWith("n't");

/* ---------- Porter stemmer ---------- */

/*
 * M. F. Porter, "An algorithm for suffix stripping" (1980), with the small changes Porter made in
 * his own reference implementations — NLTK's PorterStemmer(mode=MARTIN_EXTENSIONS), which this
 * follows step by step: words of two letters or fewer are left alone, step 2 has "bli" → "ble"
 * instead of "abli" → "able", and adds "logi" → "log".
 */
const VOWELS = new Set(["a", "e", "i", "o", "u"]);

function consonantFlags(w: string) {
  const flags: boolean[] = [];
  for (let i = 0; i < w.length; i++) {
    const ch = w[i];
    flags.push(VOWELS.has(ch) ? false : ch === "y" ? (i === 0 ? true : !flags[i - 1]) : true);
  }
  return flags;
}
const isConsonant = (w: string, i: number) => consonantFlags(w.slice(0, i + 1))[i];

/** The measure m: the number of vowel–consonant sequences in [C](VC)^m[V]. */
export function measure(stem: string) {
  const f = consonantFlags(stem);
  let m = 0;
  for (let i = 1; i < f.length; i++) if (!f[i - 1] && f[i]) m++;
  return m;
}
const containsVowel = (stem: string) => consonantFlags(stem).some((c) => !c);
const endsDoubleConsonant = (w: string) => w.length >= 2 && w.at(-1) === w.at(-2) && isConsonant(w, w.length - 1);
const endsCvc = (w: string) =>
  w.length >= 3 && isConsonant(w, w.length - 3) && !isConsonant(w, w.length - 2) && isConsonant(w, w.length - 1) && !["w", "x", "y"].includes(w.at(-1)!);

type Rule = [suffix: string, replacement: string, condition: ((stem: string) => boolean) | null];

function applyRules(word: string, rules: Rule[]) {
  for (const [suffix, replacement, condition] of rules) {
    if (suffix === "*d" && endsDoubleConsonant(word)) {
      const stem = word.slice(0, -2);
      return !condition || condition(stem) ? stem + replacement : word;
    }
    if (word.endsWith(suffix)) {
      const stem = suffix ? word.slice(0, -suffix.length) : word;
      return !condition || condition(stem) ? stem + replacement : word;
    }
  }
  return word;
}

const m0 = (s: string) => measure(s) > 0;
const m1 = (s: string) => measure(s) > 1;

function step1a(w: string) {
  return applyRules(w, [
    ["sses", "ss", null],
    ["ies", "i", null],
    ["ss", "ss", null],
    ["s", "", null],
  ]);
}

function step1b(w: string) {
  if (w.endsWith("eed")) {
    const stem = w.slice(0, -3);
    return measure(stem) > 0 ? stem + "ee" : w;
  }
  let stem: string | null = null;
  for (const suffix of ["ed", "ing"])
    if (w.endsWith(suffix) && containsVowel(w.slice(0, -suffix.length))) {
      stem = w.slice(0, -suffix.length);
      break;
    }
  if (stem === null) return w;
  const last = stem.at(-1)!;
  return applyRules(stem, [
    ["at", "ate", null],
    ["bl", "ble", null],
    ["iz", "ize", null],
    ["*d", last, () => !["l", "s", "z"].includes(last)],
    ["", "e", (s) => measure(s) === 1 && endsCvc(s)],
  ]);
}

const step1c = (w: string) => applyRules(w, [["y", "i", containsVowel]]);

const step2 = (w: string) =>
  applyRules(w, [
    ["ational", "ate", m0],
    ["tional", "tion", m0],
    ["enci", "ence", m0],
    ["anci", "ance", m0],
    ["izer", "ize", m0],
    ["bli", "ble", m0],
    ["alli", "al", m0],
    ["entli", "ent", m0],
    ["eli", "e", m0],
    ["ousli", "ous", m0],
    ["ization", "ize", m0],
    ["ation", "ate", m0],
    ["ator", "ate", m0],
    ["alism", "al", m0],
    ["iveness", "ive", m0],
    ["fulness", "ful", m0],
    ["ousness", "ous", m0],
    ["aliti", "al", m0],
    ["iviti", "ive", m0],
    ["biliti", "ble", m0],
    ["logi", "log", m0],
  ]);

const step3 = (w: string) =>
  applyRules(w, [
    ["icate", "ic", m0],
    ["ative", "", m0],
    ["alize", "al", m0],
    ["iciti", "ic", m0],
    ["ical", "ic", m0],
    ["ful", "", m0],
    ["ness", "", m0],
  ]);

const step4 = (w: string) =>
  applyRules(w, [
    ["al", "", m1],
    ["ance", "", m1],
    ["ence", "", m1],
    ["er", "", m1],
    ["ic", "", m1],
    ["able", "", m1],
    ["ible", "", m1],
    ["ant", "", m1],
    ["ement", "", m1],
    ["ment", "", m1],
    ["ent", "", m1],
    ["ion", "", (s) => measure(s) > 1 && ["s", "t"].includes(s.at(-1) ?? "")],
    ["ou", "", m1],
    ["ism", "", m1],
    ["ate", "", m1],
    ["iti", "", m1],
    ["ous", "", m1],
    ["ive", "", m1],
    ["ize", "", m1],
  ]);

function step5a(w: string) {
  if (!w.endsWith("e")) return w;
  const stem = w.slice(0, -1);
  const m = measure(stem);
  return m > 1 || (m === 1 && !endsCvc(stem)) ? stem : w;
}

const step5b = (w: string) => applyRules(w, [["ll", "l", () => measure(w.slice(0, -1)) > 1]]);

export function porterStem(word: string) {
  const w = word.toLowerCase();
  if (w.length <= 2) return w;
  return step5b(step5a(step4(step3(step2(step1c(step1b(step1a(w))))))));
}

/* ---------- A configurable pipeline ---------- */

export interface Pipeline {
  fixEncoding: boolean;
  nfkc: boolean;
  lowercase: boolean;
  stripAccents: boolean;
  removeStopWords: boolean;
  keepNegations: boolean;
  stem: boolean;
}

export const RAW_PIPELINE: Pipeline = { fixEncoding: false, nfkc: false, lowercase: false, stripAccents: false, removeStopWords: false, keepNegations: false, stem: false };

/** Text → tokens, applying the chosen steps in a fixed order. */
export function preprocess(text: string, p: Pipeline): string[] {
  let t = text;
  if (p.fixEncoding) t = fixCp1252(t);
  if (p.nfkc) t = nfkc(t);
  if (p.lowercase) t = t.toLowerCase();
  if (p.stripAccents) t = stripAccents(t);
  let toks = words(t);
  if (p.removeStopWords) toks = toks.filter((w) => !STOP_WORDS.has(w.toLowerCase()) || (p.keepNegations && isNegation(w.toLowerCase())));
  if (p.stem) toks = toks.map(porterStem);
  return toks;
}
