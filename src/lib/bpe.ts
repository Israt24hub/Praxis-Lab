/*
 * Subword tokenisation for the "Tokenization" lab: byte-pair encoding (BPE) as Sennrich, Haddow
 * and Birch introduced it for translation, with the same rules as their reference code subword-nmt
 * (an end-of-word marker on the last character; the most frequent pair is merged, ties going to
 * the larger pair in string order; learning stops below a pair frequency of 2), and WordPiece's
 * greedy longest-match-first segmentation as BERT uses it. Checked against subword-nmt and
 * Hugging Face tokenizers in tests/nlp.test.ts.
 */
export const EOW = "</w>";
const SEP = "\u0001";
const key = (a: string, b: string) => a + SEP + b;

export type Merge = readonly [string, string];

export interface BpeModel {
  merges: Merge[];
  /** How often each merged pair occurred when it was chosen. */
  frequencies: number[];
  ranks: Map<string, number>;
}

/** Split a word into characters, with the end-of-word marker joined to the last one. */
export const initialSymbols = (word: string) => {
  const chars = Array.from(word);
  chars[chars.length - 1] += EOW;
  return chars;
};

/** Is pair (a, b) more frequent than (c, d), breaking ties as Python's max over (count, pair) does? */
function better(n1: number, a: string, b: string, n2: number, c: string, d: string) {
  if (n1 !== n2) return n1 > n2;
  if (a !== c) return a > c;
  return b > d;
}

/** A max-heap of (count, pair) with lazy deletion: stale entries are skipped when popped. */
class PairHeap {
  private h: [number, string, string][] = [];
  push(n: number, a: string, b: string) {
    const h = this.h;
    h.push([n, a, b]);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!better(h[i][0], h[i][1], h[i][2], h[p][0], h[p][1], h[p][2])) break;
      [h[i], h[p]] = [h[p], h[i]];
      i = p;
    }
  }
  pop() {
    const h = this.h;
    const top = h[0];
    const last = h.pop()!;
    if (h.length) {
      h[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < h.length && better(h[l][0], h[l][1], h[l][2], h[m][0], h[m][1], h[m][2])) m = l;
        if (r < h.length && better(h[r][0], h[r][1], h[r][2], h[m][0], h[m][1], h[m][2])) m = r;
        if (m === i) break;
        [h[i], h[m]] = [h[m], h[i]];
        i = m;
      }
    }
    return top;
  }
  get size() {
    return this.h.length;
  }
}

/** Merge every non-overlapping occurrence of (a, b), left to right. */
function mergeSymbols(syms: string[], a: string, b: string) {
  const out: string[] = [];
  for (let i = 0; i < syms.length; i++) {
    if (i < syms.length - 1 && syms[i] === a && syms[i + 1] === b) {
      out.push(a + b);
      i++;
    } else out.push(syms[i]);
  }
  return out;
}

