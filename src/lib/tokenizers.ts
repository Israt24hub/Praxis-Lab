/*
 * The tokenizers the "Tokenization" lab compares, as plain functions: words, characters, our own
 * BPE (learned on the training sentences), our own WordPiece vocabulary, and the byte-level BPE
 * vocabularies of GPT-2 (r50k_base) and GPT-4 (cl100k_base) from the gpt-tokenizer package, which
 * the lab loads only when asked because they are large.
 */
import { applyBpe, type BpeModel, wordPiece } from "./bpe.ts";

/** Words and single punctuation marks (the pre-tokenisation BPE and WordPiece start from). */
export const wordsAndPunctuation = (text: string) => text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu) ?? [];

export const characters = (text: string) => Array.from(text);

/** Our BPE, written the subword-nmt way: every piece but the last of a word ends in "@@". */
export function bpeTokens(text: string, m: BpeModel) {
  return wordsAndPunctuation(text.toLowerCase()).flatMap((w) => {
    const pieces = applyBpe(w, m.ranks);
    return pieces.map((p, i) => (i < pieces.length - 1 ? `${p}@@` : p));
  });
}

/** WordPiece the BERT way: continuation pieces start with "##"; a word it cannot spell is [UNK]. */
export const wordPieceTokens = (text: string, vocab: ReadonlySet<string>) =>
  wordsAndPunctuation(text.toLowerCase()).flatMap((w) => wordPiece(w, vocab));

export interface ByteLevelTokenizer {
  encode: (text: string) => number[];
  decode: (ids: number[]) => string;
}

/**
 * Byte-level BPE tokens with their text. One token can hold part of a character's UTF-8 bytes
 * (an emoji is 4 bytes), and decoding it alone gives U+FFFD; such tokens are grouped with the
 * following ones until the group decodes cleanly, so every chip shows real text.
 */
export function byteLevelTokens(text: string, t: ByteLevelTokenizer) {
  const ids = t.encode(text);
  const out: { text: string; ids: number[] }[] = [];
  let i = 0;
  while (i < ids.length) {
    let j = i + 1;
    let s = t.decode(ids.slice(i, j));
    while (s.includes("\uFFFD") && j < ids.length && j - i < 4) {
      j++;
      s = t.decode(ids.slice(i, j));
    }
    out.push({ text: s, ids: ids.slice(i, j) });
    i = j;
  }
  return { ids, groups: out };
}
