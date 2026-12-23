/*
 * Vocabularies and token IDs for the "Vocabulary and token IDs" lab: a vocabulary built from
 * training text with special tokens first, encoding with an unknown token, and padding a batch
 * with an attention mask (1 for real tokens, 0 for padding).
 */
export const SPECIALS = ["[PAD]", "[UNK]", "[BOS]", "[EOS]"] as const;
export const PAD = 0;
export const UNK = 1;
export const BOS = 2;
export const EOS = 3;

export interface Vocab {
  itos: string[];
  stoi: Map<string, number>;
  /** Training count of each entry (0 for the special tokens). */
  counts: number[];
}

/**
 * Specials first, then every token seen at least minFreq times, most frequent first (ties in
 * alphabetical order, so the IDs are the same on every run), optionally capped.
 */
export function buildVocab(sentences: string[][], minFreq = 1, maxSize = Infinity): Vocab {
  const c = new Map<string, number>();
  for (const s of sentences) for (const t of s) c.set(t, (c.get(t) ?? 0) + 1);
  const kept = [...c.entries()]
    .filter(([, n]) => n >= minFreq)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, Math.max(0, maxSize - SPECIALS.length));
  const itos = [...SPECIALS, ...kept.map(([t]) => t)];
  return { itos, stoi: new Map(itos.map((t, i) => [t, i])), counts: [...SPECIALS.map(() => 0), ...kept.map(([, n]) => n)] };
}

export function encode(tokens: string[], v: Vocab, opts: { bos?: boolean; eos?: boolean } = {}) {
  const ids = tokens.map((t) => v.stoi.get(t) ?? UNK);
  if (opts.bos) ids.unshift(BOS);
  if (opts.eos) ids.push(EOS);
  return ids;
}

export const decode = (ids: number[], v: Vocab) => ids.map((i) => v.itos[i] ?? SPECIALS[UNK]);

export interface PadOptions {
  /** Cut longer sequences to this many tokens; Infinity keeps them whole. */
  maxLength?: number;
  /** Where padding goes: after the tokens (right) or before them (left). */
  side?: "right" | "left";
  /** Which end loses tokens when a sequence is too long. */
  truncateFrom?: "right" | "left";
}

/** Pad (and truncate) to one length; the mask is 1 for real tokens and 0 for padding. */
export function padBatch(seqs: number[][], o: PadOptions = {}) {
  const max = o.maxLength ?? Infinity;
  const cut = seqs.map((s) => (s.length <= max ? s : o.truncateFrom === "left" ? s.slice(s.length - max) : s.slice(0, max)));
  const L = Math.max(0, ...cut.map((s) => s.length));
  const ids = cut.map((s) => {
    const pad = new Array<number>(L - s.length).fill(PAD);
    return o.side === "left" ? [...pad, ...s] : [...s, ...pad];
  });
  const mask = cut.map((s) => {
    const ones = new Array<number>(s.length).fill(1);
    const zeros = new Array<number>(L - s.length).fill(0);
    return o.side === "left" ? [...zeros, ...ones] : [...ones, ...zeros];
  });
  return { ids, mask, length: L, truncated: seqs.filter((s) => s.length > max).length };
}

/** How much of some text the vocabulary covers. */
export function coverage(v: Vocab, sentences: string[][]) {
  let tokens = 0;
  let unknown = 0;
  let sentencesWithUnknown = 0;
  const missing = new Map<string, number>();
  for (const s of sentences) {
    let any = false;
    for (const t of s) {
      tokens++;
      if (!v.stoi.has(t)) {
        unknown++;
        any = true;
        missing.set(t, (missing.get(t) ?? 0) + 1);
      }
    }
    if (any) sentencesWithUnknown++;
  }
  return {
    tokens,
    unknown,
    rate: tokens ? unknown / tokens : 0,
    sentenceRate: sentences.length ? sentencesWithUnknown / sentences.length : 0,
    topMissing: [...missing.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 12),
  };
}