/** Learn up to `numMerges` merges from word counts. */
export function learnBpe(wordCounts: Map<string, number>, numMerges: number, minFrequency = 2): BpeModel {
  const words = [...wordCounts.keys()];
  const freq = words.map((w) => wordCounts.get(w)!);
  const syms = words.map(initialSymbols);
  const counts = new Map<string, number>();
  const where = new Map<string, Set<number>>();
  const add = (w: number, sign: number) => {
    const s = syms[w];
    for (let i = 0; i < s.length - 1; i++) {
      const k = key(s[i], s[i + 1]);
      counts.set(k, (counts.get(k) ?? 0) + sign * freq[w]);
      if (sign > 0) {
        let set = where.get(k);
        if (!set) where.set(k, (set = new Set()));
        set.add(w);
      }
    }
  };
  for (let w = 0; w < words.length; w++) add(w, 1);
  const heap = new PairHeap();
  for (const [k, n] of counts) {
    const [a, b] = k.split(SEP);
    heap.push(n, a, b);
  }
  const merges: Merge[] = [];
  const frequencies: number[] = [];
  while (merges.length < numMerges && heap.size) {
    const [n, a, b] = heap.pop();
    const k = key(a, b);
    if ((counts.get(k) ?? 0) !== n || n <= 0) continue; // stale
    if (n < minFrequency) break;
    merges.push([a, b]);
    frequencies.push(n);
    const touched = new Set<string>();
    for (const w of where.get(k) ?? []) {
      const before = syms[w];
      if (!before.some((s, i) => s === a && before[i + 1] === b)) continue;
      add(w, -1);
      syms[w] = mergeSymbols(before, a, b);
      add(w, 1);
      for (let i = 0; i < syms[w].length - 1; i++) touched.add(key(syms[w][i], syms[w][i + 1]));
      for (let i = 0; i < before.length - 1; i++) touched.add(key(before[i], before[i + 1]));
    }
    counts.set(k, 0);
    for (const t of touched) {
      const c = counts.get(t) ?? 0;
      if (c > 0 && t !== k) {
        const [x, y] = t.split(SEP);
        heap.push(c, x, y);
      }
    }
  }
  return { merges, frequencies, ranks: new Map(merges.map(([x, y], i) => [key(x, y), i])) };
}

/** A model that uses only the first n merges. */
export const truncateBpe = (m: BpeModel, n: number): BpeModel => ({
  merges: m.merges.slice(0, n),
  frequencies: m.frequencies.slice(0, n),
  ranks: new Map(m.merges.slice(0, n).map(([x, y], i) => [key(x, y), i])),
});

/**
 * Segment one word: repeatedly merge the adjacent pair learned earliest, as subword-nmt's
 * apply_bpe does. Returns the pieces with the end-of-word marker removed.
 */
export function applyBpe(word: string, ranks: Map<string, number>): string[] {
  if (!word) return [];
  let s = initialSymbols(word);
  while (s.length > 1) {
    let best = -1;
    let bestRank = Infinity;
    for (let i = 0; i < s.length - 1; i++) {
      const r = ranks.get(key(s[i], s[i + 1]));
      if (r !== undefined && r < bestRank) {
        bestRank = r;
        best = i;
      }
    }
    if (best < 0) break;
    s = mergeSymbols(s, s[best], s[best + 1]);
  }
  const last = s.length - 1;
  if (s[last] === EOW) s = s.slice(0, last);
  else s[last] = s[last].slice(0, -EOW.length);
  return s;
}

/** The vocabulary a set of merges implies: every starting character and every merged symbol. */
export function bpeVocabulary(m: BpeModel, wordCounts: Map<string, number>) {
  const v = new Set<string>();
  for (const w of wordCounts.keys()) for (const c of initialSymbols(w)) v.add(c);
  for (const [a, b] of m.merges) v.add(a + b);
  return v;
}

/** Word counts from whitespace-separated text. */
export function countWords(lines: Iterable<string>) {
  const c = new Map<string, number>();
  for (const line of lines) for (const w of line.split(" ")) if (w) c.set(w, (c.get(w) ?? 0) + 1);
  return c;
}

/**
 * WordPiece segmentation (BERT's greedy longest-match-first): take the longest prefix in the
 * vocabulary, then the longest "##"-prefixed continuation, and so on. A word that cannot be
 * covered becomes a single unknown token.
 */
export function wordPiece(word: string, vocab: ReadonlySet<string>, unk = "[UNK]", maxChars = 100): string[] {
  const chars = Array.from(word);
  if (chars.length > maxChars) return [unk];
  const out: string[] = [];
  let start = 0;
  while (start < chars.length) {
    let end = chars.length;
    let piece: string | null = null;
    while (start < end) {
      const sub = (start > 0 ? "##" : "") + chars.slice(start, end).join("");
      if (vocab.has(sub)) {
        piece = sub;
        break;
      }
      end--;
    }
    if (piece === null) return [unk];
    out.push(piece);
    start = end;
  }
  return out;
}
